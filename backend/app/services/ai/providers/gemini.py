"""Google Gemini API provider adapter."""
from typing import Any, Dict, List, Optional
import httpx

from app.services.ai.config import GEMINI_VERIFIED_MODELS, get_default_gemini_model, get_request_timeout
from app.services.ai.errors import AIErrorCode, AIProviderError
from app.services.ai.usage import record_provider_headers

GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta"


def _normalize_gemini_http_error(resp: httpx.Response, model: str) -> AIProviderError:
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

    if status in (401, 403) or (status == 400 and ("api key" in low or "api_key_invalid" in low)):
        return AIProviderError(
            f"Gemini API key invalid or unauthorized: {err_msg[:180]}",
            provider="gemini",
            model=model,
            code=AIErrorCode.INVALID_API_KEY,
            status_code=status,
            retryable=False,
        )
    if status == 404 or "not found for api version" in low or "is not supported for generatecontent" in low:
        return AIProviderError(
            f"Gemini model '{model}' unavailable: {err_msg[:180]}",
            provider="gemini",
            model=model,
            code=AIErrorCode.MODEL_UNAVAILABLE,
            status_code=status,
            retryable=False,
        )
    if status == 429 or "resource_exhausted" in low:
        is_daily_or_hard_quota = any(k in low for k in ("per day", "daily", "free_tier", "billing", "exceeded your current quota"))
        return AIProviderError(
            f"Gemini rate limit or quota exceeded: {err_msg[:180]}",
            provider="gemini",
            model=model,
            code=AIErrorCode.QUOTA_EXHAUSTED if is_daily_or_hard_quota else AIErrorCode.RATE_LIMITED,
            status_code=429,
            retryable=not is_daily_or_hard_quota,
            retry_after=retry_after or (60.0 if is_daily_or_hard_quota else 2.0),
        )
    if status in (500, 502, 503, 504):
        return AIProviderError(
            f"Gemini service temporarily unavailable (HTTP {status}).",
            provider="gemini",
            model=model,
            code=AIErrorCode.PROVIDER_UNAVAILABLE,
            status_code=status,
            retryable=True,
        )
    return AIProviderError(
        f"Gemini error (HTTP {status}): {err_msg[:180]}",
        provider="gemini",
        model=model,
        code=AIErrorCode.PROVIDER_UNAVAILABLE,
        status_code=status,
        retryable=False,
    )


def _messages_to_gemini_payload(
    messages: List[Dict[str, Any]],
    temperature: float,
    max_tokens: int,
    response_mime_type: Optional[str] = None,
) -> Dict[str, Any]:
    system_parts: List[str] = []
    contents: List[Dict[str, Any]] = []

    for msg in messages:
        role = (msg.get("role") or "user").lower()
        content = msg.get("content", "")
        if role == "system":
            if isinstance(content, str) and content.strip():
                system_parts.append(content.strip())
            continue

        gemini_role = "model" if role == "assistant" else "user"
        parts: List[Dict[str, Any]] = []
        if isinstance(content, str):
            parts.append({"text": content})
        elif isinstance(content, list):
            for item in content:
                if isinstance(item, dict):
                    if item.get("type") == "text":
                        parts.append({"text": str(item.get("text", ""))})
                    elif item.get("type") == "file_data":
                        parts.append({"file_data": item["file_data"]})
                    elif item.get("type") == "inline_data":
                        parts.append({"inline_data": item["inline_data"]})
        if parts:
            contents.append({"role": gemini_role, "parts": parts})

    payload: Dict[str, Any] = {
        "contents": contents or [{"role": "user", "parts": [{"text": "Hello"}]}],
        "generationConfig": {
            "temperature": float(temperature),
            "maxOutputTokens": int(max_tokens),
        },
    }
    if response_mime_type:
        payload["generationConfig"]["responseMimeType"] = response_mime_type
    if system_parts:
        payload["systemInstruction"] = {"parts": [{"text": "\n\n".join(system_parts)}]}
    return payload


def call_chat(
    *,
    api_key: str,
    messages: List[Dict[str, Any]],
    model: Optional[str] = None,
    tier: str = "capable",
    temperature: float = 0.6,
    max_tokens: int = 1500,
    response_mime_type: Optional[str] = None,
    timeout: Optional[float] = None,
) -> Dict[str, Any]:
    key = (api_key or "").strip()
    if not key:
        raise AIProviderError(
            "GEMINI_API_KEY is missing.",
            provider="gemini",
            model=model or "",
            code=AIErrorCode.API_KEY_MISSING,
            retryable=False,
        )

    primary_model = (model or get_default_gemini_model(tier)).strip()
    candidates = [primary_model] + [m for m in GEMINI_VERIFIED_MODELS if m != primary_model and m != "gemini-2.5-pro"]
    payload = _messages_to_gemini_payload(messages, temperature, max_tokens, response_mime_type)
    req_timeout = timeout or get_request_timeout()

    last_err: Optional[AIProviderError] = None
    with httpx.Client(timeout=req_timeout) as client:
        for mdl in candidates:
            try:
                resp = client.post(
                    f"{GEMINI_BASE}/models/{mdl}:generateContent",
                    params={"key": key},
                    headers={"Content-Type": "application/json"},
                    json=payload,
                )
            except httpx.TimeoutException:
                raise AIProviderError(
                    f"Gemini request timed out after {req_timeout}s.",
                    provider="gemini",
                    model=mdl,
                    code=AIErrorCode.API_TIMEOUT,
                    status_code=504,
                    retryable=True,
                )
            except Exception as e:
                raise AIProviderError(
                    f"Gemini network error: {str(e)[:180]}",
                    provider="gemini",
                    model=mdl,
                    code=AIErrorCode.PROVIDER_UNAVAILABLE,
                    retryable=True,
                )

            record_provider_headers("gemini", dict(resp.headers))
            if resp.status_code != 200:
                norm_err = _normalize_gemini_http_error(resp, mdl)
                if norm_err.code == AIErrorCode.MODEL_UNAVAILABLE:
                    last_err = norm_err
                    continue
                raise norm_err

            data = resp.json()
            text = (
                data.get("candidates", [{}])[0]
                .get("content", {})
                .get("parts", [{}])[0]
                .get("text", "")
                .strip()
            )
            usage_meta = data.get("usageMetadata") or {}
            in_tok = int(usage_meta.get("promptTokenCount") or 0)
            out_tok = int(usage_meta.get("candidatesTokenCount") or 0)
            if not text:
                raise AIProviderError(
                    "Gemini returned an empty completion.",
                    provider="gemini",
                    model=mdl,
                    code=AIErrorCode.PROVIDER_UNAVAILABLE,
                    retryable=True,
                )
            return {
                "content": text,
                "provider": "gemini",
                "model": mdl,
                "input_tokens": in_tok,
                "output_tokens": out_tok,
            }

    raise last_err or AIProviderError(
        "No verified Gemini model succeeded.",
        provider="gemini",
        model=primary_model,
        code=AIErrorCode.MODEL_UNAVAILABLE,
    )
