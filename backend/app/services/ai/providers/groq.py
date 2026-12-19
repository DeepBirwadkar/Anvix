"""Groq OpenAI-Compatible API provider adapter with live rate-limit header tracking."""
from typing import Any, Dict, List, Optional
import httpx

from app.services.ai.config import GROQ_VERIFIED_MODELS, get_default_groq_model, get_request_timeout
from app.services.ai.errors import AIErrorCode, AIProviderError
from app.services.ai.usage import record_provider_headers

GROQ_BASE = "https://api.groq.com/openai/v1"


def _normalize_groq_http_error(resp: httpx.Response, model: str) -> AIProviderError:
    status = resp.status_code
    retry_after_raw = resp.headers.get("retry-after")
    retry_after: Optional[float] = None
    if retry_after_raw:
        try:
            retry_after = float(retry_after_raw)
        except Exception:
            retry_after = None

    err_msg = ""
    try:
        err_json = resp.json()
        err_msg = str((err_json.get("error") or {}).get("message") or resp.text)
    except Exception:
        err_msg = resp.text or f"HTTP {status}"
    low = err_msg.lower()

    if status == 401 or "invalid api key" in low or "invalid_api_key" in low:
        return AIProviderError(
            f"Groq API key invalid: {err_msg[:180]}",
            provider="groq",
            model=model,
            code=AIErrorCode.INVALID_API_KEY,
            status_code=status,
            retryable=False,
        )
    if status in (403, 404) or "decommissioned" in low or "does not exist" in low or "model_not_found" in low:
        return AIProviderError(
            f"Groq model '{model}' unavailable: {err_msg[:180]}",
            provider="groq",
            model=model,
            code=AIErrorCode.MODEL_UNAVAILABLE,
            status_code=status,
            retryable=False,
        )
    if status == 429:
        is_daily_quota = any(k in low for k in ("tokens per day", "tpd", "requests per day", "rpd"))
        return AIProviderError(
            f"Groq rate limit reached: {err_msg[:180]}",
            provider="groq",
            model=model,
            code=AIErrorCode.QUOTA_EXHAUSTED if is_daily_quota else AIErrorCode.RATE_LIMITED,
            status_code=429,
            retryable=not is_daily_quota,
            retry_after=retry_after or (120.0 if is_daily_quota else 2.5),
        )
    if status in (500, 502, 503, 504):
        return AIProviderError(
            f"Groq service temporarily unavailable (HTTP {status}).",
            provider="groq",
            model=model,
            code=AIErrorCode.PROVIDER_UNAVAILABLE,
            status_code=status,
            retryable=True,
        )
    return AIProviderError(
        f"Groq error (HTTP {status}): {err_msg[:180]}",
        provider="groq",
        model=model,
        code=AIErrorCode.PROVIDER_UNAVAILABLE,
        status_code=status,
        retryable=False,
    )


def call_chat(
    *,
    api_key: str,
    messages: List[Dict[str, Any]],
    model: Optional[str] = None,
    tier: str = "capable",
    temperature: float = 0.6,
    max_tokens: int = 1500,
    timeout: Optional[float] = None,
) -> Dict[str, Any]:
    key = (api_key or "").strip()
    if not key:
        raise AIProviderError(
            "GROQ_API_KEY is missing.",
            provider="groq",
            model=model or "",
            code=AIErrorCode.API_KEY_MISSING,
            retryable=False,
        )

    primary_model = (model or get_default_groq_model(tier)).strip()
    if tier == "fast":
        fallback_order = ["openai/gpt-oss-20b", "qwen/qwen3.8-27b", "openai/gpt-oss-120b"]
    else:
        fallback_order = list(GROQ_VERIFIED_MODELS)
    candidates = [primary_model] + [m for m in fallback_order if m != primary_model]
    req_timeout = timeout or get_request_timeout()

    last_err: Optional[AIProviderError] = None
    with httpx.Client(timeout=req_timeout) as client:
        for mdl in candidates:
            req_body: Dict[str, Any] = {
                "model": mdl,
                "messages": messages,
                "temperature": float(temperature),
                "max_tokens": max(int(max_tokens), 256) if "gpt-oss" in mdl.lower() else int(max_tokens),
            }
            if "gpt-oss" in mdl.lower():
                req_body["reasoning_effort"] = "low"
            try:
                resp = client.post(
                    f"{GROQ_BASE}/chat/completions",
                    headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
                    json=req_body,
                )
            except httpx.TimeoutException:
                raise AIProviderError(
                    f"Groq request timed out after {req_timeout}s.",
                    provider="groq",
                    model=mdl,
                    code=AIErrorCode.API_TIMEOUT,
                    status_code=504,
                    retryable=True,
                )
            except Exception as e:
                raise AIProviderError(
                    f"Groq network error: {str(e)[:180]}",
                    provider="groq",
                    model=mdl,
                    code=AIErrorCode.PROVIDER_UNAVAILABLE,
                    retryable=True,
                )

            record_provider_headers("groq", dict(resp.headers))
            if resp.status_code != 200:
                norm_err = _normalize_groq_http_error(resp, mdl)
                if norm_err.code == AIErrorCode.MODEL_UNAVAILABLE:
                    last_err = norm_err
                    continue
                raise norm_err

            data = resp.json()
            text = (data.get("choices", [{}])[0].get("message", {}).get("content") or "").strip()
            usage = data.get("usage") or {}
            in_tok = int(usage.get("prompt_tokens") or 0)
            out_tok = int(usage.get("completion_tokens") or 0)
            if not text:
                raise AIProviderError(
                    "Groq returned an empty completion.",
                    provider="groq",
                    model=mdl,
                    code=AIErrorCode.PROVIDER_UNAVAILABLE,
                    retryable=True,
                )
            return {
                "content": text,
                "provider": "groq",
                "model": mdl,
                "input_tokens": in_tok,
                "output_tokens": out_tok,
            }

    raise last_err or AIProviderError(
        "No verified Groq model succeeded.",
        provider="groq",
        model=primary_model,
        code=AIErrorCode.MODEL_UNAVAILABLE,
    )
