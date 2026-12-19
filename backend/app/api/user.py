import os
import tempfile
import uuid
import hashlib
import hmac
import json
import base64
from datetime import datetime, timezone, timedelta
from typing import Optional, Dict, Any
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from passlib.hash import pbkdf2_sha256

from app.engines import learning_twin
from app.database import supabase
from app.middleware.auth import (
    get_current_user,
    get_optional_user,
    get_jwt_secret,
    normalize_user_id,
)
from app.services.json_store import load_json, save_json_atomic

router = APIRouter(prefix="/user", tags=["User and Auth"])

_DEFAULT_DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data"))


def _users_file_path() -> str:
    override = os.getenv("ANVIX_DATA_DIR", "").strip()
    if override:
        data_dir = override
    elif os.getenv("VERCEL") or os.getenv("AWS_LAMBDA_FUNCTION_NAME"):
        data_dir = os.path.join(tempfile.gettempdir(), "anvix_data")
    elif os.path.exists(_DEFAULT_DATA_DIR) and not os.access(_DEFAULT_DATA_DIR, os.W_OK):
        data_dir = os.path.join(tempfile.gettempdir(), "anvix_data")
    else:
        data_dir = _DEFAULT_DATA_DIR
    return os.path.join(data_dir, "users.json")


def _hash_password(plain_password: str) -> str:
    """Hash password using salted PBKDF2-HMAC-SHA256."""
    return pbkdf2_sha256.hash(plain_password)


def _verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifies password against PBKDF2 hash or legacy SHA-256 hash."""
    if not hashed_password or not plain_password:
        return False
    if hashed_password.startswith("$pbkdf2-sha256$"):
        try:
            return pbkdf2_sha256.verify(plain_password, hashed_password)
        except Exception:
            return False
    # Legacy SHA-256 fallback with timing-safe comparison
    legacy_hash = hashlib.sha256(plain_password.encode("utf-8")).hexdigest()
    return hmac.compare_digest(legacy_hash, hashed_password)


def _load_users() -> Dict[str, Dict[str, Any]]:
    path = _users_file_path()
    loaded = load_json(path, dict)
    if not isinstance(loaded, dict):
        loaded = {}
    if not loaded:
        # Default initial student account for academic evaluation
        default_pwd_hash = _hash_password("anvix2026")
        loaded = {
            "deep@anvix.ai": {
                "id": "052d8a9b-6057-5d07-82e4-15adf1dc02b7",
                "email": "deep@anvix.ai",
                "name": "Birwadkar Deep D.",
                "role": "Learner / Diploma in Computer Engineering",
                "institution": "MSBTE K-Scheme (Sem 5)",
                "password_hash": default_pwd_hash,
                "created_at": datetime.now(timezone.utc).isoformat()
            }
        }
        save_json_atomic(path, loaded)

    # Ensure all user IDs are valid UUIDs
    changed = False
    for email, u in loaded.items():
        uid = u.get("id", "")
        try:
            uuid.UUID(uid)
        except Exception:
            u["id"] = str(uuid.uuid5(uuid.NAMESPACE_DNS, email))
            changed = True
    if changed:
        save_json_atomic(path, loaded)
    return loaded


def _save_users(users: Dict[str, Dict[str, Any]]):
    save_json_atomic(_users_file_path(), users)


class LoginRequest(BaseModel):
    id: Optional[str] = None
    email: str
    password: str
    name: Optional[str] = None


class SignupRequest(BaseModel):
    id: Optional[str] = None
    name: str
    email: str
    password: str
    institution: Optional[str] = "MSBTE K-Scheme"


def create_access_token(user_id: str, email: str) -> str:
    """Issues a signed HS256 JWT compatible with auth.decode_token."""
    payload = {
        "sub": user_id,
        "email": email,
        "exp": int((datetime.now(timezone.utc) + timedelta(days=7)).timestamp()),
    }
    header = base64.urlsafe_b64encode(json.dumps({"alg": "HS256", "typ": "JWT"}).encode()).decode().rstrip("=")
    body = base64.urlsafe_b64encode(json.dumps(payload).encode()).decode().rstrip("=")
    secret = get_jwt_secret().encode("utf-8")
    signature = base64.urlsafe_b64encode(
        hmac.new(secret, f"{header}.{body}".encode("utf-8"), hashlib.sha256).digest()
    ).decode().rstrip("=")
    return f"{header}.{body}.{signature}"


def _find_user(user_id: Optional[str] = None, email: Optional[str] = None) -> Optional[Dict[str, Any]]:
    users = _load_users()
    if email:
        clean_email = email.strip().lower()
        if clean_email in users:
            return users[clean_email]
    if user_id:
        for u in users.values():
            if u.get("id") == user_id or normalize_user_id(u.get("id")) == normalize_user_id(user_id):
                return u
        # Check Supabase if connected
        if supabase:
            try:
                res = supabase.table("users").select("*").eq("id", user_id).maybe_single().execute()
                if res and res.data:
                    u_data = res.data
                    rec = {
                        "id": u_data["id"],
                        "email": u_data.get("email", ""),
                        "name": u_data.get("name", "Learner"),
                        "role": u_data.get("role", "student"),
                        "institution": u_data.get("institution", "MSBTE K-Scheme")
                    }
                    # Only cache into users.json if record already has password_hash or does not collide
                    if rec["email"] and rec["email"].lower() not in users:
                        users[rec["email"].lower()] = rec
                        _save_users(users)
                    return rec
            except Exception:
                pass
    return None


@router.get("/")
def user_root():
    return {"message": "User and Authentication API online", "status": "ok"}


@router.post("/login")
def login(
    req: LoginRequest,
    verified_caller: Optional[Dict[str, Any]] = Depends(get_optional_user)
):
    users = _load_users()
    email_clean = req.email.strip().lower()
    user = users.get(email_clean)

    # 1. Try Supabase Auth if connected
    if supabase:
        try:
            res = supabase.auth.sign_in_with_password({"email": email_clean, "password": req.password})
            if res.user:
                sb_id = res.user.id
                sb_meta = res.user.user_metadata or {}
                existing = user or {}
                sb_name = existing.get("name") or sb_meta.get("name") or req.name or email_clean.split("@")[0]
                token = res.session.access_token if res.session else create_access_token(sb_id, email_clean)

                user_record = {
                    "id": sb_id,
                    "email": email_clean,
                    "name": sb_name,
                    "role": existing.get("role") or sb_meta.get("role") or "student",
                    "institution": existing.get("institution") or sb_meta.get("institution") or "MSBTE K-Scheme",
                    "password_hash": _hash_password(req.password),
                    "created_at": existing.get("created_at") or datetime.now(timezone.utc).isoformat()
                }
                users[email_clean] = user_record
                _save_users(users)

                return {
                    "token": token,
                    "user": {
                        "id": sb_id,
                        "email": email_clean,
                        "name": sb_name,
                        "role": user_record["role"],
                        "institution": user_record["institution"],
                    }
                }
        except Exception as e:
            print(f"[auth] Supabase sign-in notice: {e}")

    # 2. Verified client-side Supabase session sync (requires a valid verified Bearer JWT)
    if not user and verified_caller and verified_caller.get("email", "").strip().lower() == email_clean:
        uid = normalize_user_id(verified_caller["id"]) or str(uuid.uuid4())
        meta = verified_caller.get("user_metadata") or {}
        user_record = {
            "id": uid,
            "email": email_clean,
            "name": req.name or meta.get("name") or email_clean.split("@")[0],
            "role": meta.get("role") or "student",
            "institution": meta.get("institution") or "MSBTE K-Scheme",
            "password_hash": _hash_password(req.password),
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        users[email_clean] = user_record
        _save_users(users)
        user = user_record

    # 3. Local resilient authentication
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    stored_hash = user.get("password_hash", "")
    if not _verify_password(req.password, stored_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    # Transparently upgrade legacy SHA-256 hash to salted PBKDF2 on successful login
    if stored_hash and not stored_hash.startswith("$pbkdf2-sha256$"):
        user["password_hash"] = _hash_password(req.password)
        users[email_clean] = user
        _save_users(users)

    # Ensure user has a valid UUID
    try:
        uuid.UUID(user["id"])
    except Exception:
        user["id"] = str(uuid.uuid5(uuid.NAMESPACE_DNS, email_clean))
        users[email_clean] = user
        _save_users(users)

    # Sync to Supabase table 'users'
    if supabase:
        try:
            supabase.table("users").upsert({
                "id": user["id"],
                "email": email_clean,
                "name": user.get("name", "Learner"),
                "role": "student"
            }).execute()
        except Exception as e:
            print(f"[login] Supabase sync notice: {e}")

    token = create_access_token(user["id"], email_clean)
    return {
        "token": token,
        "user": {
            "id": user["id"],
            "email": email_clean,
            "name": user["name"],
            "role": user.get("role", "Learner"),
            "institution": user.get("institution", "MSBTE K-Scheme")
        }
    }


@router.post("/logout")
def logout():
    return {"success": True, "message": "Logged out successfully."}


@router.post("/signup")
def signup(
    req: SignupRequest,
    verified_caller: Optional[Dict[str, Any]] = Depends(get_optional_user)
):
    users = _load_users()
    email_clean = req.email.strip().lower()

    if email_clean in users:
        raise HTTPException(
            status_code=400,
            detail="An account with this email address already exists. Please log in."
        )

    # Check Supabase duplicate email if connected
    if supabase:
        try:
            existing_sb = supabase.table("users").select("id").eq("email", email_clean).limit(1).execute()
            if existing_sb and existing_sb.data:
                raise HTTPException(
                    status_code=400,
                    detail="An account with this email address already exists. Please log in."
                )
        except HTTPException:
            raise
        except Exception:
            pass

    # Only honor client-supplied id when accompanied by a verified Supabase token for that same user
    if req.id and verified_caller and verified_caller.get("id") == req.id:
        user_id = normalize_user_id(req.id) or str(uuid.uuid4())
    else:
        user_id = str(uuid.uuid4())

    pwd_hash = _hash_password(req.password)

    user_record = {
        "id": user_id,
        "email": email_clean,
        "name": req.name.strip(),
        "role": "student",
        "institution": req.institution or "MSBTE K-Scheme",
        "password_hash": pwd_hash,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    users[email_clean] = user_record
    _save_users(users)

    # Sync to Supabase table 'users' if connected
    if supabase:
        try:
            supabase.table("users").upsert({
                "id": user_id,
                "email": email_clean,
                "name": req.name.strip(),
                "role": "student"
            }).execute()
        except Exception as e:
            print(f"[signup] Supabase sync notice: {e}")

    token = create_access_token(user_id, email_clean)
    return {
        "token": token,
        "user": {
            "id": user_id,
            "email": email_clean,
            "name": req.name.strip(),
            "role": "student",
            "institution": req.institution or "MSBTE K-Scheme"
        }
    }


@router.get("/me")
def get_current_user_profile(current_user: Dict[str, Any] = Depends(get_current_user)):
    target_id = current_user["id"]
    u = _find_user(user_id=target_id, email=current_user.get("email"))
    if u:
        return {
            "id": u["id"],
            "name": u["name"],
            "email": u.get("email") or current_user.get("email", ""),
            "role": u.get("role", "student"),
            "institution": u.get("institution", "MSBTE K-Scheme")
        }

    meta = current_user.get("user_metadata") or {}
    email = current_user.get("email", "")
    return {
        "id": target_id,
        "name": meta.get("name") or meta.get("full_name") or (email.split("@")[0] if email else "Learner"),
        "email": email,
        "role": meta.get("role", "student"),
        "institution": meta.get("institution", "MSBTE K-Scheme")
    }


@router.get("/profile")
def get_user_profile(current_user: Dict[str, Any] = Depends(get_current_user)):
    target_id = current_user["id"]
    overview = learning_twin.get_learner_overview(target_id)
    topics = overview.get("topics_breakdown", [])
    cognitive = learning_twin.compute_cognitive_profile(topics)
    progress = overview.get("learning_progress", {})

    user_info = _find_user(user_id=target_id, email=current_user.get("email"))
    meta = current_user.get("user_metadata") or {}
    email = (user_info.get("email") if user_info else None) or current_user.get("email", "")
    name = (user_info.get("name") if user_info else None) or meta.get("name") or meta.get("full_name") or (email.split("@")[0] if email else "Learner")
    role = (user_info.get("role") if user_info else None) or meta.get("role") or "Learner / Diploma in Computer Engineering"
    institution = (user_info.get("institution") if user_info else None) or meta.get("institution") or "MSBTE K-Scheme"

    return {
        "user": {
            "id": target_id,
            "name": name,
            "email": email,
            "role": role,
            "institution": institution,
            "avatar": "",
            "study_streak_days": 1 if progress.get("completed_sessions", 0) > 0 else 0,
            "total_study_hours": round(progress.get("completed_sessions", 0) * 0.4, 1),
        },
        "cognitive_profile": cognitive,
        "topics": topics,
        "team": [
            {"name": "Birwadkar Deep D.", "roll_no": "2509", "enrollment": "24111000401"},
            {"name": "Kudu Harshali J.", "roll_no": "2531", "enrollment": "24111000426"},
            {"name": "Pawar Ritik S.", "roll_no": "2547", "enrollment": "24111000443"},
            {"name": "Yadav Ambuj S.", "roll_no": "2563", "enrollment": "24111000460"},
        ]
    }


class UpdateProfileRequest(BaseModel):
    user_id: Optional[str] = None
    name: Optional[str] = None
    institution: Optional[str] = None


@router.post("/update")
def update_user_profile(
    req: UpdateProfileRequest,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    target_id = current_user["id"]
    users = _load_users()
    matched_email = None
    for em, u in users.items():
        if u.get("id") == target_id or normalize_user_id(u.get("id")) == normalize_user_id(target_id):
            matched_email = em
            break

    # Create local profile entry if OAuth-only user hasn't been cached yet
    if not matched_email:
        email = (current_user.get("email") or "").strip().lower()
        if email:
            meta = current_user.get("user_metadata") or {}
            users[email] = {
                "id": target_id,
                "email": email,
                "name": meta.get("name") or meta.get("full_name") or email.split("@")[0],
                "role": meta.get("role") or "student",
                "institution": meta.get("institution") or "MSBTE K-Scheme",
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
            matched_email = email

    if matched_email:
        if req.name and req.name.strip():
            users[matched_email]["name"] = req.name.strip()
        if req.institution and req.institution.strip():
            users[matched_email]["institution"] = req.institution.strip()
        _save_users(users)
        updated = users[matched_email]
        if supabase:
            try:
                update_data = {}
                if req.name and req.name.strip():
                    update_data["name"] = req.name.strip()
                if update_data:
                    supabase.table("users").update(update_data).eq("id", target_id).execute()
            except Exception as e:
                print(f"[profile-update] Supabase update notice: {e}")
        return {
            "success": True,
            "user": {
                "id": updated["id"],
                "name": updated["name"],
                "email": updated["email"],
                "role": updated.get("role", "student"),
                "institution": updated.get("institution", "MSBTE K-Scheme")
            }
        }
    return {"success": False, "message": "User not found"}


class UserApiKeysRequest(BaseModel):
    preferred_provider: Optional[str] = None
    groq_api_key: Optional[str] = None
    groq_model: Optional[str] = None
    openai_api_key: Optional[str] = None
    openai_model: Optional[str] = None
    xai_api_key: Optional[str] = None
    xai_model: Optional[str] = None
    gemini_api_key: Optional[str] = None
    gemini_model: Optional[str] = None
    custom_base_url: Optional[str] = None
    custom_api_key: Optional[str] = None
    custom_model: Optional[str] = None


@router.get("/api-keys")
def get_user_api_keys(current_user: Dict[str, Any] = Depends(get_current_user)):
    """Returns masked BYOK API key summary for the authenticated user (never raw keys)."""
    from app.services import ai_gateway
    target_id = normalize_user_id(current_user["id"]) or current_user["id"]
    return ai_gateway.get_user_api_summary(target_id)


@router.put("/api-keys")
def update_user_api_keys(
    req: UserApiKeysRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Saves or updates the authenticated user's custom AI API keys & model routing."""
    from app.services import ai_gateway
    target_id = normalize_user_id(current_user["id"]) or current_user["id"]
    try:
        summary = ai_gateway.save_user_api_config(target_id, req.model_dump())
        return {"success": True, "config": summary}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/api-keys/test")
def test_user_api_keys(
    req: UserApiKeysRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Tests user-supplied or saved AI API credentials with a minimal completion call."""
    from app.services import ai_gateway
    target_id = normalize_user_id(current_user["id"]) or current_user["id"]
    return ai_gateway.test_user_api_config(target_id, req.model_dump())


@router.delete("/api-keys")
def clear_user_api_keys(current_user: Dict[str, Any] = Depends(get_current_user)):
    """Clears all personal BYOK keys for the authenticated user and reverts to server defaults."""
    from app.services import ai_gateway
    target_id = normalize_user_id(current_user["id"]) or current_user["id"]
    deleted = ai_gateway.delete_user_api_config(target_id)
    return {"success": True, "deleted": deleted, "config": ai_gateway.get_user_api_summary(target_id)}


# Auth router aliases for /api/auth/* compatibility
auth_router = APIRouter(prefix="/auth", tags=["Auth"])
auth_router.add_api_route("/login", login, methods=["POST"])
auth_router.add_api_route("/signup", signup, methods=["POST"])
auth_router.add_api_route("/logout", logout, methods=["POST"])
auth_router.add_api_route("/me", get_current_user_profile, methods=["GET"])
auth_router.add_api_route("/profile", get_user_profile, methods=["GET"])
auth_router.add_api_route("/update", update_user_profile, methods=["POST"])
auth_router.add_api_route("/api-keys", get_user_api_keys, methods=["GET"])
auth_router.add_api_route("/api-keys", update_user_api_keys, methods=["PUT"])
auth_router.add_api_route("/api-keys/test", test_user_api_keys, methods=["POST"])
auth_router.add_api_route("/api-keys", clear_user_api_keys, methods=["DELETE"])
