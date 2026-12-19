"""
Per-Provider & Per-Model Quota Monitoring, Rate-Limit Cooldowns & Supabase Telemetry for Anvix.
Tracks real RPM, TPM, daily RPD/TPD, Groq headers, and supplied reference profiles without
treating initial dashboard quotas as permanent universal guarantees.
"""
import threading
import time
import uuid
from collections import defaultdict, deque
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from app.database import supabase
from app.middleware.auth import normalize_user_id
from app.services.ai.config import SUPPLIED_ACCOUNT_QUOTA_PROFILES

_USAGE_LOCK = threading.Lock()
_MINUTE_REQUESTS: Dict[str, deque] = defaultdict(deque)  # provider -> deque[timestamps]
_MINUTE_TOKENS: Dict[str, deque] = defaultdict(deque)     # provider -> deque[(ts, tokens)]
_MODEL_MINUTE_REQUESTS: Dict[str, deque] = defaultdict(deque)
_MODEL_MINUTE_TOKENS: Dict[str, deque] = defaultdict(deque)
_DAILY_TOTALS: Dict[str, Dict[str, int]] = {}              # "provider:YYYY-MM-DD"
_MODEL_DAILY_TOTALS: Dict[str, Dict[str, int]] = {}        # "model:YYYY-MM-DD"
_COOLDOWNS: Dict[str, Dict[str, Any]] = {}                # provider -> cooldown dict
_MODEL_COOLDOWNS: Dict[str, Dict[str, Any]] = {}          # model -> cooldown dict
_PROVIDER_HEADERS: Dict[str, Dict[str, str]] = {}         # provider -> latest x-ratelimit-* headers
_RECENT_EVENTS: deque = deque(maxlen=100)


def _today_key(prefix: str) -> str:
    return f"{prefix}:{datetime.now(timezone.utc).strftime('%Y-%m-%d')}"


def _prune_minute_locked(req_map: Dict[str, deque], tok_map: Dict[str, deque], key: str, now_mono: float) -> None:
    cutoff = now_mono - 60.0
    rq = req_map[key]
    while rq and rq[0] < cutoff:
        rq.popleft()
    tq = tok_map[key]
    while tq and tq[0][0] < cutoff:
        tq.popleft()


def record_provider_headers(provider: str, headers: Dict[str, str]) -> None:
    if not headers:
        return
    captured = {
        k.lower(): v
        for k, v in headers.items()
        if k.lower().startswith("x-ratelimit-") or k.lower() == "retry-after"
    }
    if captured:
        with _USAGE_LOCK:
            _PROVIDER_HEADERS[provider] = captured


def mark_provider_cooldown(
    provider: str,
    *,
    seconds: float,
    code: str,
    reason: str,
) -> None:
    bounded = max(5.0, min(900.0, float(seconds)))
    with _USAGE_LOCK:
        _COOLDOWNS[provider] = {
            "until": time.monotonic() + bounded,
            "code": code,
            "reason": reason[:180],
            "seconds": round(bounded, 1),
        }


def mark_model_cooldown(
    model: str,
    *,
    seconds: float,
    code: str,
    reason: str,
) -> None:
    if not model:
        return
    bounded = max(5.0, min(3600.0, float(seconds)))
    with _USAGE_LOCK:
        _MODEL_COOLDOWNS[model] = {
            "until": time.monotonic() + bounded,
            "code": code,
            "reason": reason[:180],
            "seconds": round(bounded, 1),
        }


def get_model_cooldown(model: str) -> Optional[Dict[str, Any]]:
    if not model:
        return None
    now_mono = time.monotonic()
    with _USAGE_LOCK:
        info = _MODEL_COOLDOWNS.get(model)
        if not info:
            return None
        if info["until"] <= now_mono:
            _MODEL_COOLDOWNS.pop(model, None)
            return None
        return {
            "code": info["code"],
            "reason": info["reason"],
            "retry_in_seconds": round(info["until"] - now_mono, 1),
        }


def clear_provider_cooldown(provider: str) -> None:
    with _USAGE_LOCK:
        _COOLDOWNS.pop(provider, None)


def get_provider_cooldown(provider: str) -> Optional[Dict[str, Any]]:
    now_mono = time.monotonic()
    with _USAGE_LOCK:
        info = _COOLDOWNS.get(provider)
        if not info:
            return None
        if info["until"] <= now_mono:
            _COOLDOWNS.pop(provider, None)
            return None
        return {
            "code": info["code"],
            "reason": info["reason"],
            "retry_in_seconds": round(info["until"] - now_mono, 1),
        }


def record_usage_event(
    *,
    user_id: Optional[str],
    provider: str,
    model: str,
    task_type: str,
    input_tokens: int = 0,
    output_tokens: int = 0,
    status: str = "success",
    cache_hit: bool = False,
    fallback_used: bool = False,
    latency_ms: int = 0,
) -> None:
    now_mono = time.monotonic()
    total_tokens = max(0, int(input_tokens)) + max(0, int(output_tokens))

    with _USAGE_LOCK:
        _prune_minute_locked(_MINUTE_REQUESTS, _MINUTE_TOKENS, provider, now_mono)
        if model:
            _prune_minute_locked(_MODEL_MINUTE_REQUESTS, _MODEL_MINUTE_TOKENS, model, now_mono)
        if not cache_hit:
            _MINUTE_REQUESTS[provider].append(now_mono)
            if total_tokens > 0:
                _MINUTE_TOKENS[provider].append((now_mono, total_tokens))
            if model:
                _MODEL_MINUTE_REQUESTS[model].append(now_mono)
                if total_tokens > 0:
                    _MODEL_MINUTE_TOKENS[model].append((now_mono, total_tokens))

        dkey = _today_key(provider)
        daily = _DAILY_TOTALS.setdefault(
            dkey,
            {"requests": 0, "input_tokens": 0, "output_tokens": 0, "errors": 0, "cache_hits": 0},
        )
        daily["requests"] += 1
        daily["input_tokens"] += max(0, int(input_tokens))
        daily["output_tokens"] += max(0, int(output_tokens))
        if status != "success":
            daily["errors"] += 1
        if cache_hit:
            daily["cache_hits"] += 1

        if model:
            mkey = _today_key(model)
            mdaily = _MODEL_DAILY_TOTALS.setdefault(
                mkey,
                {"requests": 0, "input_tokens": 0, "output_tokens": 0, "errors": 0, "cache_hits": 0},
            )
            mdaily["requests"] += 1
            mdaily["input_tokens"] += max(0, int(input_tokens))
            mdaily["output_tokens"] += max(0, int(output_tokens))
            if status != "success":
                mdaily["errors"] += 1
            if cache_hit:
                mdaily["cache_hits"] += 1

        _RECENT_EVENTS.appendleft({
            "user_id": user_id or "anonymous",
            "provider": provider,
            "model": model,
            "task_type": task_type,
            "input_tokens": int(input_tokens),
            "output_tokens": int(output_tokens),
            "status": status,
            "cache_hit": bool(cache_hit),
            "fallback_used": bool(fallback_used),
            "latency_ms": int(latency_ms),
            "timestamp": datetime.now(timezone.utc).isoformat(),
        })

    # Best-effort Supabase telemetry insert (preserves RLS & tolerates older/newer schemas)
    if supabase and user_id:
        norm_uid = normalize_user_id(user_id)
        try:
            uuid.UUID(norm_uid)
            row = {
                "user_id": norm_uid,
                "feature": task_type,
                "provider": provider,
                "model": model,
                "task_type": task_type,
                "credits_used": 0 if cache_hit else 1,
                "input_tokens": int(input_tokens),
                "output_tokens": int(output_tokens),
                "request_status": status,
                "cache_hit": bool(cache_hit),
                "fallback_used": bool(fallback_used),
                "latency_ms": int(latency_ms),
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
            supabase.table("ai_usage").insert(row).execute()
        except Exception:
            try:
                uuid.UUID(norm_uid)
                supabase.table("ai_usage").insert({
                    "user_id": norm_uid,
                    "feature": task_type,
                    "provider": provider,
                    "model": model,
                    "credits_used": 0 if cache_hit else 1,
                    "input_tokens": int(input_tokens),
                    "output_tokens": int(output_tokens),
                }).execute()
            except Exception:
                pass


def get_quota_snapshot() -> Dict[str, Any]:
    now_mono = time.monotonic()
    with _USAGE_LOCK:
        providers_out: Dict[str, Any] = {}
        for prov in ("gemini", "groq", "openai", "grok", "custom"):
            _prune_minute_locked(_MINUTE_REQUESTS, _MINUTE_TOKENS, prov, now_mono)
            dkey = _today_key(prov)
            daily = dict(_DAILY_TOTALS.get(dkey, {"requests": 0, "input_tokens": 0, "output_tokens": 0, "errors": 0, "cache_hits": 0}))
            cd = _COOLDOWNS.get(prov)
            cooldown = None
            if cd and cd["until"] > now_mono:
                cooldown = {
                    "code": cd["code"],
                    "reason": cd["reason"],
                    "retry_in_seconds": round(cd["until"] - now_mono, 1),
                }
            providers_out[prov] = {
                "rpm_observed": len(_MINUTE_REQUESTS[prov]),
                "tpm_observed": sum(t for _, t in _MINUTE_TOKENS[prov]),
                "daily": daily,
                "cooldown": cooldown,
                "reported_rate_limits": dict(_PROVIDER_HEADERS.get(prov, {})),
            }

        models_out: Dict[str, Any] = {}
        all_tracked_models = set(SUPPLIED_ACCOUNT_QUOTA_PROFILES.keys()) | set(_MODEL_MINUTE_REQUESTS.keys())
        for mdl in sorted(all_tracked_models):
            _prune_minute_locked(_MODEL_MINUTE_REQUESTS, _MODEL_MINUTE_TOKENS, mdl, now_mono)
            mdaily = dict(_MODEL_DAILY_TOTALS.get(_today_key(mdl), {"requests": 0, "input_tokens": 0, "output_tokens": 0, "errors": 0, "cache_hits": 0}))
            mcd = _MODEL_COOLDOWNS.get(mdl)
            m_cooldown = None
            if mcd and mcd["until"] > now_mono:
                m_cooldown = {
                    "code": mcd["code"],
                    "reason": mcd["reason"],
                    "retry_in_seconds": round(mcd["until"] - now_mono, 1),
                }
            models_out[mdl] = {
                "reference_quota": SUPPLIED_ACCOUNT_QUOTA_PROFILES.get(mdl),
                "rpm_observed": len(_MODEL_MINUTE_REQUESTS[mdl]),
                "tpm_observed": sum(t for _, t in _MODEL_MINUTE_TOKENS[mdl]),
                "daily_observed": mdaily,
                "cooldown": m_cooldown,
            }

        return {
            "providers": providers_out,
            "models": models_out,
            "recent_events": list(_RECENT_EVENTS)[:15],
        }


def reset_usage_state() -> None:
    with _USAGE_LOCK:
        _MINUTE_REQUESTS.clear()
        _MINUTE_TOKENS.clear()
        _MODEL_MINUTE_REQUESTS.clear()
        _MODEL_MINUTE_TOKENS.clear()
        _DAILY_TOTALS.clear()
        _MODEL_DAILY_TOTALS.clear()
        _COOLDOWNS.clear()
        _MODEL_COOLDOWNS.clear()
        _PROVIDER_HEADERS.clear()
        _RECENT_EVENTS.clear()
