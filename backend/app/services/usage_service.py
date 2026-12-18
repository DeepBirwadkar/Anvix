"""
AI Usage Management and Entitlement Verification Service for Anvix.
Server-authoritative enforcement of plan quotas, credit deductions, and Pro gates.
"""
import uuid
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, Optional
from fastapi import HTTPException

from app.services.plan_config import PLAN_TIERS, CREDIT_COSTS, PRO_ONLY_FEATURES, resolve_plan
from app.database import supabase
from app.middleware.auth import normalize_user_id

# In-memory storage for local dev / resilient fallback when Supabase is not connected
_in_memory_subscriptions: Dict[str, Dict[str, Any]] = {}
_in_memory_usage: Dict[str, Dict[str, Any]] = {}


def _get_current_period_key(dt: Optional[datetime] = None) -> str:
    now = dt or datetime.now(timezone.utc)
    return now.strftime("%Y-%m")


def _sub_key(user_id: str) -> str:
    return normalize_user_id(user_id) or user_id


def get_user_subscription(user_id: str) -> Dict[str, Any]:
    """Retrieve user subscription record from Supabase or fallback store."""
    key = _sub_key(user_id)
    if key in _in_memory_subscriptions:
        return _in_memory_subscriptions[key]

    if supabase:
        try:
            uuid.UUID(key)
            res = supabase.table("subscriptions").select("*").eq("user_id", key).limit(1).execute()
            if res.data and len(res.data) > 0:
                sub = res.data[0]
                _in_memory_subscriptions[key] = sub
                return sub
        except Exception:
            pass

    # Fallback store
    _in_memory_subscriptions[key] = {
        "user_id": key,
        "plan": "free",
        "status": "active",
        "cancel_at_period_end": False,
        "current_period_start": datetime.now(timezone.utc).isoformat(),
        "current_period_end": (datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
    }
    return _in_memory_subscriptions[key]


def get_user_plan_key(user_id: str) -> str:
    """Determine effective plan: 'pro' or 'free'. Server-authoritative check."""
    sub = get_user_subscription(user_id)
    plan = (sub.get("plan") or "free").lower()
    status = (sub.get("status") or "active").lower()

    if plan == "pro" and status in ("active", "pro_active", "trialing"):
        # Check period expiration if date provided
        period_end = sub.get("current_period_end")
        if period_end:
            try:
                end_dt = datetime.fromisoformat(period_end.replace("Z", "+00:00"))
                if datetime.now(timezone.utc) > end_dt:
                    return "free"
            except Exception:
                pass
        return "pro"

    return "free"


def get_usage_record(user_id: str) -> Dict[str, Any]:
    """Get current billing cycle usage metrics, hydrating from Supabase ai_usage if available."""
    norm_id = _sub_key(user_id)
    period = _get_current_period_key()
    key = f"{norm_id}:{period}"

    if key not in _in_memory_usage:
        rec = {
            "period": period,
            "ai_credits_used": 0,
            "ai_requests": 0,
            "file_uploads": 0,
            "storage_bytes": 0,
            "youtube_requests": 0,
            "ocr_requests": 0,
            "document_analyses": 0,
            "question_generations": 0,
            "reset_date": (datetime.now(timezone.utc) + timedelta(days=30)).strftime("%Y-%m-%d"),
        }
        if supabase:
            try:
                uuid.UUID(norm_id)
                month_start = f"{period}-01T00:00:00+00:00"
                res = (
                    supabase.table("ai_usage")
                    .select("feature,credits_used")
                    .eq("user_id", norm_id)
                    .gte("created_at", month_start)
                    .execute()
                )
                if res.data:
                    for row in res.data:
                        rec["ai_credits_used"] += int(row.get("credits_used") or 0)
                        rec["ai_requests"] += 1
                        feat = row.get("feature", "")
                        if feat == "file_upload":
                            rec["file_uploads"] += 1
                        elif feat == "youtube":
                            rec["youtube_requests"] += 1
                        elif feat == "ocr":
                            rec["ocr_requests"] += 1
                        elif feat in ("summary", "document_analysis"):
                            rec["document_analyses"] += 1
                        elif feat == "questions":
                            rec["question_generations"] += 1
            except Exception:
                pass
        _in_memory_usage[key] = rec
    return _in_memory_usage[key]


def get_user_usage_and_plan(user_id: str) -> Dict[str, Any]:
    """Returns full plan details, limits, and usage progress for dashboard & billing."""
    sub = get_user_subscription(user_id)
    plan_key = get_user_plan_key(user_id)
    interval = sub.get("interval", "month")
    plan_info = resolve_plan(plan_key, interval=interval) if plan_key == "pro" else PLAN_TIERS["free"]
    usage = get_usage_record(user_id)
    limits = plan_info["limits"]

    credits_used = usage["ai_credits_used"]
    credits_max = limits["ai_credits_monthly"]
    credit_pct = min(100, round((credits_used / max(1, credits_max)) * 100))

    storage_mb_used = round(usage["storage_bytes"] / (1024 * 1024), 2)
    storage_mb_max = limits["storage_mb"]
    storage_pct = min(100, round((storage_mb_used / max(1, storage_mb_max)) * 100))

    files_used = usage["file_uploads"]
    files_max = limits["monthly_file_uploads"]
    files_pct = min(100, round((files_used / max(1, files_max)) * 100))

    days_remaining = 0
    period_end = sub.get("current_period_end")
    status = sub.get("status", "active")
    if period_end:
        try:
            end_dt = datetime.fromisoformat(period_end.replace("Z", "+00:00"))
            delta = end_dt - datetime.now(timezone.utc)
            days_remaining = max(0, delta.days)
            if delta.total_seconds() <= 0:
                status = "expired"
        except Exception:
            pass

    return {
        "user_id": user_id,
        "plan": plan_key,
        "plan_name": plan_info["name"],
        "status": status,
        "interval": sub.get("interval", "month"),
        "provider": sub.get("provider", "youpi"),
        "latest_order_id": sub.get("latest_order_id"),
        "cancel_at_period_end": sub.get("cancel_at_period_end", False),
        "current_period_start": sub.get("current_period_start"),
        "current_period_end": sub.get("current_period_end"),
        "days_remaining": days_remaining,
        "is_expiring_soon": bool(days_remaining <= 7 and plan_key == "pro"),
        "limits": limits,
        "features": plan_info["features"],
        "usage": {
            "ai_credits_used": credits_used,
            "ai_credits_max": credits_max,
            "ai_credits_pct": credit_pct,
            "ai_requests": usage["ai_requests"],
            "file_uploads": files_used,
            "file_uploads_max": files_max,
            "file_uploads_pct": files_pct,
            "storage_mb_used": storage_mb_used,
            "storage_mb_max": storage_mb_max,
            "storage_mb_pct": storage_pct,
            "youtube_requests": usage["youtube_requests"],
            "ocr_requests": usage["ocr_requests"],
            "reset_date": usage["reset_date"],
        }
    }


def verify_entitlement(user_id: str, feature: str) -> None:
    """Raises 403 UPGRADE_REQUIRED if feature is Pro-gated and user is Free."""
    plan_key = get_user_plan_key(user_id)
    if plan_key == "free" and feature in PRO_ONLY_FEATURES:
        raise HTTPException(
            status_code=403,
            detail={
                "error": "UPGRADE_REQUIRED",
                "message": f"'{feature.replace('_', ' ').title()}' is an Anvix Pro feature. Upgrade your subscription to unlock.",
                "feature": feature,
                "current_plan": "free",
                "required_plan": "pro"
            }
        )


def check_and_deduct(
    user_id: str,
    feature: str,
    provider: str = "groq",
    model: str = "llama3-8b-8192",
    custom_credits: Optional[int] = None,
    file_size_bytes: Optional[int] = None
) -> int:
    """
    Validates limits before executing operation, deducts credits, and updates usage.
    Raises HTTPException(403) on quota exhaustion.
    """
    verify_entitlement(user_id, feature)

    plan_key = get_user_plan_key(user_id)
    plan_info = PLAN_TIERS.get(plan_key, PLAN_TIERS["free"])
    limits = plan_info["limits"]
    usage = get_usage_record(user_id)

    # 1. Check file upload limits if applicable
    if feature == "file_upload":
        if usage["file_uploads"] >= limits["monthly_file_uploads"]:
            raise HTTPException(
                status_code=403,
                detail={
                    "error": "USAGE_LIMIT_REACHED",
                    "message": f"Monthly file upload limit reached ({limits['monthly_file_uploads']} files). Upgrade to Pro for 100 uploads/month.",
                    "feature": feature,
                    "limit": limits["monthly_file_uploads"],
                    "current": usage["file_uploads"]
                }
            )
        if file_size_bytes:
            size_mb = file_size_bytes / (1024 * 1024)
            if size_mb > limits["max_file_size_mb"]:
                raise HTTPException(
                    status_code=403,
                    detail={
                        "error": "FILE_TOO_LARGE",
                        "message": f"File size ({round(size_mb, 1)}MB) exceeds your plan's maximum allowed size of {limits['max_file_size_mb']}MB. Upgrade to Pro for up to 50MB files.",
                        "max_allowed_mb": limits["max_file_size_mb"],
                        "actual_mb": round(size_mb, 1)
                    }
                )
            total_mb_after = (usage["storage_bytes"] + file_size_bytes) / (1024 * 1024)
            if total_mb_after > limits["storage_mb"]:
                raise HTTPException(
                    status_code=403,
                    detail={
                        "error": "USAGE_LIMIT_REACHED",
                        "message": f"Storage quota ({limits['storage_mb']}MB) exceeded. Delete old documents or upgrade to Pro.",
                        "feature": feature,
                        "limit": limits["storage_mb"],
                        "current": round(usage["storage_bytes"] / (1024 * 1024), 2)
                    }
                )

    # 2. Check YouTube quota
    if feature == "youtube" and usage["youtube_requests"] >= limits["youtube_analyses"]:
        raise HTTPException(
            status_code=403,
            detail={
                "error": "USAGE_LIMIT_REACHED",
                "message": f"YouTube video analysis quota reached ({limits['youtube_analyses']} videos). Upgrade to Pro for 50 video analyses/month.",
                "feature": feature,
                "limit": limits["youtube_analyses"],
                "current": usage["youtube_requests"]
            }
        )

    # 3. Check OCR quota
    if feature == "ocr" and usage["ocr_requests"] >= limits["ocr_requests"]:
        raise HTTPException(
            status_code=403,
            detail={
                "error": "USAGE_LIMIT_REACHED",
                "message": f"OCR scans quota reached ({limits['ocr_requests']} scans). Upgrade to Pro for 100 scans/month.",
                "feature": feature,
                "limit": limits["ocr_requests"],
                "current": usage["ocr_requests"]
            }
        )

    # 4. Check Credit Allowance
    credits_needed = custom_credits if custom_credits is not None else CREDIT_COSTS.get(feature, 1)
    if (usage["ai_credits_used"] + credits_needed) > limits["ai_credits_monthly"]:
        raise HTTPException(
            status_code=403,
            detail={
                "error": "USAGE_LIMIT_REACHED",
                "message": f"Monthly AI credit limit reached ({usage['ai_credits_used']} / {limits['ai_credits_monthly']} credits). Upgrade to Anvix Pro for 5,000 monthly credits.",
                "feature": feature,
                "credits_needed": credits_needed,
                "credits_remaining": max(0, limits["ai_credits_monthly"] - usage["ai_credits_used"]),
                "reset_date": usage["reset_date"]
            }
        )

    # Deduct / Increment usage counters
    usage["ai_credits_used"] += credits_needed
    usage["ai_requests"] += 1
    if feature == "file_upload":
        usage["file_uploads"] += 1
        if file_size_bytes:
            usage["storage_bytes"] += file_size_bytes
    elif feature == "youtube":
        usage["youtube_requests"] += 1
    elif feature == "ocr":
        usage["ocr_requests"] += 1
    elif feature in ("summary", "document_analysis"):
        usage["document_analyses"] += 1
    elif feature == "questions":
        usage["question_generations"] += 1

    # Optional: Log to database if Supabase connected
    norm_id = _sub_key(user_id)
    if supabase:
        try:
            uuid.UUID(norm_id)
            supabase.table("ai_usage").insert({
                "user_id": norm_id,
                "feature": feature,
                "provider": provider,
                "model": model,
                "credits_used": credits_needed,
                "request_id": str(uuid.uuid4()),
            }).execute()
        except Exception:
            pass

    return credits_needed


def set_user_subscription(
    user_id: str,
    plan: str,
    status: str,
    interval: str = "month",
    duration_days: int = 30,
    provider: str = "youpi",
    latest_order_id: Optional[str] = None,
    latest_payment_id: Optional[str] = None,
    amount_paid: float = 0.0,
    stripe_customer_id: Optional[str] = None,
    stripe_subscription_id: Optional[str] = None,
    stripe_price_id: Optional[str] = None,
    current_period_start: Optional[datetime] = None,
    current_period_end: Optional[datetime] = None,
    cancel_at_period_end: bool = False
) -> None:
    """Updates user subscription in database and in-memory store."""
    key = _sub_key(user_id)
    record = {
        "user_id": key,
        "plan": plan.lower(),
        "status": status.lower(),
        "interval": interval,
        "duration_days": duration_days,
        "provider": provider,
        "latest_order_id": latest_order_id,
        "latest_payment_id": latest_payment_id,
        "amount_paid": amount_paid,
        "stripe_customer_id": stripe_customer_id,
        "stripe_subscription_id": stripe_subscription_id,
        "stripe_price_id": stripe_price_id,
        "current_period_start": current_period_start.isoformat() if current_period_start else datetime.now(timezone.utc).isoformat(),
        "current_period_end": current_period_end.isoformat() if current_period_end else None,
        "cancel_at_period_end": cancel_at_period_end,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    _in_memory_subscriptions[key] = {**_in_memory_subscriptions.get(key, {}), **record}

    if supabase:
        try:
            uuid.UUID(key)
        except Exception:
            return

        def _persist_sub(payload: Dict[str, Any]) -> None:
            try:
                supabase.table("subscriptions").upsert(payload, on_conflict="user_id").execute()
            except Exception:
                # Fallback if UNIQUE(user_id) migration 014 is not yet applied
                existing = supabase.table("subscriptions").select("id").eq("user_id", key).limit(1).execute()
                if existing.data:
                    supabase.table("subscriptions").update(payload).eq("user_id", key).execute()
                else:
                    supabase.table("subscriptions").insert(payload).execute()

        try:
            _persist_sub(record)
        except Exception:
            try:
                base_record = {
                    "user_id": key,
                    "plan": plan.lower(),
                    "status": status.lower(),
                    "current_period_end": record["current_period_end"],
                    "cancel_at_period_end": cancel_at_period_end,
                    "updated_at": record["updated_at"]
                }
                _persist_sub(base_record)
            except Exception as inner_e:
                print(f"[usage_service] Supabase subscription upsert warning: {inner_e}")
