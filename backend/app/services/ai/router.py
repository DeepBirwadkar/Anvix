"""
Central Dual-AI Router (Gemini + Groq + optional BYOK endpoints) for Anvix.
Implements task-based routing, bounded retries, cooldowns, caching, dedup, and telemetry.
"""
import threading
import time
from typing import Any, Callable, Dict, List, Optional

from app.services.ai import cache, usage
from app.services.ai.config import (
    get_default_gemini_model,
    get_default_groq_model,
    get_max_retries,
    resolve_task_policy,
)
from app.services.ai.errors import AIErrorCode, AIProviderError
from app.services.ai.providers import gemini as gemini_provider
from app.services.ai.providers import groq as groq_provider

_INFLIGHT_LOCK = threading.Lock()
_INFLIGHT_FLIGHTS: Dict[str, Dict[str, Any]] = {}


def _run_with_bounded_retry(
    fn: Callable[[], Dict[str, Any]],
    *,
    provider_name: str,
    max_retries: int,
) -> Dict[str, Any]:
    last_err: Optional[AIProviderError] = None
    for attempt in range(max_retries + 1):
        try:
            res = fn()
            usage.clear_provider_cooldown(provider_name)
            return res
        except AIProviderError as err:
            last_err = err
            if err.code in (AIErrorCode.INVALID_API_KEY, AIErrorCode.QUOTA_EXHAUSTED):
                cooldown_sec = err.retry_after if err.retry_after else (180.0 if err.code == AIErrorCode.QUOTA_EXHAUSTED else 300.0)
                usage.mark_provider_cooldown(provider_name, seconds=cooldown_sec, code=err.code, reason=err.message)
                raise
            if err.code == AIErrorCode.RATE_LIMITED and attempt == max_retries:
                usage.mark_provider_cooldown(provider_name, seconds=err.retry_after or 30.0, code=err.code, reason=err.message)
                raise
            if not err.retryable or attempt >= max_retries:
                raise
            delay = min(2.0, 0.35 * (2 ** attempt))
            time.sleep(delay)
    raise last_err or AIProviderError(
        f"Provider '{provider_name}' failed.",
        provider=provider_name,
        code=AIErrorCode.PROVIDER_UNAVAILABLE,
    )


def route_completion(
    *,
    messages: List[Dict[str, Any]],
    task_type: str = "general_chat",
    requested_provider: Optional[str] = "auto",
    requested_model: Optional[str] = None,
    temperature: float = 0.6,
    max_tokens: int = 1200,
    user_id: Optional[str] = None,
    user_preferred_provider: str = "auto",
    provider_keys: Optional[Dict[str, str]] = None,
    provider_models: Optional[Dict[str, str]] = None,
    legacy_callers: Optional[Dict[str, Callable[[], Dict[str, Any]]]] = None,
    use_cache: Optional[bool] = None,
) -> Dict[str, Any]:
    """
    Central routing entry point across Gemini, Groq, and optional BYOK OpenAI/xAI/Custom adapters.
    """
    keys = provider_keys or {}
    models = provider_models or {}
    legacy = legacy_callers or {}

    req_prov = (requested_provider or "auto").strip().lower()
    if req_prov == "xai":
        req_prov = "grok"

    primary_task_prov, fallback_task_prov, tier, default_cacheable = resolve_task_policy(task_type)
    should_cache = default_cacheable if use_cache is None else bool(use_cache)

    # Determine provider candidate order cleanly
    if req_prov not in ("auto", ""):
        candidates = [req_prov]
    else:
        ordered: List[str] = []
        user_pref = (user_preferred_provider or "auto").strip().lower()
        if user_pref not in ("auto", ""):
            ordered.append(user_pref)
        if keys.get("custom_ready") and "custom" not in ordered:
            ordered.append("custom")
        for p in (primary_task_prov, fallback_task_prov, "gemini", "groq", "grok", "openai"):
            if p and p not in ordered:
                ordered.append(p)
        candidates = ordered

    # Filter to actually configured providers
    available_candidates: List[str] = []
    for p in candidates:
        if p == "gemini" and keys.get("gemini"):
            available_candidates.append(p)
        elif p == "groq" and keys.get("groq"):
            available_candidates.append(p)
        elif p == "grok" and keys.get("xai") and "grok" in legacy:
            available_candidates.append(p)
        elif p == "openai" and keys.get("openai") and "openai" in legacy:
            available_candidates.append(p)
        elif p == "custom" and keys.get("custom_ready") and "custom" in legacy:
            available_candidates.append(p)

    if not available_candidates:
        if req_prov not in ("auto", ""):
            raise AIProviderError(
                f"Provider '{req_prov}' is not configured. Add its API key in Profile -> My API Keys or environment variables.",
                provider=req_prov,
                code=AIErrorCode.API_KEY_MISSING,
                retryable=False,
            )
        raise AIProviderError(
            "No AI provider API key is configured. Add GEMINI_API_KEY or GROQ_API_KEY.",
            provider="none",
            code=AIErrorCode.API_KEY_MISSING,
            retryable=False,
        )

    cache_key = cache.build_cache_key(
        task_type=task_type,
        provider_scope=",".join(available_candidates),
        model=requested_model or tier,
        system_prompt="",
        messages=messages,
        temperature=temperature,
        max_tokens=max_tokens,
    )

    if should_cache:
        cached = cache.get_cached_response(cache_key)
        if cached:
            usage.record_usage_event(
                user_id=user_id,
                provider=cached.get("provider") or available_candidates[0],
                model=cached.get("model") or "",
                task_type=task_type,
                input_tokens=0,
                output_tokens=0,
                status="cache_hit",
                cache_hit=True,
                fallback_used=False,
                latency_ms=0,
            )
            return {
                "content": cached["content"],
                "provider": cached.get("provider") or available_candidates[0],
                "model": cached.get("model") or "",
                "task_type": task_type,
                "input_tokens": 0,
                "output_tokens": 0,
                "cache_hit": True,
                "fallback_used": False,
                "fallback_from": None,
                "latency_ms": 0,
            }

    # Request deduplication for concurrent identical calls
    leader = False
    flight: Dict[str, Any]
    with _INFLIGHT_LOCK:
        existing = _INFLIGHT_FLIGHTS.get(cache_key)
        if existing is not None:
            flight = existing
        else:
            flight = {"event": threading.Event(), "result": None}
            _INFLIGHT_FLIGHTS[cache_key] = flight
            leader = True

    if not leader:
        flight["event"].wait(timeout=45.0)
        shared = flight.get("result")
        if shared and shared.get("content"):
            out = dict(shared)
            out["cache_hit"] = True
            return out
        # If the leader didn't produce a shared result (e.g. leader failed), run/retry cleanly
        leader = True
        with _INFLIGHT_LOCK:
            flight = {"event": threading.Event(), "result": None}
            _INFLIGHT_FLIGHTS[cache_key] = flight

    t0 = time.monotonic()
    max_retries = get_max_retries()
    errors: List[AIProviderError] = []
    skipped_cooldown: List[str] = []
    first_provider = available_candidates[0]

    try:
        # Try non-cooled-down providers first; if all are in cooldown, try once if requested explicitly
        active_order = [p for p in available_candidates if not usage.get_provider_cooldown(p)]
        for p in available_candidates:
            if p not in active_order:
                cd = usage.get_provider_cooldown(p)
                if cd:
                    skipped_cooldown.append(f"{p} ({cd['code']}, retry in {cd['retry_in_seconds']}s)")

        if not active_order:
            raise AIProviderError(
                f"All configured AI providers are temporarily rate-limited or quota-exhausted: {'; '.join(skipped_cooldown)}",
                provider=first_provider,
                code=AIErrorCode.QUOTA_EXHAUSTED,
                retryable=False,
            )

        for idx, candidate in enumerate(active_order):
            try:
                if candidate == "gemini":
                    mdl = requested_model or models.get("gemini") or get_default_gemini_model(tier)
                    res = _run_with_bounded_retry(
                        lambda m=mdl: gemini_provider.call_chat(
                            api_key=keys["gemini"],
                            messages=messages,
                            model=m,
                            tier=tier,
                            temperature=temperature,
                            max_tokens=max_tokens,
                        ),
                        provider_name="gemini",
                        max_retries=max_retries,
                    )
                elif candidate == "groq":
                    mdl = requested_model or models.get("groq") or get_default_groq_model(tier)
                    res = _run_with_bounded_retry(
                        lambda m=mdl: groq_provider.call_chat(
                            api_key=keys["groq"],
                            messages=messages,
                            model=m,
                            tier=tier,
                            temperature=temperature,
                            max_tokens=max_tokens,
                        ),
                        provider_name="groq",
                        max_retries=max_retries,
                    )
                else:
                    res = _run_with_bounded_retry(
                        legacy[candidate],
                        provider_name=candidate,
                        max_retries=max_retries,
                    )

                latency_ms = round((time.monotonic() - t0) * 1000)
                fallback_used = idx > 0 or candidate != first_provider
                fallback_from = first_provider if fallback_used else None

                result = {
                    "content": res["content"],
                    "provider": res["provider"],
                    "model": res["model"],
                    "task_type": task_type,
                    "input_tokens": int(res.get("input_tokens") or 0),
                    "output_tokens": int(res.get("output_tokens") or 0),
                    "cache_hit": False,
                    "fallback_used": fallback_used,
                    "fallback_from": fallback_from,
                    "latency_ms": latency_ms,
                }

                usage.record_usage_event(
                    user_id=user_id,
                    provider=result["provider"],
                    model=result["model"],
                    task_type=task_type,
                    input_tokens=result["input_tokens"],
                    output_tokens=result["output_tokens"],
                    status="success",
                    cache_hit=False,
                    fallback_used=fallback_used,
                    latency_ms=latency_ms,
                )

                if should_cache:
                    cache.set_cached_response(cache_key, result)

                if leader:
                    flight["result"] = dict(result)
                return result

            except AIProviderError as err:
                errors.append(err)
                usage.record_usage_event(
                    user_id=user_id,
                    provider=candidate,
                    model=err.model or "",
                    task_type=task_type,
                    status=err.code.lower(),
                    cache_hit=False,
                    fallback_used=idx > 0,
                    latency_ms=round((time.monotonic() - t0) * 1000),
                )
                # Explicit single-provider request does not fall back to a different provider
                if req_prov not in ("auto", ""):
                    raise
                continue

        summary = "; ".join(f"{e.provider}: {e.message}" for e in errors)
        if skipped_cooldown:
            summary = f"{summary}; skipped cooldown: {', '.join(skipped_cooldown)}".strip("; ")
        primary_err = errors[0] if errors else None
        raise AIProviderError(
            f"All AI providers failed: {summary}",
            provider=primary_err.provider if primary_err else first_provider,
            model=primary_err.model if primary_err else "",
            code=primary_err.code if primary_err else AIErrorCode.PROVIDER_UNAVAILABLE,
            status_code=primary_err.status_code if primary_err else None,
            retryable=False,
        )
    finally:
        if leader:
            with _INFLIGHT_LOCK:
                if _INFLIGHT_FLIGHTS.get(cache_key) is flight:
                    _INFLIGHT_FLIGHTS.pop(cache_key, None)
            flight["event"].set()
