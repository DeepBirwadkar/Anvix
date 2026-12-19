"""
Content-Addressed AI Response Cache & Deduplication Layer for Anvix.
Avoids duplicate token spend on identical prompts/unchanged documents.
"""
import hashlib
import json
import time
import threading
from typing import Any, Dict, Optional

from app.services.json_store import get_cache_path, load_json, save_json_atomic

_CACHE_LOCK = threading.Lock()
_MEMORY_CACHE: Dict[str, Dict[str, Any]] = {}
_DEFAULT_TTL_SECONDS = 3600
_MAX_DISK_ENTRIES = 250


def _cache_file() -> str:
    return get_cache_path("ai_response_cache.json")


def build_cache_key(
    *,
    task_type: str,
    provider_scope: str,
    model: str,
    system_prompt: str,
    messages: list,
    temperature: float,
    max_tokens: int,
) -> str:
    raw = json.dumps(
        {
            "task": task_type,
            "scope": provider_scope,
            "model": model,
            "sys": system_prompt,
            "msgs": messages,
            "temp": round(float(temperature), 2),
            "max_tokens": int(max_tokens),
        },
        sort_keys=True,
        ensure_ascii=False,
    )
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def get_cached_response(cache_key: str) -> Optional[Dict[str, Any]]:
    now = time.time()
    with _CACHE_LOCK:
        entry = _MEMORY_CACHE.get(cache_key)
        if not entry:
            disk = load_json(_cache_file(), dict)
            if isinstance(disk, dict) and cache_key in disk:
                entry = disk[cache_key]
                _MEMORY_CACHE[cache_key] = entry
        if not isinstance(entry, dict):
            return None
        if float(entry.get("expires_at", 0)) <= now:
            _MEMORY_CACHE.pop(cache_key, None)
            return None
        return dict(entry)


def set_cached_response(
    cache_key: str,
    payload: Dict[str, Any],
    ttl_seconds: int = _DEFAULT_TTL_SECONDS,
) -> None:
    if not payload or not payload.get("content"):
        return
    now = time.time()
    entry = {
        "content": payload["content"],
        "provider": payload.get("provider", ""),
        "model": payload.get("model", ""),
        "input_tokens": int(payload.get("input_tokens") or 0),
        "output_tokens": int(payload.get("output_tokens") or 0),
        "expires_at": now + max(30, ttl_seconds),
        "cached_at": now,
    }
    with _CACHE_LOCK:
        _MEMORY_CACHE[cache_key] = entry
        disk = load_json(_cache_file(), dict)
        if not isinstance(disk, dict):
            disk = {}
        disk = {k: v for k, v in disk.items() if isinstance(v, dict) and float(v.get("expires_at", 0)) > now}
        disk[cache_key] = entry
        if len(disk) > _MAX_DISK_ENTRIES:
            ordered = sorted(disk.items(), key=lambda kv: float(kv[1].get("cached_at", 0)))
            disk = dict(ordered[-_MAX_DISK_ENTRIES:])
        save_json_atomic(_cache_file(), disk)


def clear_cache() -> None:
    with _CACHE_LOCK:
        _MEMORY_CACHE.clear()
        save_json_atomic(_cache_file(), {})
