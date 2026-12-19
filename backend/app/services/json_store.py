"""
Thread-safe, atomic JSON persistence helper for Anvix local fallback caches.
Respects ANVIX_CACHE_DIR so automated tests remain isolated from production user data.
"""
import json
import logging
import os
import tempfile
import threading
from typing import Any, Dict

logger = logging.getLogger("anvix.json_store")

_DEFAULT_CACHE_DIR = os.path.abspath(
    os.path.join(os.path.dirname(os.path.dirname(__file__)), ".anvix_cache")
)
_LOCKS_GUARD = threading.Lock()
_FILE_LOCKS: Dict[str, threading.RLock] = {}


def get_cache_dir() -> str:
    """Returns active cache directory; uses /tmp on serverless read-only filesystems (e.g. Vercel)."""
    override = os.getenv("ANVIX_CACHE_DIR", "").strip()
    if override:
        return override
    if os.getenv("VERCEL") or os.getenv("AWS_LAMBDA_FUNCTION_NAME"):
        return os.path.join(tempfile.gettempdir(), "anvix_cache")
    parent = os.path.dirname(_DEFAULT_CACHE_DIR)
    if os.path.exists(_DEFAULT_CACHE_DIR):
        if not os.access(_DEFAULT_CACHE_DIR, os.W_OK):
            return os.path.join(tempfile.gettempdir(), "anvix_cache")
    elif os.path.exists(parent) and not os.access(parent, os.W_OK):
        return os.path.join(tempfile.gettempdir(), "anvix_cache")
    return _DEFAULT_CACHE_DIR


def get_cache_path(filename: str) -> str:
    """Resolves a cache file path inside the active cache directory."""
    return os.path.join(get_cache_dir(), filename)


def _lock_for(path: str) -> threading.RLock:
    abs_path = os.path.abspath(path)
    with _LOCKS_GUARD:
        if abs_path not in _FILE_LOCKS:
            _FILE_LOCKS[abs_path] = threading.RLock()
        return _FILE_LOCKS[abs_path]


def load_json(path: str, default: Any) -> Any:
    """Loads JSON from disk under a per-file lock, returning default if absent or corrupt."""
    lock = _lock_for(path)
    with lock:
        if not os.path.exists(path):
            return default() if callable(default) else default
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as exc:
            logger.warning(f"Could not load JSON store {path}: {exc}")
            return default() if callable(default) else default


def save_json_atomic(path: str, data: Any) -> None:
    """Atomically writes JSON to disk via temp file + os.replace under a per-file lock."""
    lock = _lock_for(path)
    with lock:
        directory = os.path.dirname(os.path.abspath(path))
        os.makedirs(directory, exist_ok=True)
        fd, tmp_path = tempfile.mkstemp(prefix=".tmp_", suffix=".json", dir=directory)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2, default=str)
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp_path, path)
        except Exception as exc:
            logger.error(f"Could not save JSON store {path}: {exc}")
            try:
                if os.path.exists(tmp_path):
                    os.remove(tmp_path)
            except OSError:
                pass
