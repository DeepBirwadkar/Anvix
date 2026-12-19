"""
Centralized AI Configuration & Task-Based Routing Policy for Anvix.
All provider defaults, verified model lists, timeouts, retry caps, and task mappings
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

# Official Google Gemini API models
GEMINI_VERIFIED_MODELS: List[str] = [
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-2.5-pro",
]

# Task-based routing defaults:
#   Gemini primary -> complex docs, detailed study notes, long summaries, translation, deep concepts
#   Groq primary   -> fast Q&A, short summaries, quick revision, important questions, flashcards, evaluation
DEFAULT_TASK_ROUTING: Dict[str, Dict[str, Any]] = {
    "complex_document_analysis": {"primary": "gemini", "fallback": "groq", "tier": "capable", "cacheable": True},
    "detailed_study_notes":      {"primary": "gemini", "fallback": "groq", "tier": "capable", "cacheable": True},
    "long_summary":              {"primary": "gemini", "fallback": "groq", "tier": "capable", "cacheable": True},
    "translation":               {"primary": "gemini", "fallback": "groq", "tier": "capable", "cacheable": True},
    "concept_explanation":       {"primary": "gemini", "fallback": "groq", "tier": "capable", "cacheable": True},
    "youtube_url":               {"primary": "gemini", "fallback": "groq", "tier": "capable", "cacheable": True},
    "ocr_vision":                {"primary": "gemini", "fallback": "groq", "tier": "capable", "cacheable": False},
    "fast_qa":                   {"primary": "groq",   "fallback": "gemini", "tier": "fast",    "cacheable": False},
    "short_summary":             {"primary": "groq",   "fallback": "gemini", "tier": "fast",    "cacheable": True},
    "quick_revision":            {"primary": "groq",   "fallback": "gemini", "tier": "fast",    "cacheable": True},
    "important_questions":       {"primary": "groq",   "fallback": "gemini", "tier": "capable", "cacheable": True},
    "flashcards":                {"primary": "groq",   "fallback": "gemini", "tier": "fast",    "cacheable": True},
    "evaluation":                {"primary": "groq",   "fallback": "gemini", "tier": "fast",    "cacheable": False},
    "whiteboard":                {"primary": "groq",   "fallback": "gemini", "tier": "capable", "cacheable": True},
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
    if env_model:
        return env_model
    return "gemini-2.5-flash" if tier == "capable" else "gemini-2.5-flash-lite"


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
