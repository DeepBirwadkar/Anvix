"""Google Gemini API provider adapter with verified free-tier models and per-model quota guards."""
from typing import Any, Dict, List, Optional
import httpx

from app.services.ai.config import (
    GEMINI_EXCLUDED_ZERO_QUOTA_MODELS,
    GEMINI_VERIFIED_MODELS,
    get_default_gemini_model,
    get_request_timeout,
    get_secondary_gemini_model,
)
from app.services.ai.errors import AIErrorCode, AIProviderError
from app.services.ai.usage import (
    get_model_cooldown,
    mark_model_cooldown,
    record_provider_headers,
)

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
        is_daily_or_hard_quota = any(
            k in low for k in ("per day", "daily", "free_tier", "billing", "exceeded your current quota", "quota_value: 0")
        )
        return AIProviderError(
            f"Gemini rate limit or quota exceeded on '{model}': {err_msg[:180]}",
            provider="gemini",
            model=model,
            code=AIErrorCode.QUOTA_EXHAUSTED if is_daily_or_hard_quota else AIErrorCode.RATE_LIMITED,
            status_code=429,
            retryable=not is_daily_or_hard_quota,
            retry_after=retry_after or (300.0 if is_daily_or_hard_quota else 2.0),
        )
    if status in (500, 502, 503, 504):
        return AIProviderError(
            f"Gemini service temporarily unavailable for '{model}' (HTTP {status}).",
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

    if not contents:
        contents = [{"role": "user", "parts": [{"text": "Hello"}]}]
    # Enforce Gemini 3.5 Flash-Lite documented constraint: last turn must have role 'user'
    if contents[-1].get("role") == "model":
        contents.append({"role": "user", "parts": [{"text": "Please continue."}]})

    payload: Dict[str, Any] = {
        "contents": contents,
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


def _estimate_prompt_tokens(messages: List[Dict[str, Any]]) -> int:
    total_chars = 0
    for m in messages:
        c = m.get("content", "")
        if isinstance(c, str):
            total_chars += len(c)
        elif isinstance(c, list):
            for part in c:
                if isinstance(part, dict) and part.get("type") == "text":
                    total_chars += len(str(part.get("text", "")))
    return max(1, total_chars // 4)


def verify_available_models(api_key: str, timeout: float = 8.0) -> Dict[str, Any]:
    """
    Dynamically queries Gemini's official /v1beta/models endpoint using the configured API key
    to verify which free-tier candidate models are available on this account.
    """
    key = (api_key or "").strip()
    if not key:
        return {"verified": False, "error": "API_KEY_MISSING", "available": [], "targets": {}}
    try:
        resp = httpx.get(
            f"{GEMINI_BASE}/models",
            params={"key": key, "pageSize": 100},
            timeout=timeout,
        )
        if resp.status_code != 200:
            return {"verified": False, "status_code": resp.status_code, "error": resp.text[:180], "available": [], "targets": {}}
        names = {
            m.get("name", "").replace("models/", "")
            for m in resp.json().get("models", [])
            if "generateContent" in m.get("supportedGenerationMethods", [])
        }
        targets = {m: (m in names) for m in GEMINI_VERIFIED_MODELS + ["gemma-4-31b-it"]}
        return {
            "verified": True,
            "targets": targets,
            "available_count": len(names),
        }
    except Exception as e:
        return {"verified": False, "error": str(e)[:180], "available": [], "targets": {}}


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
    secondary_model = get_secondary_gemini_model()

    # Never select excluded 0/0 quota models unless explicitly passed by caller
    candidates: List[str] = []
    for m in (primary_model, secondary_model, "gemma-4-26b-a4b-it"):
        if m and m not in candidates:
            if m in GEMINI_EXCLUDED_ZERO_QUOTA_MODELS and m != model:
                continue
            candidates.append(m)

    # Respect Gemma 4 26B's tighter 16K TPM reference window: only try Gemma for <= 12K token prompts
    est_tokens = _estimate_prompt_tokens(messages)
    filtered_candidates = [
        m for m in candidates
        if not (m.startswith("gemma-4-") and est_tokens > 12000 and m != model)
    ] or candidates

    payload = _messages_to_gemini_payload(messages, temperature, max_tokens, response_mime_type)
    req_timeout = timeout or get_request_timeout()

    last_err: Optional[AIProviderError] = None
    with httpx.Client(timeout=req_timeout) as client:
        for mdl in filtered_candidates:
            if get_model_cooldown(mdl):
                continue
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
                if norm_err.code == AIErrorCode.QUOTA_EXHAUSTED:
                    mark_model_cooldown(mdl, seconds=norm_err.retry_after or 300.0, code=norm_err.code, reason=norm_err.message)
                    last_err = norm_err
                    continue
                if norm_err.code in (AIErrorCode.MODEL_UNAVAILABLE, AIErrorCode.PROVIDER_UNAVAILABLE) and mdl != filtered_candidates[-1]:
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
        "All verified free-tier Gemini models are exhausted or temporarily unavailable.",
        provider="gemini",
        model=primary_model,
        code=AIErrorCode.QUOTA_EXHAUSTED,
        status_code=429,
        retryable=False,
    )
