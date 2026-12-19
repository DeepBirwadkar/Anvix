"""
Authentication and Authorization Middleware for Anvix API.
Validates Bearer JWT tokens from Authorization headers.
Extracts user identity and enforces strict JWT authentication on protected endpoints.
Supports both local HS256 signed tokens and live Supabase Auth tokens.
"""
import os
import json
import base64
import hmac
import hashlib
import time
import uuid
from datetime import datetime, timezone
from typing import Optional, Dict, Any, List
import anyio
import httpx
from fastapi import Request, HTTPException, Security, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from starlette.middleware.base import BaseHTTPMiddleware
from app.config import settings
from app.database import supabase

security = HTTPBearer(auto_error=False)

_DEFAULT_SUPABASE_URL = "https://kaawipmrapywbgcohfdy.supabase.co"
_ASYMMETRIC_ALGS = ("ES256", "RS256", "EdDSA")

# Short-lived in-memory verification cache for remote Supabase token checks (token_sha256 -> (expires_ts, payload))
_SUPABASE_TOKEN_CACHE: Dict[str, tuple[float, Dict[str, Any]]] = {}
# Public JWKS cache by base URL (base_url -> (expires_ts, keys))
_JWKS_CACHE: Dict[str, tuple[float, List[Dict[str, Any]]]] = {}


def _get_supabase_base_url() -> str:
    """Returns the configured Supabase project base URL without trailing slash."""
    for candidate in (
        getattr(settings, "supabase_url", ""),
        os.getenv("SUPABASE_URL", ""),
        os.getenv("NEXT_PUBLIC_SUPABASE_URL", ""),
    ):
        cleaned = (candidate or "").strip().rstrip("/")
        if cleaned and not cleaned.startswith("https://your-project"):
            return cleaned
    return _DEFAULT_SUPABASE_URL


def _get_supabase_api_key() -> str:
    """Returns an available Supabase API key from settings or environment variables."""
    for candidate in (
        getattr(settings, "supabase_service_role_key", ""),
        getattr(settings, "supabase_service_key", ""),
        getattr(settings, "supabase_anon_key", ""),
        os.getenv("SUPABASE_SERVICE_ROLE_KEY", ""),
        os.getenv("SUPABASE_SERVICE_KEY", ""),
        os.getenv("SUPABASE_ANON_KEY", ""),
        os.getenv("NEXT_PUBLIC_SUPABASE_ANON_KEY", ""),
    ):
        cleaned = (candidate or "").strip()
        if cleaned and not cleaned.startswith("your-"):
            return cleaned
    return ""


def get_jwt_secret() -> str:
    """Returns a non-empty signing/verification secret for Anvix HS256 JWTs."""
    secret = (getattr(settings, "jwt_secret", "") or "").strip()
    return secret if secret else "anvix-dev-secret-change-in-production"


def normalize_user_id(uid: Optional[str]) -> str:
    """Normalizes a user ID to a canonical UUID string (deterministic uuid5 for legacy non-UUID strings)."""
    if not uid or not isinstance(uid, str):
        return ""
    cleaned = uid.strip()
    if not cleaned or cleaned.lower() in ("guest", "anonymous", "undefined", "null"):
        return ""
    try:
        return str(uuid.UUID(cleaned))
    except Exception:
        return str(uuid.uuid5(uuid.NAMESPACE_DNS, cleaned))


def is_same_user(owner_id: Optional[str], caller_id: Optional[str]) -> bool:
    """Returns True only when both IDs are non-empty and represent the same user (raw or UUIDv5)."""
    if not owner_id or not caller_id:
        return False
    norm_owner = normalize_user_id(owner_id)
    norm_caller = normalize_user_id(caller_id)
    if not norm_owner or not norm_caller:
        return False
    return owner_id == caller_id or norm_owner == norm_caller


def _b64url_decode(segment: str) -> bytes:
    padded = segment + "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(padded.encode("utf-8"))


def _verify_hmac_sig(header_b64: str, payload_b64: str, sig_b64: str, secret: str) -> bool:
    if not secret:
        return False
    expected_sig = base64.urlsafe_b64encode(
        hmac.new(secret.encode("utf-8"), f"{header_b64}.{payload_b64}".encode("utf-8"), hashlib.sha256).digest()
    ).decode("utf-8").rstrip("=")
    return hmac.compare_digest(sig_b64.rstrip("="), expected_sig)


def _verify_jwt_signature(header_b64: str, payload_b64: str, sig_b64: str) -> bool:
    """Cryptographically verifies HS256 signature against Anvix JWT secret or Supabase JWT secret."""
    try:
        header = json.loads(_b64url_decode(header_b64).decode("utf-8"))
        if not isinstance(header, dict) or header.get("alg") != "HS256":
            return False
    except Exception:
        return False

    if _verify_hmac_sig(header_b64, payload_b64, sig_b64, get_jwt_secret()):
        return True

    sb_jwt_secret = (getattr(settings, "supabase_jwt_secret", "") or "").strip()
    if sb_jwt_secret and _verify_hmac_sig(header_b64, payload_b64, sig_b64, sb_jwt_secret):
        return True

    return False


def _is_expired(payload: Dict[str, Any]) -> bool:
    """Validates JWT exp claim strictly. Returns True if expired or malformed."""
    if "exp" not in payload:
        return False
    exp_val = payload["exp"]
    now_ts = datetime.now(timezone.utc).timestamp()
    if isinstance(exp_val, (int, float)):
        return exp_val < now_ts
    if isinstance(exp_val, str):
        try:
            exp_dt = datetime.fromisoformat(exp_val.replace("Z", "+00:00"))
            if exp_dt.tzinfo is None:
                exp_dt = exp_dt.replace(tzinfo=timezone.utc)
            return exp_dt.timestamp() < now_ts
        except Exception:
            return True
    return True


def _fetch_jwks(base_url: str, force_refresh: bool = False) -> List[Dict[str, Any]]:
    """Fetches and caches public JWKS keys from Supabase Auth."""
    now_mono = time.monotonic()
    if not force_refresh:
        cached = _JWKS_CACHE.get(base_url)
        if cached and cached[0] > now_mono:
            return cached[1]
    try:
        resp = httpx.get(f"{base_url}/auth/v1/.well-known/jwks.json", timeout=5.0)
        if resp.status_code != 200:
            return []
        keys = resp.json().get("keys", [])
        if isinstance(keys, list) and keys:
            _JWKS_CACHE[base_url] = (now_mono + 3600.0, keys)
            return keys
    except Exception:
        pass
    return []


def _verify_via_jwks(token: str, header_b64: str, payload: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Cryptographically verifies ES256/RS256 Supabase JWTs using the project's public JWKS."""
    try:
        header = json.loads(_b64url_decode(header_b64).decode("utf-8"))
        if not isinstance(header, dict):
            return None
        alg = header.get("alg")
        kid = header.get("kid")
        if alg not in _ASYMMETRIC_ALGS or not kid:
            return None

        sb_url = _get_supabase_base_url()
        expected_iss = f"{sb_url}/auth/v1"
        if (payload.get("iss") or "").rstrip("/") != expected_iss:
            return None

        import jwt
        from jwt import PyJWK

        keys = _fetch_jwks(sb_url, force_refresh=False)
        jwk_dict = next((k for k in keys if isinstance(k, dict) and k.get("kid") == kid), None)
        if not jwk_dict:
            keys = _fetch_jwks(sb_url, force_refresh=True)
            jwk_dict = next((k for k in keys if isinstance(k, dict) and k.get("kid") == kid), None)
        if not jwk_dict:
            return None

        jwk = PyJWK.from_dict(jwk_dict)
        verified = jwt.decode(
            token,
            jwk.key,
            algorithms=[alg],
            issuer=expected_iss,
            options={"verify_aud": False},
        )
        return verified if isinstance(verified, dict) and verified.get("sub") else None
    except Exception:
        return None


def _verify_via_supabase(token: str) -> Optional[Dict[str, Any]]:
    """Verifies an external Supabase JWT via SDK or direct /auth/v1/user lookup with short-TTL caching."""
    cache_key = hashlib.sha256(token.encode("utf-8")).hexdigest()
    now_mono = time.monotonic()
    cached = _SUPABASE_TOKEN_CACHE.get(cache_key)
    if cached and cached[0] > now_mono:
        return cached[1]

    if supabase:
        try:
            res = supabase.auth.get_user(token)
            if res and res.user:
                payload = {
                    "sub": res.user.id,
                    "email": res.user.email or "",
                    "user_metadata": getattr(res.user, "user_metadata", {}) or {},
                }
                _SUPABASE_TOKEN_CACHE[cache_key] = (now_mono + 60.0, payload)
                return payload
        except Exception:
            pass

    sb_url = _get_supabase_base_url()
    sb_key = _get_supabase_api_key()
    if not sb_url or not sb_key:
        return None

    try:
        resp = httpx.get(
            f"{sb_url}/auth/v1/user",
            headers={"Authorization": f"Bearer {token}", "apikey": sb_key},
            timeout=5.0,
        )
        if resp.status_code != 200:
            return None
        user_data = resp.json()
        if not isinstance(user_data, dict) or not user_data.get("id"):
            return None
        payload = {
            "sub": user_data["id"],
            "email": user_data.get("email") or "",
            "user_metadata": user_data.get("user_metadata") or {},
        }
        _SUPABASE_TOKEN_CACHE[cache_key] = (now_mono + 60.0, payload)
        return payload
    except Exception:
        return None


def decode_token(token: str) -> Optional[Dict[str, Any]]:
    """Decodes and cryptographically verifies JWT token signature and expiry."""
    if not token or not isinstance(token, str):
        return None
    try:
        cleaned_token = token.strip()
        parts = cleaned_token.split(".")
        if len(parts) != 3:
            return None
        header_b64, payload_b64, sig_b64 = parts

        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        if not isinstance(payload, dict) or not payload.get("sub"):
            return None

        if _is_expired(payload):
            return None

        if _verify_jwt_signature(header_b64, payload_b64, sig_b64):
            return payload

        # Asymmetric Supabase JWTs (ES256/RS256) verified cryptographically via public JWKS
        jwks_payload = _verify_via_jwks(cleaned_token, header_b64, payload)
        if jwks_payload:
            return {**payload, **jwks_payload}

        # Fallback: remote Supabase verification for tokens signed without local JWKS match
        sb_payload = _verify_via_supabase(cleaned_token)
        if sb_payload:
            return {**payload, **sb_payload}
        return None
    except Exception:
        return None


def _extract_bearer_token(request: Request, credentials: Optional[HTTPAuthorizationCredentials] = None) -> Optional[str]:
    if credentials and credentials.credentials:
        return credentials.credentials.strip()
    auth_h = request.headers.get("Authorization", "")
    if auth_h.startswith("Bearer "):
        return auth_h[7:].strip()
    return None


async def get_current_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Security(security)
) -> Dict[str, Any]:
    """
    FastAPI dependency that enforces a valid Bearer JWT and returns the authenticated user.
    Never falls back to spoofable X-User-Id headers or query parameters.
    """
    token = _extract_bearer_token(request, credentials)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please sign in.",
        )

    payload = await anyio.to_thread.run_sync(decode_token, token)
    if not payload or not payload.get("sub"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
        )

    return {
        "id": str(payload["sub"]),
        "email": payload.get("email", ""),
        "user_metadata": payload.get("user_metadata", {}),
        "authenticated": True,
    }


async def get_optional_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Security(security)
) -> Optional[Dict[str, Any]]:
    """Optional auth dependency for routes that behave differently when signed in."""
    token = _extract_bearer_token(request, credentials)
    if not token:
        return None
    payload = await anyio.to_thread.run_sync(decode_token, token)
    if not payload or not payload.get("sub"):
        return None
    return {
        "id": str(payload["sub"]),
        "email": payload.get("email", ""),
        "user_metadata": payload.get("user_metadata", {}),
        "authenticated": True,
    }


class AuthMiddleware(BaseHTTPMiddleware):
    """Extracts authenticated user context & binds per-request BYOK API scope."""

    async def dispatch(self, request: Request, call_next):
        from app.services.ai_gateway import set_active_user_id, reset_active_user_id

        ctx_token = None
        token = _extract_bearer_token(request)
        if token:
            payload = await anyio.to_thread.run_sync(decode_token, token)
            if payload and payload.get("sub"):
                uid = str(payload.get("sub"))
                request.state.user_id = uid
                request.state.user_email = payload.get("email")
                ctx_token = set_active_user_id(normalize_user_id(uid) or uid)

        try:
            response = await call_next(request)
            return response
        finally:
            if ctx_token is not None:
                reset_active_user_id(ctx_token)
