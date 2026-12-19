"""
Centralized AI Configuration, Supplied Account Quota Reference & Task-Based Routing Policy for Anvix.
All provider defaults, verified model IDs, timeouts, retry caps, and task mappings
live here and can be overridden via environment variables without code changes.
"""
import json
import os
from typing import Dict, Any, List, Tuple
from app.config import settings

# Verified active Groq text models (queried live against api.groq.com/openai/v1/models)
GROQ_VERIFIED_MODELS: List[str] = [
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
    "qwen/qwen3.8-27b",
]

# Verified active free-tier Gemini API model identifiers (queried live against generativelanguage.googleapis.com/v1beta/models)
# Note: 0/0 dashboard quota models (gemini-3.1-pro*, gemini-3-flash*, gemini-2.0-flash*, gemini-4-neon*, gemini-4-carbon*)
# are intentionally excluded so Anvix never routes to unavailable or unexpected paid endpoints.
GEMINI_VERIFIED_MODELS: List[str] = [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemma-4-26b-a4b-it",
]

# Models explicitly blocked from automatic free-tier routing (displayed 0/0 quota in account dashboard)
GEMINI_EXCLUDED_ZERO_QUOTA_MODELS: List[str] = [
    "gemini-3.1-pro",
    "gemini-3.1-pro-preview",
    "gemini-3-flash",
    "gemini-2.0-flash",
    "gemini-4-neon",
    "gemini-4-carbon",
]

# Supplied Google AI Studio & observed Groq account quota references (initial per-account reference only;
# never treat as permanent universal provider limits — verify dynamically via provider console / headers).
SUPPLIED_ACCOUNT_QUOTA_PROFILES: Dict[str, Dict[str, Any]] = {
    "gemini-3.5-flash-lite": {
        "provider": "gemini",
        "rpm": 15,
        "tpm": 250000,
        "rpd": 500,
        "role": "preferred",
        "source": "supplied_ai_studio_dashboard",
    },
    "gemini-3.1-flash-lite": {
        "provider": "gemini",
        "rpm": 15,
        "tpm": 250000,
        "rpd": 500,
        "role": "secondary",
        "source": "supplied_ai_studio_dashboard",
    },
    "gemma-4-26b-a4b-it": {
        "provider": "gemini",
        "rpm": 30,
        "tpm": 16000,
        "rpd": 14400,
        "role": "high_rpd_small_prompt",
        "source": "supplied_ai_studio_dashboard",
    },
    "gemma-4-31b-it": {
        "provider": "gemini",
        "rpm": 30,
        "tpm": 16000,
        "rpd": 14400,
        "role": "additional_gemma",
        "source": "supplied_ai_studio_dashboard",
    },
    "openai/gpt-oss-20b": {
        "provider": "groq",
        "tpm": 8000,
        "rpd_window": 100,
        "role": "fast_fallback",
        "source": "observed_groq_rate_headers",
    },
    "openai/gpt-oss-120b": {
        "provider": "groq",
        "tpm": 8000,
        "rpd_window": 100,
        "role": "capable_fallback",
        "source": "observed_groq_rate_headers",
    },
    "qwen/qwen3.8-27b": {
        "provider": "groq",
        "tpm": 8000,
        "rpd_window": 100,
        "role": "secondary_groq",
        "source": "observed_groq_rate_headers",
    },
}

# Configurable task-based routing defaults:
#   Gemini (250K TPM, 500 RPD) -> study notes, summaries, translations, important questions, complex docs, URL/OCR
#   Groq   (8K TPM fast LPU)   -> fast Q&A, flashcards, quick revision, answer evaluation
DEFAULT_TASK_ROUTING: Dict[str, Dict[str, Any]] = {
    "complex_document_analysis": {"primary": "gemini", "fallback": "groq", "tier": "capable", "cacheable": True},
    "detailed_study_notes":      {"primary": "gemini", "fallback": "groq", "tier": "capable", "cacheable": True},
    "long_summary":              {"primary": "gemini", "fallback": "groq", "tier": "capable", "cacheable": True},
    "short_summary":             {"primary": "gemini", "fallback": "groq", "tier": "fast",    "cacheable": True},
    "translation":               {"primary": "gemini", "fallback": "groq", "tier": "capable", "cacheable": True},
    "concept_explanation":       {"primary": "gemini", "fallback": "groq", "tier": "capable", "cacheable": True},
    "important_questions":       {"primary": "gemini", "fallback": "groq", "tier": "capable", "cacheable": True},
    "youtube_url":               {"primary": "gemini", "fallback": "groq", "tier": "capable", "cacheable": True},
    "ocr_vision":                {"primary": "gemini", "fallback": "groq", "tier": "capable", "cacheable": False},
    "fast_qa":                   {"primary": "groq",   "fallback": "gemini", "tier": "fast",    "cacheable": False},
    "flashcards":                {"primary": "groq",   "fallback": "gemini", "tier": "fast",    "cacheable": True},
    "quick_revision":            {"primary": "groq",   "fallback": "gemini", "tier": "fast",    "cacheable": True},
    "evaluation":                {"primary": "groq",   "fallback": "gemini", "tier": "fast",    "cacheable": False},
    "whiteboard":                {"primary": "gemini", "fallback": "groq", "tier": "capable", "cacheable": True},
    "general_chat":              {"primary": "",       "fallback": "",       "tier": "fast",    "cacheable": False},
}


def get_primary_provider() -> str:
    val = (os.getenv("AI_PRIMARY_PROVIDER") or getattr(settings, "ai_primary_provider", "") or "gemini").strip().lower()
    return val if val in ("gemini", "groq", "openai", "grok", "custom") else "gemini"


def get_fallback_provider() -> str:
    val = (os.getenv("AI_FALLBACK_PROVIDER") or getattr(settings, "ai_fallback_provider", "") or "groq").strip().lower()
    return val if val in ("gemini", "groq", "openai", "grok", "custom") else "groq"


def get_default_gemini_model(tier: str = "capable") -> str:
    env_model = (os.getenv("GEMINI_MODEL") or getattr(settings, "gemini_model", "") or "").strip()
    if env_model and env_model not in GEMINI_EXCLUDED_ZERO_QUOTA_MODELS:
        return env_model
    return "gemini-3.5-flash-lite"


def get_secondary_gemini_model() -> str:
    env_sec = (os.getenv("GEMINI_SECONDARY_MODEL") or "").strip()
    if env_sec and env_sec not in GEMINI_EXCLUDED_ZERO_QUOTA_MODELS:
        return env_sec
    return "gemini-3.1-flash-lite"


def get_default_groq_model(tier: str = "capable") -> str:
    if tier == "fast":
        fast_m = (os.getenv("GROQ_FAST_MODEL") or "").strip()
        if fast_m:
            return fast_m
        return "openai/gpt-oss-20b"
    env_m = (os.getenv("GROQ_MODEL") or getattr(settings, "groq_model", "") or "").strip()
    if env_m and env_m not in ("llama-3.3-70b-versatile", "llama-3.1-8b-instant", "llama3-8b-8192"):
        return env_m
    return "openai/gpt-oss-120b"


def get_max_retries() -> int:
    try:
        return max(0, min(3, int(os.getenv("AI_MAX_RETRIES", "2"))))
    except Exception:
        return 2


def get_request_timeout() -> float:
    try:
        return max(5.0, min(60.0, float(os.getenv("AI_TIMEOUT_SECONDS", "35"))))
    except Exception:
        return 35.0


def get_task_routing_table() -> Dict[str, Dict[str, Any]]:
    table = {k: dict(v) for k, v in DEFAULT_TASK_ROUTING.items()}
    override_raw = (os.getenv("AI_TASK_ROUTING_JSON") or "").strip()
    if override_raw:
        try:
            parsed = json.loads(override_raw)
            if isinstance(parsed, dict):
                for task_key, rule in parsed.items():
                    if isinstance(rule, dict):
                        base = dict(table.get(task_key, {"primary": get_primary_provider(), "fallback": get_fallback_provider(), "tier": "capable", "cacheable": False}))
                        base.update(rule)
                        table[task_key] = base
        except Exception:
            pass
    return table


def resolve_task_policy(task_type: str) -> Tuple[str, str, str, bool]:
    """Returns (primary_provider, fallback_provider, model_tier, cacheable) for a task."""
    table = get_task_routing_table()
    rule = table.get(task_type) or table["general_chat"]
    primary = (rule.get("primary") or get_primary_provider()).strip().lower()
    fallback = (rule.get("fallback") or get_fallback_provider()).strip().lower()
    if fallback == primary:
        fallback = "groq" if primary == "gemini" else "gemini"
    tier = rule.get("tier") or "capable"
    cacheable = bool(rule.get("cacheable", False))
    return primary, fallback, tier, cacheable
