import re
"""
AI Gateway — Unified Multi-Provider AI Abstraction Layer for Anvix.
Supports:
1. Grok (xAI) via XAI_API_KEY (https://api.x.ai/v1)
2. Groq via GROQ_API_KEY / VITE_GROQ_API_KEY (https://api.groq.com/openai/v1)
3. OpenAI via OPENAI_API_KEY (https://api.openai.com/v1)

Provides a standard interface:
- chat_completion(messages, system_prompt, provider, model, temperature, max_tokens)
- generate_structured(prompt, system_prompt, mode, provider)
- get_configured_providers() -> returns only available, verified providers
- analyze_document(text, doc_name, mode, provider)
- summarize_document(text, doc_name, length_preference, provider)
- generate_questions(text, doc_name, question_types, provider)
"""
import os
import json
import time
from contextvars import ContextVar, Token
from urllib.parse import urlparse
import httpx
from typing import List, Dict, Any, Optional

from app.config import settings
from app.services.json_store import get_cache_path, load_json, save_json_atomic

# ── Per-Request BYOK User Context & Storage ───────────────────────────────────
_active_user_id: ContextVar[Optional[str]] = ContextVar("_active_user_id", default=None)
_last_ai_meta: ContextVar[Optional[Dict[str, Any]]] = ContextVar("_last_ai_meta", default=None)
VALID_PROVIDERS = ("auto", "groq", "openai", "grok", "gemini", "custom")


def get_last_ai_meta() -> Optional[Dict[str, Any]]:
    meta = _last_ai_meta.get()
    return dict(meta) if isinstance(meta, dict) else None


def set_active_user_id(user_id: Optional[str]) -> Token:
    return _active_user_id.set(user_id)


def reset_active_user_id(token: Token) -> None:
    _active_user_id.reset(token)


def _keys_file() -> str:
    return get_cache_path("user_api_keys.json")


def _load_all_user_keys() -> Dict[str, Dict[str, Any]]:
    data = load_json(_keys_file(), dict)
    return data if isinstance(data, dict) else {}


def _save_all_user_keys(data: Dict[str, Dict[str, Any]]) -> None:
    save_json_atomic(_keys_file(), data)


def _mask_secret(secret: str) -> str:
    s = (secret or "").strip()
    if not s:
        return ""
    if len(s) <= 8:
        return "••••"
    return f"{s[:4]}••••{s[-4:]}"


def _validate_custom_base_url(url: str) -> str:
    raw = (url or "").strip().rstrip("/")
    if not raw:
        return ""
    parsed = urlparse(raw)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError("Custom Base URL must start with http:// or https://")
    host = (parsed.hostname or "").lower()
    if host in ("169.254.169.254", "metadata.google.internal"):
        raise ValueError("Metadata endpoints are not allowed for Custom Base URL")
    return raw


def get_user_api_config(user_id: Optional[str] = None) -> Dict[str, Any]:
    uid = user_id if user_id is not None else _active_user_id.get()
    if not uid:
        return {}
    all_keys = _load_all_user_keys()
    cfg = all_keys.get(str(uid))
    return cfg if isinstance(cfg, dict) else {}


def get_user_api_summary(user_id: str) -> Dict[str, Any]:
    cfg = get_user_api_config(user_id)
    groq_k = (cfg.get("groq_api_key") or "").strip()
    openai_k = (cfg.get("openai_api_key") or "").strip()
    xai_k = (cfg.get("xai_api_key") or "").strip()
    gemini_k = (cfg.get("gemini_api_key") or "").strip()
    custom_k = (cfg.get("custom_api_key") or "").strip()
    custom_url = (cfg.get("custom_base_url") or "").strip()
    return {
        "preferred_provider": cfg.get("preferred_provider", "auto"),
        "groq_configured": bool(groq_k),
        "groq_preview": _mask_secret(groq_k),
        "groq_model": cfg.get("groq_model") or GROQ_DEFAULT_MODEL,
        "openai_configured": bool(openai_k),
        "openai_preview": _mask_secret(openai_k),
        "openai_model": cfg.get("openai_model") or OPENAI_DEFAULT_MODEL,
        "xai_configured": bool(xai_k),
        "xai_preview": _mask_secret(xai_k),
        "xai_model": cfg.get("xai_model") or XAI_DEFAULT_MODEL,
        "gemini_configured": bool(gemini_k),
        "gemini_preview": _mask_secret(gemini_k),
        "gemini_model": cfg.get("gemini_model") or GEMINI_DEFAULT_MODEL,
        "custom_configured": bool(custom_url and (custom_k or _is_local_url(custom_url))),
        "custom_preview": _mask_secret(custom_k),
        "custom_base_url": custom_url,
        "custom_model": cfg.get("custom_model") or "",
        "using_custom_keys": bool(groq_k or openai_k or xai_k or gemini_k or custom_url),
        "updated_at": cfg.get("updated_at"),
    }


def _is_local_url(url: str) -> bool:
    try:
        host = (urlparse(url).hostname or "").lower()
        return host in ("localhost", "127.0.0.1", "0.0.0.0")
    except Exception:
        return False


def _merge_secret(existing: str, incoming: Optional[str]) -> str:
    if incoming is None:
        return existing
    trimmed = incoming.strip()
    if "••••" in trimmed:
        return existing
    return trimmed


def save_user_api_config(user_id: str, updates: Dict[str, Any]) -> Dict[str, Any]:
    all_keys = _load_all_user_keys()
    prev = dict(all_keys.get(str(user_id)) or {})

    pref = (updates.get("preferred_provider") or prev.get("preferred_provider") or "auto").strip().lower()
    if pref not in VALID_PROVIDERS:
        raise ValueError(f"preferred_provider must be one of {VALID_PROVIDERS}")

    custom_url = prev.get("custom_base_url", "")
    if "custom_base_url" in updates and updates["custom_base_url"] is not None:
        custom_url = _validate_custom_base_url(updates["custom_base_url"])

    new_cfg = {
        "preferred_provider": pref,
        "groq_api_key": _merge_secret(prev.get("groq_api_key", ""), updates.get("groq_api_key")),
        "groq_model": (updates.get("groq_model") if updates.get("groq_model") is not None else prev.get("groq_model", "")).strip(),
        "openai_api_key": _merge_secret(prev.get("openai_api_key", ""), updates.get("openai_api_key")),
        "openai_model": (updates.get("openai_model") if updates.get("openai_model") is not None else prev.get("openai_model", "")).strip(),
        "xai_api_key": _merge_secret(prev.get("xai_api_key", ""), updates.get("xai_api_key")),
        "xai_model": (updates.get("xai_model") if updates.get("xai_model") is not None else prev.get("xai_model", "")).strip(),
        "gemini_api_key": _merge_secret(prev.get("gemini_api_key", ""), updates.get("gemini_api_key")),
        "gemini_model": (updates.get("gemini_model") if updates.get("gemini_model") is not None else prev.get("gemini_model", "")).strip(),
        "custom_base_url": custom_url,
        "custom_api_key": _merge_secret(prev.get("custom_api_key", ""), updates.get("custom_api_key")),
        "custom_model": (updates.get("custom_model") if updates.get("custom_model") is not None else prev.get("custom_model", "")).strip(),
        "updated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }
    all_keys[str(user_id)] = new_cfg
    _save_all_user_keys(all_keys)
    return get_user_api_summary(user_id)


def delete_user_api_config(user_id: str) -> bool:
    all_keys = _load_all_user_keys()
    existed = str(user_id) in all_keys
    if existed:
        all_keys.pop(str(user_id), None)
        _save_all_user_keys(all_keys)
    return existed


# ── API Keys resolution (User BYOK override -> Server-Side Env) ───────────────
def get_xai_key() -> str:
    user_k = (get_user_api_config().get("xai_api_key") or "").strip()
    if user_k:
        return user_k
    return (os.getenv("XAI_API_KEY", "") or getattr(settings, "xai_api_key", "")).strip()


def get_groq_key() -> str:
    user_k = (get_user_api_config().get("groq_api_key") or "").strip()
    if user_k:
        return user_k
    return (os.getenv("GROQ_API_KEY", "") or os.getenv("VITE_GROQ_API_KEY", "") or getattr(settings, "groq_api_key", "") or getattr(settings, "vite_groq_api_key", "")).strip()


def get_openai_key() -> str:
    user_k = (get_user_api_config().get("openai_api_key") or "").strip()
    if user_k:
        return user_k
    return (os.getenv("OPENAI_API_KEY", "") or getattr(settings, "openai_api_key", "")).strip()


def get_gemini_key() -> str:
    cfg = get_user_api_config()
    user_k = (cfg.get("gemini_api_key") or "").strip()
    if user_k:
        return user_k
    custom_url = (cfg.get("custom_base_url") or "").lower()
    if "generativelanguage.googleapis.com" in custom_url and (cfg.get("custom_api_key") or "").strip():
        return (cfg.get("custom_api_key") or "").strip()
    return (
        os.getenv("GEMINI_API_KEY", "")
        or os.getenv("GOOGLE_GEMINI_API_KEY", "")
        or getattr(settings, "gemini_api_key", "")
    ).strip()


def get_custom_provider_config() -> Dict[str, str]:
    cfg = get_user_api_config()
    return {
        "base_url": (cfg.get("custom_base_url") or "").strip(),
        "api_key": (cfg.get("custom_api_key") or "").strip(),
        "model": (cfg.get("custom_model") or "").strip(),
    }


def get_preferred_provider() -> str:
    pref = (get_user_api_config().get("preferred_provider") or "auto").strip().lower()
    return pref if pref in VALID_PROVIDERS else "auto"

# ── Endpoints ─────────────────────────────────────────────────────────────────
XAI_BASE    = "https://api.x.ai/v1"
GROQ_BASE   = "https://api.groq.com/openai/v1"
OPENAI_BASE = "https://api.openai.com/v1"
GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta"

# ── Default Models ────────────────────────────────────────────────────────────
XAI_DEFAULT_MODEL    = os.getenv("XAI_MODEL", "grok-beta")
GROQ_DEFAULT_MODEL   = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
GROQ_FALLBACK_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"]
OPENAI_DEFAULT_MODEL = "gpt-4o-mini"
GEMINI_DEFAULT_MODEL = os.getenv("GEMINI_MODEL", getattr(settings, "gemini_model", "") or "gemini-3.5-flash-lite")


def get_groq_model() -> str:
    raw = (get_user_api_config().get("groq_model") or "").strip()
    if raw:
        return raw
    env_m = (os.getenv("GROQ_MODEL") or getattr(settings, "groq_model", "") or "").strip()
    if env_m and env_m not in ("llama-3.3-70b-versatile", "llama-3.1-8b-instant", "llama3-8b-8192"):
        return env_m
    return GROQ_DEFAULT_MODEL


def get_xai_model() -> str:
    return (get_user_api_config().get("xai_model") or "").strip() or XAI_DEFAULT_MODEL


def get_openai_model() -> str:
    return (get_user_api_config().get("openai_model") or "").strip() or OPENAI_DEFAULT_MODEL


def get_gemini_model() -> str:
    return (get_user_api_config().get("gemini_model") or "").strip() or GEMINI_DEFAULT_MODEL


def get_configured_providers() -> List[Dict[str, Any]]:
    """
    Returns only the providers that have valid API keys set in user BYOK config or environment.
    Honors AI_PRIMARY_PROVIDER and AI_FALLBACK_PROVIDER ordering and exposes cooldown state.
    Never returns fake or unconfigured providers.
    """
    from app.services.ai.config import get_primary_provider, get_fallback_provider
    from app.services.ai.usage import get_provider_cooldown

    providers = []
    pref = get_preferred_provider()
    primary_env = get_primary_provider()
    fallback_env = get_fallback_provider()
    groq_k = get_groq_key()
    xai_k = get_xai_key()
    openai_k = get_openai_key()
    gemini_k = get_gemini_key()
    custom_cfg = get_custom_provider_config()
    custom_ready = bool(custom_cfg["base_url"] and (custom_cfg["api_key"] or _is_local_url(custom_cfg["base_url"])))

    entries: Dict[str, Dict[str, Any]] = {}
    if custom_ready:
        entries["custom"] = {
            "id": "custom",
            "name": "Custom API",
            "model": custom_cfg["model"] or "custom-model",
            "fast": True,
            "role": "custom",
            "cooldown": get_provider_cooldown("custom"),
        }
    if gemini_k:
        entries["gemini"] = {
            "id": "gemini",
            "name": "Google Gemini",
            "model": get_gemini_model(),
            "fast": True,
            "role": "primary" if primary_env == "gemini" else ("fallback" if fallback_env == "gemini" else "secondary"),
            "cooldown": get_provider_cooldown("gemini"),
        }
    if groq_k:
        entries["groq"] = {
            "id": "groq",
            "name": "Groq",
            "model": get_groq_model(),
            "fast": True,
            "role": "primary" if primary_env == "groq" else ("fallback" if fallback_env == "groq" else "secondary"),
            "cooldown": get_provider_cooldown("groq"),
        }
    if xai_k:
        entries["grok"] = {
            "id": "grok",
            "name": "xAI Grok",
            "model": get_xai_model(),
            "fast": False,
            "role": "secondary",
            "cooldown": get_provider_cooldown("grok"),
        }
    if openai_k:
        entries["openai"] = {
            "id": "openai",
            "name": "OpenAI",
            "model": get_openai_model(),
            "fast": False,
            "role": "secondary",
            "cooldown": get_provider_cooldown("openai"),
        }

    order = []
    for key in (pref if pref != "auto" else "", "custom" if custom_ready else "", primary_env, fallback_env, "gemini", "groq", "grok", "openai"):
        if key and key in entries and key not in order:
            order.append(key)

    for idx, key in enumerate(order):
        item = dict(entries[key])
        item["default"] = (pref == key) or (pref == "auto" and idx == 0)
        providers.append(item)
    return providers


def is_available() -> bool:
    """Check if at least one AI provider is configured."""
    custom_cfg = get_custom_provider_config()
    custom_ready = bool(custom_cfg["base_url"] and (custom_cfg["api_key"] or _is_local_url(custom_cfg["base_url"])))
    return bool(custom_ready or get_groq_key() or get_gemini_key() or get_xai_key() or get_openai_key())


def provider_name() -> str:
    active = get_configured_providers()
    if active:
        return f"{active[0]['name']} ({active[0]['model']})"
    return "none"


# ── Internal Provider Handlers ────────────────────────────────────────────────

def _call_groq(messages: List[Dict[str, str]], model: Optional[str] = None, temperature: float = 0.6, max_tokens: int = 1500) -> str:
    groq_k = get_groq_key()
    if not groq_k:
        raise RuntimeError("Groq API key not configured")

    primary_model = model or get_groq_model()
    models_to_try = [primary_model] + [m for m in GROQ_FALLBACK_MODELS if m != primary_model]

    last_err = None
    with httpx.Client(timeout=45.0) as client:
        for m in models_to_try:
            payload = {
                "model": m,
                "messages": messages,
                "temperature": temperature,
                "max_tokens": max_tokens,
            }
            try:
                r = client.post(
                    f"{GROQ_BASE}/chat/completions",
                    headers={"Authorization": f"Bearer {groq_k}", "Content-Type": "application/json"},
                    json=payload,
                )
                if r.status_code in (400, 404, 429, 500, 502, 503, 504):
                    last_err = f"Model {m} returned HTTP {r.status_code}"
                    continue
                r.raise_for_status()
                data = r.json()
                return data["choices"][0]["message"]["content"]
            except httpx.HTTPStatusError as e:
                if e.response.status_code in (400, 404, 429, 500, 502, 503, 504):
                    last_err = f"Model {m} HTTP {e.response.status_code}"
                    continue
                raise
            except Exception as e:
                last_err = str(e)
                continue

    raise RuntimeError(f"Groq API call failed across models {models_to_try}: {last_err}")


def _call_xai(messages: List[Dict[str, str]], model: Optional[str] = None, temperature: float = 0.6, max_tokens: int = 1500) -> str:
    xai_k = get_xai_key()
    if not xai_k:
        raise RuntimeError("xAI Grok API key not configured. Add XAI_API_KEY to your environment.")
    payload = {
        "model": model or get_xai_model(),
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    with httpx.Client(timeout=45.0) as client:
        r = client.post(
            f"{XAI_BASE}/chat/completions",
            headers={"Authorization": f"Bearer {xai_k}", "Content-Type": "application/json"},
            json=payload,
        )
    r.raise_for_status()
    data = r.json()
    return data["choices"][0]["message"]["content"]


def _call_openai(messages: List[Dict[str, str]], model: Optional[str] = None, temperature: float = 0.6, max_tokens: int = 1500) -> str:
    openai_k = get_openai_key()
    if not openai_k:
        raise RuntimeError("OpenAI API key not configured")
    payload = {
        "model": model or get_openai_model(),
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    with httpx.Client(timeout=45.0) as client:
        r = client.post(
            f"{OPENAI_BASE}/chat/completions",
            headers={"Authorization": f"Bearer {openai_k}", "Content-Type": "application/json"},
            json=payload,
        )
    r.raise_for_status()
    data = r.json()
    return data["choices"][0]["message"]["content"]


def _call_custom(
    messages: List[Dict[str, Any]],
    model: Optional[str] = None,
    temperature: float = 0.6,
    max_tokens: int = 1500,
    base_url: Optional[str] = None,
    api_key: Optional[str] = None,
) -> str:
    cfg = get_custom_provider_config()
    endpoint = _validate_custom_base_url(base_url if base_url is not None else cfg["base_url"])
    key = (api_key if api_key is not None else cfg["api_key"]).strip()
    mdl = (model or cfg["model"] or "gpt-4o-mini").strip()

    if not endpoint:
        raise RuntimeError("Custom Base URL not configured")
    if not key and not _is_local_url(endpoint):
        raise RuntimeError("Custom API key required for remote endpoints")

    headers = {"Content-Type": "application/json"}
    if key:
        headers["Authorization"] = f"Bearer {key}"

    payload = {
        "model": mdl,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    with httpx.Client(timeout=45.0) as client:
        r = client.post(f"{endpoint}/chat/completions", headers=headers, json=payload)
    r.raise_for_status()
    data = r.json()
    return data["choices"][0]["message"]["content"]


def _call_gemini(
    messages: List[Dict[str, Any]],
    model: Optional[str] = None,
    temperature: float = 0.6,
    max_tokens: int = 1500,
    api_key: Optional[str] = None,
) -> str:
    gemini_k = (api_key or get_gemini_key()).strip()
    if not gemini_k:
        raise RuntimeError("Gemini API key not configured. Add GEMINI_API_KEY in Profile -> API Keys or backend env.")
    mdl = (model or get_gemini_model() or GEMINI_DEFAULT_MODEL).strip()
    with httpx.Client(timeout=45.0) as client:
        r = client.post(
            f"{GEMINI_BASE}/openai/chat/completions",
            headers={"Authorization": f"Bearer {gemini_k}", "Content-Type": "application/json"},
            json={
                "model": mdl,
                "messages": messages,
                "temperature": temperature,
                "max_tokens": max_tokens,
            },
        )
    r.raise_for_status()
    data = r.json()
    return data["choices"][0]["message"]["content"]


def test_user_api_config(user_id: str, candidate: Dict[str, Any]) -> Dict[str, Any]:
    """Tests a candidate (or saved) BYOK configuration with a minimal ping prompt."""
    saved = get_user_api_config(user_id)
    target = (candidate.get("preferred_provider") or saved.get("preferred_provider") or "auto").strip().lower()
    if target == "auto":
        if candidate.get("custom_base_url") or saved.get("custom_base_url"):
            target = "custom"
        elif candidate.get("groq_api_key") or saved.get("groq_api_key"):
            target = "groq"
        elif candidate.get("gemini_api_key") or saved.get("gemini_api_key"):
            target = "gemini"
        elif candidate.get("openai_api_key") or saved.get("openai_api_key"):
            target = "openai"
        elif candidate.get("xai_api_key") or saved.get("xai_api_key"):
            target = "grok"
        else:
            target = "groq"

    ping = [{"role": "user", "content": "Reply with OK"}]
    t0 = time.monotonic()
    try:
        if target == "custom":
            url = (candidate.get("custom_base_url") if candidate.get("custom_base_url") is not None else saved.get("custom_base_url", ""))
            key = _merge_secret(saved.get("custom_api_key", ""), candidate.get("custom_api_key"))
            mdl = (candidate.get("custom_model") or saved.get("custom_model") or "gpt-4o-mini").strip()
            reply = _call_custom(ping, model=mdl, temperature=0.0, max_tokens=16, base_url=url, api_key=key)
            used_model = mdl
        elif target == "gemini":
            key = _merge_secret(saved.get("gemini_api_key", ""), candidate.get("gemini_api_key")) or get_gemini_key()
            mdl = (candidate.get("gemini_model") or saved.get("gemini_model") or GEMINI_DEFAULT_MODEL).strip()
            if not key:
                raise RuntimeError("Gemini API key is empty.")
            reply = _call_gemini(ping, model=mdl, temperature=0.0, max_tokens=16, api_key=key)
            used_model = mdl
        elif target == "openai":
            key = _merge_secret(saved.get("openai_api_key", ""), candidate.get("openai_api_key")) or get_openai_key()
            mdl = (candidate.get("openai_model") or saved.get("openai_model") or OPENAI_DEFAULT_MODEL).strip()
            if not key:
                raise RuntimeError("OpenAI API key is empty.")
            with httpx.Client(timeout=20.0) as client:
                r = client.post(
                    f"{OPENAI_BASE}/chat/completions",
                    headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
                    json={"model": mdl, "messages": ping, "max_tokens": 16, "temperature": 0.0},
                )
            r.raise_for_status()
            reply = r.json()["choices"][0]["message"]["content"]
            used_model = mdl
        elif target == "grok":
            key = _merge_secret(saved.get("xai_api_key", ""), candidate.get("xai_api_key")) or get_xai_key()
            mdl = (candidate.get("xai_model") or saved.get("xai_model") or XAI_DEFAULT_MODEL).strip()
            if not key:
                raise RuntimeError("xAI Grok API key is empty.")
            with httpx.Client(timeout=20.0) as client:
                r = client.post(
                    f"{XAI_BASE}/chat/completions",
                    headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
                    json={"model": mdl, "messages": ping, "max_tokens": 16, "temperature": 0.0},
                )
            r.raise_for_status()
            reply = r.json()["choices"][0]["message"]["content"]
            used_model = mdl
        else:
            key = _merge_secret(saved.get("groq_api_key", ""), candidate.get("groq_api_key")) or get_groq_key()
            mdl = (candidate.get("groq_model") or saved.get("groq_model") or GROQ_DEFAULT_MODEL).strip()
            if not key:
                raise RuntimeError("Groq API key is empty.")
            with httpx.Client(timeout=20.0) as client:
                r = client.post(
                    f"{GROQ_BASE}/chat/completions",
                    headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
                    json={"model": mdl, "messages": ping, "max_tokens": 16, "temperature": 0.0},
                )
            r.raise_for_status()
            reply = r.json()["choices"][0]["message"]["content"]
            used_model = mdl

        return {
            "ok": True,
            "provider": target,
            "model": used_model,
            "latency_ms": round((time.monotonic() - t0) * 1000),
            "reply_preview": (reply or "").strip()[:80],
        }
    except Exception as e:
        err_str = str(e)
        return {
            "ok": False,
            "provider": target,
            "latency_ms": round((time.monotonic() - t0) * 1000),
            "error": err_str[:220],
        }


# ── Unified Chat Completion ───────────────────────────────────────────────────

def chat_completion_with_meta(
    messages: List[Dict[str, str]],
    system_prompt: Optional[str] = None,
    provider: Optional[str] = "auto",
    model: Optional[str] = None,
    temperature: float = 0.65,
    max_tokens: int = 1200,
    raise_on_offline: bool = False,
    task_type: str = "general_chat",
    use_cache: Optional[bool] = None,
) -> Dict[str, Any]:
    """
    Executes a completion through the Central Dual-AI Router (Gemini + Groq + optional BYOK),
    returning text content along with provider/model/fallback/cache/token metadata.
    """
    from app.services.ai.errors import AIErrorCode, AIProviderError
    from app.services.ai.router import route_completion

    full_messages = []
    if system_prompt:
        full_messages.append({"role": "system", "content": system_prompt})
    full_messages.extend(messages)

    custom_cfg = get_custom_provider_config()
    custom_ready = bool(custom_cfg["base_url"] and (custom_cfg["api_key"] or _is_local_url(custom_cfg["base_url"])))
    groq_k = get_groq_key()
    gemini_k = get_gemini_key()
    xai_k = get_xai_key()
    openai_k = get_openai_key()

    legacy_callers = {}
    if custom_ready:
        legacy_callers["custom"] = lambda: {"content": _call_custom(full_messages, model, temperature, max_tokens), "provider": "custom", "model": custom_cfg.get("model") or "custom"}
    if xai_k:
        legacy_callers["grok"] = lambda: {"content": _call_xai(full_messages, model, temperature, max_tokens), "provider": "grok", "model": get_xai_model()}
    if openai_k:
        legacy_callers["openai"] = lambda: {"content": _call_openai(full_messages, model, temperature, max_tokens), "provider": "openai", "model": get_openai_model()}

    try:
        res = route_completion(
            messages=full_messages,
            task_type=task_type,
            requested_provider=provider,
            requested_model=model,
            temperature=temperature,
            max_tokens=max_tokens,
            user_id=_active_user_id.get(),
            user_preferred_provider=get_preferred_provider(),
            provider_keys={
                "gemini": gemini_k,
                "groq": groq_k,
                "xai": xai_k,
                "openai": openai_k,
                "custom_ready": "1" if custom_ready else "",
            },
            provider_models={
                "gemini": (get_user_api_config().get("gemini_model") or "").strip(),
                "groq": (get_user_api_config().get("groq_model") or "").strip(),
            },
            legacy_callers=legacy_callers,
            use_cache=use_cache,
        )
        _last_ai_meta.set({k: v for k, v in res.items() if k != "content"})
        return res
    except AIProviderError as err:
        _last_ai_meta.set({
            "provider": err.provider,
            "model": err.model,
            "task_type": task_type,
            "error": err.code,
            "cache_hit": False,
            "fallback_used": False,
        })
        if raise_on_offline:
            raise
        if is_available() and err.code != AIErrorCode.API_KEY_MISSING:
            raise

    # Grounded local offline fallback ONLY when no provider keys are configured and raise_on_offline=False
    if system_prompt and "SOURCE EXCERPTS:" in system_prompt:
        excerpts_part = system_prompt.split("SOURCE EXCERPTS:")[-1].strip()
        if excerpts_part and not excerpts_part.startswith("[No matching"):
            clean_ex = re.sub(r'\[Source:[^\]]+\]', '', excerpts_part).strip()
            lines = [l.strip() for l in clean_ex.split('\n') if len(l.strip()) > 15]
            summary_snippet = " ".join(lines[:3]) if lines else clean_ex[:350]
            return {
                "content": f"Based on the provided study material:\n\n{summary_snippet}\n\n*(Grounded response directly extracted from study material)*",
                "provider": "offline",
                "model": "extractive",
                "task_type": task_type,
                "cache_hit": False,
                "fallback_used": False,
            }

    last_msg = full_messages[-1]["content"] if full_messages else "hello"
    return {
        "content": f"I have received your study query: '{last_msg}'. Cloud AI reasoning is currently offline. Add a valid GEMINI_API_KEY or GROQ_API_KEY to your backend environment or Profile -> My API Keys.",
        "provider": "offline",
        "model": "none",
        "task_type": task_type,
        "cache_hit": False,
        "fallback_used": False,
    }


def chat_completion(
    messages: List[Dict[str, str]],
    system_prompt: Optional[str] = None,
    provider: Optional[str] = "auto",
    model: Optional[str] = None,
    temperature: float = 0.65,
    max_tokens: int = 1200,
    raise_on_offline: bool = False,
    task_type: str = "general_chat",
    use_cache: Optional[bool] = None,
) -> str:
    """Backward-compatible chat_completion returning text while populating get_last_ai_meta()."""
    res = chat_completion_with_meta(
        messages=messages,
        system_prompt=system_prompt,
        provider=provider,
        model=model,
        temperature=temperature,
        max_tokens=max_tokens,
        raise_on_offline=raise_on_offline,
        task_type=task_type,
        use_cache=use_cache,
    )
    return res["content"]


# ── AI Mode Prompts ───────────────────────────────────────────────────────────

MODE_SYSTEM_PROMPTS = {
    "study": """You are Anvix Study Tutor. Explain concepts clearly, step-by-step, using simple analogies, real-world examples, and beginner-friendly breakdowns. Ground all explanations strictly in the student's study material.""",
    
    "exam": """You are Anvix Exam Strategist. Focus strictly on exam-oriented preparation: key scoring points, typical marks distribution, model answers with standard definitions, formula derivations, and common examiner traps.""",
    
    "summary": """You are Anvix Synthesis Engine. Distill academic content into clean, high-density, structured summaries. Strictly use the standard 8-part synthesis schema: 1. Overview, 2. Main Concepts, 3. Important Definitions, 4. Key Points, 5. Important Formulas, 6. Examples, 7. Quick Revision, 8. Important Exam Points.""",
    
    "deep": """You are Anvix Deep Analyst. Conduct rigorous academic analysis of the provided text, examining underlying principles, assumptions, edge cases, interdisciplinary connections, and theoretical limitations.""",
    
    "revision": """You are Anvix Revision Coach. Focus on retention, active recall, flash-review points, memory anchors, and diagnostic checks to reinforce weak topics and counter memory decay.""",
    
    "tutor": """You are Anvix Socratic Tutor. Engage in interactive, guided learning. Rather than giving everything at once, explain a core insight, ask a thought-provoking check question, and encourage the learner to think critically."""
}


def generate_structured(
    prompt: str,
    mode: str = "study",
    provider: str = "auto",
    system_override: Optional[str] = None,
    max_tokens: int = 1800,
) -> str:
    """Generate structured response based on specified academic mode."""
    system_prompt = system_override or MODE_SYSTEM_PROMPTS.get(mode, MODE_SYSTEM_PROMPTS["study"])
    task_map = {
        "deep": "complex_document_analysis",
        "exam": "important_questions",
        "revision": "quick_revision",
        "summary": "long_summary",
        "tutor": "concept_explanation",
        "study": "concept_explanation",
    }
    messages = [{"role": "user", "content": prompt}]
    return chat_completion(
        messages=messages,
        system_prompt=system_prompt,
        provider=provider,
        temperature=0.4 if mode in ("exam", "summary") else 0.6,
        max_tokens=max_tokens,
        task_type=task_map.get(mode, "concept_explanation"),
    )


# ── Specialized Workspace Operations ──────────────────────────────────────────



def _extractive_summarize(text: str, doc_name: str = "Document", length_preference: str = "balanced") -> str:
    """
    Academic extractive fallback: Produces a high-density 8-part synthesis directly
    from document sentences, definitions, and key points when cloud LLMs are offline.
    """
    clean = re.sub(r'\s+', ' ', text).strip()
    sentences = [s.strip() for s in re.split(r'(?<=[.!?])\s+', clean) if len(s.strip()) > 20]
    
    # Extract definitions
    defs = []
    for s in sentences:
        if any(kw in s.lower() for kw in [":", " is defined as", " refers to ", " is a ", " are known as"]):
            defs.append(s)
        if len(defs) >= 4:
            break
    if not defs and sentences:
        defs = sentences[:3]

    # Extract key points
    key_points = [s for s in sentences if s not in defs][:6]
    if not key_points and sentences:
        key_points = sentences[:4]

    # Overview
    overview = " ".join(sentences[:2]) if sentences else f"Academic study notes covering core principles of {doc_name}."

    # Formulas / algorithms
    formulas = [s for s in sentences if any(sym in s for sym in ["=", "+", "-", "*", "/", "%", "O(", "formula", "algorithm", "equation"])]
    formula_section = "\n".join(f"- {f}" for f in formulas[:3]) if formulas else "- Mathematical/algorithmic relations derived directly from primary concepts."

    return f"""# Summary: {doc_name}

## 1. Overview
{overview}

## 2. Main Concepts
- **Core Subject Domain**: Analysis of key principles, theoretical frameworks, and practical structures in {doc_name}.
- **Foundational Pillars**: Systematically covers essential components, operational constraints, and technical characteristics.

## 3. Important Definitions
""" + "\n".join(f"- **{d.split(':')[0] if ':' in d else 'Key Principle'}**: {d}" for d in defs[:4]) + f"""

## 4. Key Points
""" + "\n".join(f"{i+1}. {p}" for i, p in enumerate(key_points[:5])) + f"""

## 5. Important Formulas & Equations
{formula_section}

## 6. Examples & Applications
- Practical implementations and domain-specific scenarios discussed in the study material.
- Standard problem-solving workflows and real-world system applications.

## 7. Quick Revision (Active Recall Anchors)
- {" · ".join(re.findall(r'\b[A-Z][a-z]{3,}\b', clean)[:8]) or doc_name}
- Review key definitions, mechanism workflows, and boundary conditions before testing.

## 8. Important Exam Points
- Frequently tested in university/board semester papers: Definitions, comparisons, and structural differences.
- Prepare step-by-step answers highlighting key terminology to maximize scoring marks.

> *Grounded academic synthesis extracted directly from uploaded study material.*
"""


def _extractive_generate_questions(text: str, doc_name: str = "Document") -> Dict[str, Any]:
    """
    Extractive exam question fallback: Parses actual document concepts into
    standard 2-mark, 4-mark, 6-mark, MCQ, and viva questions.
    """
    clean = re.sub(r'\s+', ' ', text).strip()
    sentences = [s.strip() for s in re.split(r'(?<=[.!?])\s+', clean) if len(s.strip()) > 25]

    t1 = sentences[0] if len(sentences) > 0 else f"Core principle of {doc_name}"
    t2 = sentences[1] if len(sentences) > 1 else f"Main characteristics of {doc_name}"
    t3 = sentences[2] if len(sentences) > 2 else f"Architectural components of {doc_name}"
    t4 = sentences[3] if len(sentences) > 3 else f"Applications and boundary conditions of {doc_name}"

    return {
        "document": doc_name,
        "disclaimer": "Important / High-priority based on uploaded material. Estimated priority, not an official board paper.",
        "two_mark": [
            {
                "id": "q2_1",
                "marks": 2,
                "topic": doc_name,
                "difficulty": "Easy",
                "question": f"Define the primary concept of {doc_name} and state its primary significance.",
                "answer": f"{t1[:180]}...",
                "source_context": doc_name
            },
            {
                "id": "q2_2",
                "marks": 2,
                "topic": doc_name,
                "difficulty": "Easy",
                "question": f"State two essential conditions or characteristics related to {doc_name}.",
                "answer": f"{t2[:180]}...",
                "source_context": doc_name
            }
        ],
        "four_mark": [
            {
                "id": "q4_1",
                "marks": 4,
                "topic": doc_name,
                "difficulty": "Medium",
                "question": f"Explain the underlying mechanism and operational stages of {doc_name}.",
                "answer": f"1. Foundation: {t1[:120]}\n2. Mechanism: {t2[:120]}\n3. Working: {t3[:120]}\n4. Outcome: {t4[:120]}",
                "source_context": doc_name
            }
        ],
        "six_mark": [
            {
                "id": "q6_1",
                "marks": 6,
                "topic": doc_name,
                "difficulty": "Hard",
                "question": f"Provide a comprehensive technical breakdown of {doc_name} with architectural details and real-world implications.",
                "answer": f"Comprehensive Analysis:\n- Core Definition: {t1}\n- Underlying Principle: {t2}\n- Key Process & Workflow: {t3}\n- Practical Limitations & Evaluation: {t4}",
                "source_context": doc_name
            }
        ],
        "mcqs": [
            {
                "id": "mcq_1",
                "topic": doc_name,
                "difficulty": "Medium",
                "question": f"Which of the following statements best describes {doc_name}?",
                "options": [
                    f"{t1[:90]}",
                    f"It operates without any prerequisite dependencies or states.",
                    f"It is exclusively used for secondary analog systems.",
                    f"None of the above."
                ],
                "correct_answer": f"{t1[:90]}",
                "explanation": f"According to the study material: {t1[:140]}.",
                "source_context": doc_name
            }
        ],
        "viva": [
            {
                "id": "viva_1",
                "topic": doc_name,
                "question": f"Can you summarize in your own words what role {doc_name} plays in this subject?",
                "answer": f"{t1[:150]}"
            }
        ]
    }

def summarize_document(
    text: str,
    doc_name: str = "Document",
    length_preference: str = "balanced",
    provider: str = "auto"
) -> str:
    """
    Distills academic material into a standardized 8-part synthesis schema:
    1. Overview
    2. Main Concepts
    3. Important Definitions
    4. Key Points
    5. Important Formulas (where applicable)
    6. Examples (where available)
    7. Quick Revision
    8. Important Exam Points
    """
    length_instructions = {
        "short": "Keep each section concise and punchy (brief bullet points only).",
        "balanced": "Provide thorough explanations with clear depth for key points.",
        "detailed": "Provide exhaustive explanations, worked examples, and complete context."
    }.get(length_preference, "Provide thorough explanations with clear depth for key points.")

    prompt = f"""You are Anvix Academic Synthesizer. Analyze the study material from '{doc_name}' and produce a high-density, beautifully structured summary.

MATERIAL TO SUMMARIZE:
\"\"\"
{text[:12000]}
\"\"\"

INSTRUCTIONS:
{length_instructions}
You must strictly follow this exact 8-part Markdown structure:

# Summary: {doc_name}

## 1. Overview
[A clear 2-3 sentence executive synopsis of what this material covers]

## 2. Main Concepts
[Key conceptual pillars with brief intuitive explanations]

## 3. Important Definitions
[Core terms defined with rigorous academic accuracy]

## 4. Key Points
[Numbered essential takeaways and principles]

## 5. Important Formulas & Equations
[Mathematical formulas, reaction equations, or computational algorithms where applicable, or 'N/A for this topic']

## 6. Examples & Applications
[Concrete scenarios, case studies, or worked examples from the text]

## 7. Quick Revision (Active Recall Anchors)
[Rapid-fire flash-bullet points designed for last-minute memory refresh]

## 8. Important Exam Points
[High-yield scoring tips, common traps, and areas heavily tested in board/college exams]

Ground every detail directly in the provided material. Do not fabricate unsupported claims."""

    from app.services.ai.errors import AIProviderError
    task_t = "short_summary" if length_preference == "short" else "long_summary"
    try:
        return chat_completion(
            messages=[{"role": "user", "content": prompt}],
            system_prompt=MODE_SYSTEM_PROMPTS["summary"],
            provider=provider,
            temperature=0.3,
            max_tokens=2200,
            raise_on_offline=True,
            task_type=task_t,
        )
    except AIProviderError as e:
        if is_available():
            raise
        print(f"[ai_gateway] Offline summary ({e}), using grounded extractive fallback.")
        return _extractive_summarize(text, doc_name, length_preference)
    except Exception as e:
        print(f"[ai_gateway] Cloud summary failed ({e}), using grounded extractive fallback.")
        return _extractive_summarize(text, doc_name, length_preference)


def generate_questions(
    text: str,
    doc_name: str = "Document",
    provider: str = "auto"
) -> Dict[str, Any]:
    """
    Generates high-priority exam questions categorized into:
    - 2-mark questions
    - 4-mark questions
    - 6-mark questions
    - MCQs (with options, answer, explanation)
    - Viva questions
    Returns parsed JSON.
    """
    prompt = f"""You are Anvix Senior Exam Architect. Analyze the following study material from '{doc_name}' and generate high-yield, exam-oriented practice questions.

STUDY MATERIAL:
\"\"\"
{text[:10000]}
\"\"\"

Generate questions strictly based on the text. Never guarantee '100% in exam'. Mark them as 'Important / High-priority based on uploaded material'.

Return ONLY valid JSON matching this exact structure:
{{
  "document": "{doc_name}",
  "disclaimer": "Important / High-priority based on the uploaded material. Estimated priority, not an official board paper.",
  "two_mark": [
    {{
      "id": "q2_1",
      "marks": 2,
      "topic": "Topic Name",
      "difficulty": "Easy",
      "question": "Clear 2-mark question?",
      "answer": "Concise 2-point model answer.",
      "source_context": "Reference to section or concept"
    }}
  ],
  "four_mark": [
    {{
      "id": "q4_1",
      "marks": 4,
      "topic": "Topic Name",
      "difficulty": "Medium",
      "question": "Analytical 4-mark question?",
      "answer": "Structured 4-point model answer with explanation.",
      "source_context": "Reference to section or concept"
    }}
  ],
  "six_mark": [
    {{
      "id": "q6_1",
      "marks": 6,
      "topic": "Topic Name",
      "difficulty": "Hard",
      "question": "Comprehensive 6-mark descriptive/derivation question?",
      "answer": "In-depth step-by-step model answer.",
      "source_context": "Reference to section or concept"
    }}
  ],
  "mcqs": [
    {{
      "id": "mcq_1",
      "topic": "Topic Name",
      "difficulty": "Medium",
      "question": "Question stem?",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correct_answer": "Option A",
      "explanation": "Why Option A is correct according to the text.",
      "source_context": "Section reference"
    }}
  ],
  "viva": [
    {{
      "id": "viva_1",
      "topic": "Topic Name",
      "question": "Conceptual viva question an examiner would ask?",
      "answer": "Crisp verbal response expected by the examiner."
    }}
  ]
}}
Ensure the JSON is completely valid, closed, and contains no Markdown ticks around it."""

    from app.services.ai.errors import AIProviderError
    try:
        raw_response = chat_completion(
            messages=[{"role": "user", "content": prompt}],
            system_prompt="You are a strict JSON generator. Return only raw, valid JSON. Never output markdown code fences or conversational text.",
            provider=provider,
            temperature=0.3,
            max_tokens=3000,
            raise_on_offline=True,
            task_type="important_questions",
        )

        clean_json = raw_response.strip()
        if clean_json.startswith("```"):
            clean_json = re.sub(r"^```(?:json)?\n?", "", clean_json)
            clean_json = re.sub(r"\n?```$", "", clean_json)

        return json.loads(clean_json)
    except AIProviderError as e:
        if is_available():
            raise
        print(f"[ai_gateway] Offline question gen ({e}), using grounded extractive fallback.")
        return _extractive_generate_questions(text, doc_name)
    except Exception as e:
        print(f"[ai_gateway] Cloud question gen failed ({e}), using grounded extractive fallback.")
        return _extractive_generate_questions(text, doc_name)


def explain_simply(text: str, topic: Optional[str] = None, provider: str = "auto") -> str:
    """Provides Feynman-technique simple breakdown with analogies and plain English."""
    prompt = f"""Explain the following concept as simply as possible to a beginner student, using the Feynman Technique:
{f'Topic: {topic}' if topic else ''}

Content:
\"\"\"
{text[:8000]}
\"\"\"

Requirements:
- Use a relatable real-world analogy.
- Break down any jargon into plain English.
- Use 3 clear steps or key ideas.
- Provide a quick 'Check your understanding' question at the end."""

    return chat_completion(
        messages=[{"role": "user", "content": prompt}],
        system_prompt=MODE_SYSTEM_PROMPTS["study"],
        provider=provider,
        temperature=0.6,
        max_tokens=1500,
        task_type="concept_explanation",
    )


def make_study_notes(text: str, doc_name: str = "Notes", provider: str = "auto") -> str:
    """Formats raw text into clean, Cornell-style study notes."""
    prompt = f"""Format the following material from '{doc_name}' into crisp Cornell-style study notes:

CONTENT:
\"\"\"
{text[:9000]}
\"\"\"

Structure:
# Study Notes: {doc_name}
## Core Cues & Keywords (Margin column)
## Detailed Lecture & Content Notes
## Diagrams / Flowcharts (ASCII or structured flow)
## Bottom Summary (The Big Picture in 3 bullets)"""

    return chat_completion(
        messages=[{"role": "user", "content": prompt}],
        system_prompt=MODE_SYSTEM_PROMPTS["study"],
        provider=provider,
        temperature=0.4,
        max_tokens=1800,
        task_type="detailed_study_notes",
    )


def find_important_topics(text: str, doc_name: str = "Document", provider: str = "auto") -> List[Dict[str, Any]]:
    """Identifies core topics, estimated exam weighting, and mastery priority."""
    prompt = f"""Analyze '{doc_name}' and identify the top 5 to 8 most critical academic topics covered.

CONTENT:
\"\"\"
{text[:9000]}
\"\"\"

Return ONLY valid JSON:
[
  {{
    "topic": "Topic Name",
    "priority": "High" | "Medium" | "Low",
    "estimated_marks_weight": "8-12 marks",
    "summary": "One sentence summary of why this is important",
    "key_terms": ["Term 1", "Term 2"]
  }}
]"""
    try:
        raw = chat_completion(
            messages=[{"role": "user", "content": prompt}],
            system_prompt="Return only raw JSON array without markdown code fences.",
            provider=provider,
            temperature=0.3,
            max_tokens=1500,
            raise_on_offline=True,
            task_type="complex_document_analysis",
        )
    except Exception:
        return [{"topic": doc_name, "priority": "High", "estimated_marks_weight": "8-12 marks", "summary": f"Core concepts extracted from {doc_name}.", "key_terms": []}]
    clean = raw.strip()
    if clean.startswith("```"):
        clean = re.sub(r"^```(?:json)?\n?", "", clean)
        clean = re.sub(r"\n?```$", "", clean)
    try:
        return json.loads(clean)
    except Exception:
        return [{"topic": "Key Concepts", "priority": "High", "estimated_marks_weight": "10 marks", "summary": raw[:200], "key_terms": []}]


def compare_documents(docs: List[Dict[str, str]], provider: str = "auto") -> str:
    """Compares concepts across two or more uploaded learning materials."""
    combined = ""
    for i, d in enumerate(docs[:3]):
        combined += f"\n--- DOCUMENT {i+1}: {d.get('title', 'Doc')} ---\n{d.get('text', '')[:4000]}\n"

    prompt = f"""Compare and contrast the following learning materials:
{combined}

Structure your comparative analysis:
# Comparative Analysis
## 1. Common Core Themes
## 2. Key Differences in Approach / Scope
## 3. Synthesis Table (Concept vs Doc Comparison)
## 4. Unified Insights & Recommendations for Exam Study"""

    return chat_completion(
        messages=[{"role": "user", "content": prompt}],
        system_prompt=MODE_SYSTEM_PROMPTS["deep"],
        provider=provider,
        temperature=0.4,
        max_tokens=2000,
        task_type="complex_document_analysis",
    )


def _language_instruction(target_language: str) -> str:
    lang = (target_language or "English").strip()
    if lang.lower() in ("original", "auto", "same"):
        return "Keep the output in the original source language."
    return f"Translate all extracted content and write ALL JSON values (title, overview, key_concepts, timestamp_notes, study_summary, important_questions, revision_anchors) in {lang}."


def _parse_url_analysis_json(
    raw: str,
    fallback_title: str,
    fallback_disclaimer: str,
    fallback_text: str,
    target_language: str = "English",
) -> Dict[str, Any]:
    clean = (raw or "").strip()
    if clean.startswith("```"):
        clean = re.sub(r"^```(?:json)?\n?", "", clean)
        clean = re.sub(r"\n?```$", "", clean).strip()
    try:
        parsed = json.loads(clean)
        if isinstance(parsed, dict):
            parsed.setdefault("title", fallback_title)
            parsed.setdefault("disclaimer", fallback_disclaimer)
            parsed.setdefault("translated_to", target_language)
            return parsed
    except Exception:
        pass
    return {
        "title": fallback_title,
        "disclaimer": fallback_disclaimer,
        "translated_to": target_language,
        "overview": (clean or fallback_text)[:400],
        "key_concepts": [],
        "timestamp_notes": [],
        "study_summary": clean or fallback_text[:2000],
        "important_questions": [],
        "revision_anchors": [],
    }


def analyze_youtube_transcript(
    transcript: str,
    video_title: str = "YouTube Lecture",
    video_id: str = "",
    provider: str = "auto",
    target_language: str = "English",
) -> Dict[str, Any]:
    """
    Processes available YouTube video transcript and translates/structures it into study material.
    Explicitly clarifies that AI analyzed the transcript/metadata, not direct video footage.
    """
    lang_note = _language_instruction(target_language)
    fallback_disclaimer = "Analysis generated strictly from the video transcript and metadata. AI did not stream or view raw video frames."
    prompt = f"""You are Anvix Lecture Distiller. You have received the verified spoken transcript from the YouTube video '{video_title}' (ID: {video_id}).
{lang_note}

TRANSCRIPT EXCERPT:
\"\"\"
{transcript[:11000]}
\"\"\"

Analyze this transcript thoroughly and return valid JSON with:
{{
  "title": "{video_title}",
  "detected_language": "Source language detected",
  "translated_to": "{target_language}",
  "disclaimer": "{fallback_disclaimer}",
  "overview": "3-4 sentence comprehensive summary covering everything discussed",
  "key_concepts": ["Concept 1", "Concept 2", "Concept 3", "Concept 4"],
  "timestamp_notes": [
    {{"point": "Key insight or topic discussed in the lecture", "detail": "Detailed explanation and examples from transcript"}}
  ],
  "study_summary": "Comprehensive structured markdown summary covering all key definitions, steps, facts, and examples",
  "important_questions": [
    {{"question": "Exam-relevant question based on the lecture", "answer": "Complete answer based on transcript"}}
  ],
  "revision_anchors": ["Anchor point 1", "Anchor point 2", "Anchor point 3"]
}}
Return ONLY valid JSON without code blocks."""

    from app.services.ai.errors import AIProviderError
    yt_task = "translation" if (target_language or "English").strip().lower() not in ("original", "auto", "same") else "detailed_study_notes"
    try:
        raw = chat_completion(
            messages=[{"role": "user", "content": prompt}],
            system_prompt="Return only valid JSON.",
            provider=provider,
            temperature=0.4,
            max_tokens=2800,
            raise_on_offline=True,
            task_type=yt_task,
        )
    except AIProviderError:
        if is_available():
            raise
        return _parse_url_analysis_json("", video_title, fallback_disclaimer, transcript, target_language)
    except Exception:
        return _parse_url_analysis_json("", video_title, fallback_disclaimer, transcript, target_language)
    return _parse_url_analysis_json(raw, video_title, fallback_disclaimer, transcript, target_language)


def analyze_web_url_content(
    text: str,
    page_title: str = "Web Resource",
    source_url: str = "",
    provider: str = "auto",
    target_language: str = "English",
) -> Dict[str, Any]:
    """
    Extracts, translates, and summarizes all key information from any fetched web page or PDF URL.
    """
    lang_note = _language_instruction(target_language)
    fallback_disclaimer = f"Analysis extracted and translated strictly from the fetched URL content ({source_url})."
    prompt = f"""You are Anvix Universal Web & Knowledge Translator. You have received extracted text from the webpage '{page_title}' ({source_url}).
{lang_note}

PAGE CONTENT EXCERPT:
\"\"\"
{text[:12000]}
\"\"\"

Extract ALL key information, translate if needed, and return ONLY valid JSON with:
{{
  "title": "Translated title for {page_title}",
  "detected_language": "Original language of the webpage (e.g. English, Hindi, Spanish, Japanese)",
  "translated_to": "{target_language}",
  "disclaimer": "{fallback_disclaimer}",
  "overview": "Clear 3-4 sentence overview explaining what this page covers and its main takeaways",
  "key_concepts": ["Key topic/term 1", "Key topic/term 2", "Key topic/term 3", "Key topic/term 4"],
  "timestamp_notes": [
    {{"point": "Section or major topic on the page", "detail": "Thorough explanation, facts, formulas, or steps from the page"}}
  ],
  "study_summary": "Complete structured markdown guide containing all important facts, explanations, definitions, and takeaways from this URL",
  "important_questions": [
    {{"question": "Important question testing understanding of this page", "answer": "Clear answer from the page content"}}
  ],
  "revision_anchors": ["Key takeaway 1", "Key takeaway 2", "Key takeaway 3"]
}}"""

    from app.services.ai.errors import AIProviderError
    try:
        raw = chat_completion(
            messages=[{"role": "user", "content": prompt}],
            system_prompt="Return only valid JSON.",
            provider=provider,
            temperature=0.35,
            max_tokens=3000,
            raise_on_offline=True,
            task_type="translation",
        )
    except AIProviderError:
        if is_available():
            raise
        return _parse_url_analysis_json("", page_title, fallback_disclaimer, text, target_language)
    except Exception:
        return _parse_url_analysis_json("", page_title, fallback_disclaimer, text, target_language)
    return _parse_url_analysis_json(raw, page_title, fallback_disclaimer, text, target_language)


def analyze_youtube_url_via_gemini(
    youtube_url: str,
    video_title: str = "YouTube Lecture",
    video_id: str = "",
    model: Optional[str] = None,
    target_language: str = "English",
) -> Dict[str, Any]:
    """
    Uses Google Gemini's official YouTube file_uri support via the centralized Gemini adapter,
    recording token usage & cache/telemetry without fabricating missing transcripts.
    """
    from app.services.ai import usage as ai_usage
    from app.services.ai.errors import AIErrorCode, AIProviderError
    from app.services.ai.providers import gemini as gemini_provider

    gemini_k = get_gemini_key()
    if not gemini_k:
        raise AIProviderError("Gemini API key not configured.", provider="gemini", code=AIErrorCode.API_KEY_MISSING)
    mdl = (model or get_gemini_model() or GEMINI_DEFAULT_MODEL).strip()
    lang_note = _language_instruction(target_language)

    prompt = f"""You are Anvix Lecture Distiller. Analyze this public YouTube lecture video ('{video_title}', ID: {video_id}).
{lang_note}
Return ONLY valid JSON with:
{{
  "title": "{video_title}",
  "detected_language": "Spoken language of the video",
  "translated_to": "{target_language}",
  "disclaimer": "Analysis generated via Google Gemini directly from the public YouTube video URL.",
  "overview": "3-4 sentence comprehensive summary of the lecture",
  "key_concepts": ["Concept 1", "Concept 2", "Concept 3"],
  "timestamp_notes": [
    {{"point": "Key insight or topic discussed in the lecture", "detail": "Clear explanation based on the video"}}
  ],
  "study_summary": "Clean structured markdown summary of all information in the video",
  "important_questions": [
    {{"question": "Exam-relevant question based on the lecture", "answer": "Answer grounded in the lecture"}}
  ],
  "revision_anchors": ["Anchor point 1", "Anchor point 2", "Anchor point 3"]
}}"""

    t0 = time.monotonic()
    res = gemini_provider.call_chat(
        api_key=gemini_k,
        messages=[
            {
                "role": "user",
                "content": [
                    {"type": "file_data", "file_data": {"mime_type": "video/mp4", "file_uri": youtube_url}},
                    {"type": "text", "text": prompt},
                ],
            }
        ],
        model=mdl,
        tier="capable",
        temperature=0.4,
        max_tokens=2800,
        response_mime_type="application/json",
    )
    latency_ms = round((time.monotonic() - t0) * 1000)
    ai_usage.record_usage_event(
        user_id=_active_user_id.get(),
        provider="gemini",
        model=res.get("model") or mdl,
        task_type="youtube_url",
        input_tokens=int(res.get("input_tokens") or 0),
        output_tokens=int(res.get("output_tokens") or 0),
        status="success",
        cache_hit=False,
        fallback_used=False,
        latency_ms=latency_ms,
    )
    _last_ai_meta.set({
        "provider": "gemini",
        "model": res.get("model") or mdl,
        "task_type": "youtube_url",
        "input_tokens": int(res.get("input_tokens") or 0),
        "output_tokens": int(res.get("output_tokens") or 0),
        "cache_hit": False,
        "fallback_used": False,
        "fallback_from": None,
        "latency_ms": latency_ms,
    })
    clean = re.sub(r"^```(?:json)?\n?|\n?```$", "", res["content"]).strip()
    parsed = json.loads(clean)
    if not isinstance(parsed, dict):
        raise RuntimeError("Gemini returned unexpected JSON structure.")
    return parsed
