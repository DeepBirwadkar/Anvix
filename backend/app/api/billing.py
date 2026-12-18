"""
Billing & Subscription API Endpoints for Anvix.
Integrates YouPI-PG UPI Payment Gateway for seamless, secure subscriptions.
Provides plan catalogs, checkout session creation, authoritative server-side payment verification,
signed webhook ingestion, and transaction history.
"""
import os
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Request, HTTPException, Header, Query, Depends
from pydantic import BaseModel
from typing import Optional, Dict, Any

from app.config import settings
from app.services import billing as billing_service
from app.services import usage_service
from app.services.plan_config import PLAN_TIERS
from app.middleware.auth import get_current_user

router = APIRouter(prefix="/billing", tags=["Billing"])


def _ensure_dev_environment():
    """Ensure simulation/testing endpoints cannot be called in production."""
    env = (os.getenv("ENVIRONMENT") or os.getenv("APP_ENV") or settings.environment or "production").strip().lower()
    if env not in ("development", "dev", "test", "local"):
        raise HTTPException(status_code=403, detail="Development simulation endpoints are disabled in production.")


class CheckoutRequest(BaseModel):
    plan_key: str = "pro_monthly"
    interval: str = "month"  # "month" or "year"
    user_id: Optional[str] = None
    email: Optional[str] = None
    success_url: Optional[str] = None
    cancel_url: Optional[str] = None


class VerifyPaymentRequest(BaseModel):
    payment_id: Optional[str] = None
    order_id: Optional[str] = None


class DevSimulateRequest(BaseModel):
    user_id: Optional[str] = None
    plan: str = "pro"  # "pro" or "free"


class TogglePlanRequest(BaseModel):
    is_pro: bool = True
    user_id: Optional[str] = None


@router.get("/")
def billing_root():
    return {
        "status": "online",
        "service": "Anvix YouPI-PG Subscriptions & Billing",
        "currency": "INR",
        "gateway": "YouPI-PG",
        "supported_plans": list(PLAN_TIERS.keys()),
    }


@router.get("/plans")
def get_plans():
    """Returns available subscription tiers, pricing, duration, and feature quotas."""
    return {
        "plans": PLAN_TIERS,
        "supported_currencies": ["INR"],
        "default_currency": "INR"
    }


@router.get("/status")
def get_user_billing_status(current_user: Dict[str, Any] = Depends(get_current_user)):
    """
    Returns the authenticated user's active plan, status, usage percentages, expiration date, and limits.
    Server-authoritative check.
    """
    return usage_service.get_user_usage_and_plan(current_user["id"])


@router.get("/subscription")
def get_subscription_quick_check(current_user: Dict[str, Any] = Depends(get_current_user)):
    """Lightweight check returning plan and is_pro boolean for the authenticated user."""
    target_id = current_user["id"]
    plan_key = usage_service.get_user_plan_key(target_id)
    return {
        "user_id": target_id,
        "plan": plan_key,
        "is_pro": plan_key == "pro"
    }


@router.post("/checkout")
def create_checkout(
    req: CheckoutRequest,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Creates a secure YouPI-PG UPI checkout session.
    Server validates plan and price — client cannot forge prices.
    Returns checkout_url for user redirection.
    """
    target_id = current_user["id"]
    email = current_user.get("email") or req.email or "student@anvix.ai"

    try:
        res = billing_service.create_checkout_session(
            user_id=target_id,
            email=email,
            plan_key=req.plan_key,
            interval=req.interval,
            success_url=req.success_url,
            cancel_url=req.cancel_url,
        )
        return res
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except ConnectionError as ce:
        raise HTTPException(status_code=503, detail=str(ce))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Checkout creation failed: {e}")


@router.get("/verify")
def verify_payment_get(
    payment_id: Optional[str] = Query(None),
    order_id: Optional[str] = Query(None),
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Authoritative server-side payment verification endpoint (GET).
    Called by checkout redirect page (/billing?order_id=...&payment_id=...).
    Verifies payment directly with YouPI-PG and activates subscription if confirmed.
    """
    try:
        return billing_service.verify_and_activate_payment(
            payment_id=payment_id,
            order_id=order_id,
            user_id=current_user["id"]
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except KeyError as ke:
        raise HTTPException(status_code=404, detail=str(ke))
    except PermissionError as pe:
        raise HTTPException(status_code=403, detail=str(pe))
    except ConnectionError as ce:
        raise HTTPException(status_code=503, detail=str(ce))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Verification failed: {e}")


@router.post("/verify")
def verify_payment_post(
    req: VerifyPaymentRequest,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Authoritative server-side payment verification endpoint (POST).
    """
    try:
        return billing_service.verify_and_activate_payment(
            payment_id=req.payment_id,
            order_id=req.order_id,
            user_id=current_user["id"]
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except KeyError as ke:
        raise HTTPException(status_code=404, detail=str(ke))
    except PermissionError as pe:
        raise HTTPException(status_code=403, detail=str(pe))
    except ConnectionError as ce:
        raise HTTPException(status_code=503, detail=str(ce))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Verification failed: {e}")


@router.post("/webhook/youpi")
async def youpi_webhook(
    request: Request,
    x_gateway_signature: Optional[str] = Header(None, alias="X-Gateway-Signature"),
    x_gateway_timestamp: Optional[str] = Header(None, alias="X-Gateway-Timestamp"),
    x_gateway_delivery_id: Optional[str] = Header(None, alias="X-Gateway-Delivery-Id")
):
    """
    YouPI-PG Signed Webhook Receiver.
    Verifies HMAC-SHA256 signature before processing events.
    Enforces replay protection and idempotent subscription activation.
    """
    if not x_gateway_signature:
        raise HTTPException(status_code=400, detail="Missing X-Gateway-Signature header.")

    body_bytes = await request.body()
    try:
        result = billing_service.handle_youpi_webhook(
            raw_bytes=body_bytes,
            signature=x_gateway_signature,
            timestamp=x_gateway_timestamp,
            delivery_id=x_gateway_delivery_id
        )
        return result
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Webhook processing error: {e}")


@router.get("/history")
def get_payment_history(current_user: Dict[str, Any] = Depends(get_current_user)):
    """Returns past payment and verification history for the authenticated user."""
    target_id = current_user["id"]
    return {
        "user_id": target_id,
        "transactions": billing_service.get_user_payment_history(target_id)
    }


@router.post("/portal")
def create_customer_portal(current_user: Dict[str, Any] = Depends(get_current_user)):
    """Returns local Anvix subscription management portal URL."""
    return billing_service.create_customer_portal_session(user_id=current_user["id"])


@router.post("/dev-simulate-pro")
def dev_simulate_pro(
    req: DevSimulateRequest,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Development endpoint to toggle authenticated test user between Free and Pro.
    Blocked in production.
    """
    _ensure_dev_environment()
    target_id = current_user["id"]
    target_plan = "pro" if req.plan.lower() in ("pro", "pro_monthly", "pro_yearly") else "free"
    duration = 365 if "year" in req.plan.lower() else 30
    now = datetime.now(timezone.utc)

    usage_service.set_user_subscription(
        user_id=target_id,
        plan=target_plan,
        status="active" if target_plan == "pro" else "free",
        interval="year" if duration == 365 else "month",
        duration_days=duration,
        current_period_start=now,
        current_period_end=now + timedelta(days=duration) if target_plan == "pro" else None,
        provider="youpi"
    )
    return {
        "status": "success",
        "user_id": target_id,
        "plan": target_plan,
        "message": f"User {target_id} plan set to {target_plan.upper()} ({duration} days) in development."
    }


@router.post("/toggle-plan")
def toggle_plan(
    req: TogglePlanRequest,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """Endpoint used by developer toggle on frontend (blocked in production)."""
    _ensure_dev_environment()
    target_id = current_user["id"]
    target_plan = "pro" if req.is_pro else "free"
    now = datetime.now(timezone.utc)

    usage_service.set_user_subscription(
        user_id=target_id,
        plan=target_plan,
        status="active" if target_plan == "pro" else "free",
        interval="month",
        duration_days=30,
        current_period_start=now,
        current_period_end=now + timedelta(days=30) if target_plan == "pro" else None,
        provider="youpi"
    )
    return {
        "status": "success",
        "user_id": target_id,
        "plan": target_plan,
        "is_pro": req.is_pro
    }
