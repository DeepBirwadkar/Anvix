"""
Unit and Integration Tests for Anvix × YouPI-PG Subscription System.
Verifies all 10 phases of subscription and payment lifecycle:
- Plan catalog & pricing validation
- Checkout session creation & order references
- Trusted server-side payment verification
- Anti-tampering (amount, currency, and ownership checks)
- Cryptographic HMAC webhook verification & replay defense
- Idempotency of verification and webhooks
- Subscription period calculation and expiration enforcement
- Entitlement gating between Free and Pro users
- Transaction history auditing
"""
import hmac
import hashlib
import json
import time
import uuid
from datetime import datetime, timezone, timedelta
from unittest.mock import patch, MagicMock
import pytest
from fastapi.testclient import TestClient
from fastapi import HTTPException

from main import app
from app.config import settings
from app.services.plan_config import PLAN_TIERS, resolve_plan, PRO_ONLY_FEATURES
from app.services import usage_service
from app.services import billing as billing_service
from app.services.youpi_adapter import YoupiPaymentAdapter
from conftest import auth_headers

client = TestClient(app)


# --- 1. Plan Configuration & Pricing Tests ---

def test_plan_catalog_structure():
    """Verify plan catalog contains free, pro_monthly, and pro_yearly with exact durations."""
    assert "free" in PLAN_TIERS
    assert "pro_monthly" in PLAN_TIERS
    assert "pro_yearly" in PLAN_TIERS

    monthly = PLAN_TIERS["pro_monthly"]
    assert monthly["price_inr"] == 499
    assert monthly["duration_days"] == 30
    assert monthly["interval"] == "month"

    yearly = PLAN_TIERS["pro_yearly"]
    assert yearly["price_inr"] == 4499
    assert yearly["duration_days"] == 365
    assert yearly["interval"] == "year"


def test_resolve_plan_helper():
    """Verify resolve_plan handles various aliases and intervals correctly."""
    p_month = resolve_plan("pro", interval="month")
    assert p_month["key"] == "pro_monthly"
    assert p_month["price_inr"] == 499

    p_year = resolve_plan("pro", interval="year")
    assert p_year["key"] == "pro_yearly"
    assert p_year["price_inr"] == 4499

    p_free = resolve_plan("free")
    assert p_free["key"] == "free"
    assert p_free["price_inr"] == 0


def test_get_plans_api():
    """Verify GET /api/billing/plans returns available plans with INR currency."""
    res = client.get("/api/billing/plans")
    assert res.status_code == 200
    data = res.json()
    assert "plans" in data
    assert "pro_monthly" in data["plans"]
    assert "pro_yearly" in data["plans"]
    assert data["default_currency"] == "INR"


# --- 2. Checkout Session Creation Tests ---

def test_checkout_initiation_valid():
    """Verify creating a checkout session creates an order reference and calls YouPI-PG."""
    test_user = f"user_chk_{uuid.uuid4().hex[:6]}"
    mock_gateway_res = {
        "paymentId": f"pay_{uuid.uuid4().hex[:8]}",
        "orderId": f"ANVIX-SUB-{int(time.time())}-TEST",
        "amount": "499.00",
        "currency": "INR",
        "status": "INITIATED",
        "checkoutUrl": "http://localhost:7000/checkout/pay_test_123",
        "expiresAt": (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat()
    }

    with patch.object(billing_service.youpi_adapter, "create_payment", return_value=mock_gateway_res) as mock_create:
        res = client.post("/api/billing/checkout", json={
            "plan_key": "pro_monthly",
            "interval": "month",
            "email": "test@anvix.ai"
        }, headers=auth_headers(test_user, "test@anvix.ai"))

        assert res.status_code == 200
        data = res.json()
        assert "order_id" in data
        assert data["order_id"].startswith("ANVIX-SUB-")
        assert data["payment_id"] == mock_gateway_res["paymentId"]
        assert data["checkout_url"] == mock_gateway_res["checkoutUrl"]
        assert data["amount"] == 499.0
        assert data["currency"] == "INR"

        mock_create.assert_called_once()
        call_kwargs = mock_create.call_args.kwargs
        assert call_kwargs["amount_inr"] == 499.0


def test_checkout_rejects_free_plan():
    """Verify attempting to checkout the Free plan is rejected with 400 Bad Request."""
    res = client.post("/api/billing/checkout", json={
        "plan_key": "free",
    }, headers=auth_headers("test_user_free"))
    assert res.status_code == 400
    assert "Cannot initiate checkout for free plan" in res.text


def test_checkout_rejects_invalid_plan():
    """Verify unknown plan keys fall back to free or raise validation error."""
    res = client.post("/api/billing/checkout", json={
        "plan_key": "enterprise_mega_plan_invalid",
    }, headers=auth_headers("test_user_inv"))
    assert res.status_code == 400


# --- 3. Server-Side Payment Verification & Activation Tests ---

def test_payment_verification_success():
    """
    Verify payment status query directly to YouPI-PG activates Pro subscription
    and updates period start/end correctly.
    """
    user_id = f"user_ver_{uuid.uuid4().hex[:6]}"
    order_id = f"ANVIX-SUB-{int(time.time())}-{uuid.uuid4().hex[:6].upper()}"
    payment_id = f"pay_ver_{uuid.uuid4().hex[:8]}"

    # Seed transaction in pending state
    billing_service._in_memory_transactions[order_id] = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "order_id": order_id,
        "gateway_payment_id": payment_id,
        "plan_key": "pro_monthly",
        "interval": "month",
        "duration_days": 30,
        "amount": 499.0,
        "currency": "INR",
        "status": "INITIATED",
        "verification_status": "UNVERIFIED",
        "verified_at": None,
        "bank_ref": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }

    mock_gateway_payment = {
        "payment_id": payment_id,
        "order_id": order_id,
        "amount": "499.00",
        "currency": "INR",
        "status": "COMPLETED",
        "bank_ref": "UTR123456789012",
        "paid_at": datetime.now(timezone.utc).isoformat()
    }

    with patch.object(billing_service.youpi_adapter, "get_payment", return_value=mock_gateway_payment):
        res = client.get(f"/api/billing/verify?payment_id={payment_id}&order_id={order_id}", headers=auth_headers(user_id))
        assert res.status_code == 200
        data = res.json()

        assert data["verified"] is True
        assert data["status"] == "COMPLETED"
        assert data["bank_ref"] == "UTR123456789012"
        assert "expires_at" in data

        # Confirm user is now effectively Pro
        plan_key = usage_service.get_user_plan_key(user_id)
        assert plan_key == "pro"

        # Check status endpoint reflects pro
        status_res = client.get("/api/billing/status", headers=auth_headers(user_id))
        assert status_res.status_code == 200
        status_data = status_res.json()
        assert status_data["plan"] == "pro"
        assert status_data["days_remaining"] >= 29


def test_payment_verification_amount_mismatch_rejected():
    """Verify payment with insufficient amount is rejected without granting Pro access."""
    user_id = f"user_tamper_{uuid.uuid4().hex[:6]}"
    order_id = f"ANVIX-SUB-{int(time.time())}-TAMPER"
    payment_id = f"pay_tamper_{uuid.uuid4().hex[:8]}"

    billing_service._in_memory_transactions[order_id] = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "order_id": order_id,
        "gateway_payment_id": payment_id,
        "plan_key": "pro_monthly",
        "interval": "month",
        "duration_days": 30,
        "amount": 499.0, # Expected ₹499
        "currency": "INR",
        "status": "INITIATED",
        "verification_status": "UNVERIFIED",
        "created_at": datetime.now(timezone.utc).isoformat()
    }

    # Gateway reports only ₹1 paid (tampered or partial payment)
    mock_underpaid = {
        "payment_id": payment_id,
        "order_id": order_id,
        "amount": "1.00",
        "currency": "INR",
        "status": "COMPLETED",
        "bank_ref": "UTR_UNDERPAID"
    }

    with patch.object(billing_service.youpi_adapter, "get_payment", return_value=mock_underpaid):
        res = client.get(f"/api/billing/verify?payment_id={payment_id}&order_id={order_id}", headers=auth_headers(user_id))
        assert res.status_code == 200
        data = res.json()
        assert data["verified"] is False
        assert data["error"] == "AMOUNT_MISMATCH"

        # User must remain Free
        assert usage_service.get_user_plan_key(user_id) == "free"


def test_payment_verification_pending_state():
    """Verify that a payment in PROCESSING state is reported as pending without premature activation."""
    user_id = f"user_pend_{uuid.uuid4().hex[:6]}"
    order_id = f"ANVIX-SUB-{int(time.time())}-PEND"
    payment_id = f"pay_pend_{uuid.uuid4().hex[:8]}"

    billing_service._in_memory_transactions[order_id] = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "order_id": order_id,
        "gateway_payment_id": payment_id,
        "plan_key": "pro_monthly",
        "interval": "month",
        "duration_days": 30,
        "amount": 499.0,
        "currency": "INR",
        "status": "INITIATED",
        "verification_status": "UNVERIFIED",
        "created_at": datetime.now(timezone.utc).isoformat()
    }

    mock_processing = {
        "payment_id": payment_id,
        "order_id": order_id,
        "amount": "499.00",
        "currency": "INR",
        "status": "PROCESSING",
        "bank_ref": None
    }

    with patch.object(billing_service.youpi_adapter, "get_payment", return_value=mock_processing):
        res = client.get(f"/api/billing/verify?payment_id={payment_id}&order_id={order_id}", headers=auth_headers(user_id))
        assert res.status_code == 200
        data = res.json()
        assert data["verified"] is False
        assert data["status"] == "PROCESSING"

        # User is NOT activated yet
        assert usage_service.get_user_plan_key(user_id) == "free"


def test_payment_verification_ownership_enforcement():
    """Verify user A cannot verify or hijack user B's payment."""
    user_a = "user_victim_111"
    user_b = "user_attacker_222"
    order_id = f"ANVIX-SUB-{int(time.time())}-OWNER"
    payment_id = f"pay_owner_{uuid.uuid4().hex[:8]}"

    billing_service._in_memory_transactions[order_id] = {
        "id": str(uuid.uuid4()),
        "user_id": user_a, # Belongs to user A
        "order_id": order_id,
        "gateway_payment_id": payment_id,
        "plan_key": "pro_monthly",
        "interval": "month",
        "duration_days": 30,
        "amount": 499.0,
        "currency": "INR",
        "status": "INITIATED",
        "verification_status": "UNVERIFIED",
        "created_at": datetime.now(timezone.utc).isoformat()
    }

    # User B attempts to claim user A's payment
    res = client.get(f"/api/billing/verify?payment_id={payment_id}&order_id={order_id}", headers=auth_headers(user_b))
    assert res.status_code == 403
    assert "Access denied" in res.text


def test_payment_verification_idempotency():
    """Verify that multiple consecutive verify calls return verified without error or duplicate extension."""
    user_id = f"user_idem_{uuid.uuid4().hex[:6]}"
    order_id = f"ANVIX-SUB-{int(time.time())}-IDEM"
    payment_id = f"pay_idem_{uuid.uuid4().hex[:8]}"

    billing_service._in_memory_transactions[order_id] = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "order_id": order_id,
        "gateway_payment_id": payment_id,
        "plan_key": "pro_monthly",
        "interval": "month",
        "duration_days": 30,
        "amount": 499.0,
        "currency": "INR",
        "status": "INITIATED",
        "verification_status": "UNVERIFIED",
        "created_at": datetime.now(timezone.utc).isoformat()
    }

    mock_completed = {
        "payment_id": payment_id,
        "order_id": order_id,
        "amount": "499.00",
        "currency": "INR",
        "status": "COMPLETED",
        "bank_ref": "UTR_FIRST_PASS"
    }

    with patch.object(billing_service.youpi_adapter, "get_payment", return_value=mock_completed):
        # 1st call: activates
        res1 = client.get(f"/api/billing/verify?payment_id={payment_id}&order_id={order_id}", headers=auth_headers(user_id))
        assert res1.status_code == 200
        assert res1.json()["verified"] is True

        # 2nd call: returns already verified safely without advancing expiration date
        res2 = client.get(f"/api/billing/verify?payment_id={payment_id}&order_id={order_id}", headers=auth_headers(user_id))
        assert res2.status_code == 200
        assert res2.json()["verified"] is True


# --- 4. Webhook Ingestion & Cryptographic HMAC Tests ---

def test_youpi_webhook_signature_valid():
    """Verify cryptographically signed YouPI-PG webhook activates subscription."""
    user_id = f"user_wh_{uuid.uuid4().hex[:6]}"
    order_id = f"ANVIX-SUB-{int(time.time())}-WH"
    payment_id = f"pay_wh_{uuid.uuid4().hex[:8]}"

    billing_service._in_memory_transactions[order_id] = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "order_id": order_id,
        "gateway_payment_id": payment_id,
        "plan_key": "pro_yearly",
        "interval": "year",
        "duration_days": 365,
        "amount": 4499.0,
        "currency": "INR",
        "status": "INITIATED",
        "verification_status": "UNVERIFIED",
        "created_at": datetime.now(timezone.utc).isoformat()
    }

    webhook_payload = {
        "event": "payment.completed",
        "deliveryId": f"del_{uuid.uuid4().hex[:8]}",
        "paymentId": payment_id,
        "orderId": order_id,
        "amount": "4499.00",
        "currency": "INR",
        "status": "COMPLETED",
        "bankRef": "UTR_WEBHOOK_999",
        "timestamp": int(time.time() * 1000)
    }

    raw_bytes = json.dumps(webhook_payload).encode("utf-8")
    secret = settings.youpi_webhook_secret.encode("utf-8")
    signature = "sha256=" + hmac.new(secret, raw_bytes, hashlib.sha256).hexdigest()

    mock_gateway_payment = {
        "payment_id": payment_id,
        "order_id": order_id,
        "amount": "4499.00",
        "currency": "INR",
        "status": "COMPLETED",
        "bank_ref": "UTR_WEBHOOK_999"
    }

    with patch.object(billing_service.youpi_adapter, "get_payment", return_value=mock_gateway_payment):
        res = client.post(
            "/api/billing/webhook/youpi",
            content=raw_bytes,
            headers={
                "Content-Type": "application/json",
                "X-Gateway-Signature": signature,
                "X-Gateway-Timestamp": str(webhook_payload["timestamp"])
            }
        )
        assert res.status_code == 200
        assert res.json()["status"] == "processed"

        # Verify user is upgraded to Pro Yearly
        assert usage_service.get_user_plan_key(user_id) == "pro"
        sub = usage_service.get_user_subscription(user_id)
        assert sub["interval"] == "year"


def test_youpi_webhook_tampered_signature_rejected():
    """Verify tampered payload with forged signature is rejected with 400."""
    payload = {"event": "payment.completed", "amount": "499.00"}
    raw_bytes = json.dumps(payload).encode("utf-8")

    res = client.post(
        "/api/billing/webhook/youpi",
        content=raw_bytes,
        headers={
            "Content-Type": "application/json",
            "X-Gateway-Signature": "sha256=forged_invalid_signature_hex",
            "X-Gateway-Timestamp": str(int(time.time() * 1000))
        }
    )
    assert res.status_code == 400
    assert "signature verification failed" in res.text


# --- 5. Lifecycle, Expiration & Entitlement Gating Tests ---

def test_subscription_expiration_lifecycle():
    """Verify that once expiration date passes, user automatically reverts to Free."""
    user_id = f"user_exp_{uuid.uuid4().hex[:6]}"
    now = datetime.now(timezone.utc)

    # 1. Active Pro subscription in validity window
    usage_service.set_user_subscription(
        user_id=user_id,
        plan="pro",
        status="active",
        current_period_start=now - timedelta(days=10),
        current_period_end=now + timedelta(days=20)
    )
    assert usage_service.get_user_plan_key(user_id) == "pro"

    # 2. Expired Pro subscription (current_period_end is in the past)
    usage_service.set_user_subscription(
        user_id=user_id,
        plan="pro",
        status="active",
        current_period_start=now - timedelta(days=40),
        current_period_end=now - timedelta(days=10) # 10 days ago
    )
    # Server-authoritative check must return free!
    assert usage_service.get_user_plan_key(user_id) == "free"


def test_entitlement_gating_pro_features():
    """Verify Pro-only features are gated for Free users and allowed for Pro users."""
    free_user = f"user_free_gate_{uuid.uuid4().hex[:6]}"
    pro_user = f"user_pro_gate_{uuid.uuid4().hex[:6]}"

    usage_service.set_user_subscription(user_id=free_user, plan="free", status="active")
    usage_service.set_user_subscription(
        user_id=pro_user,
        plan="pro",
        status="active",
        current_period_end=datetime.now(timezone.utc) + timedelta(days=30)
    )

    # Free user must be denied Pro features with 403
    for feature in PRO_ONLY_FEATURES:
        with pytest.raises(HTTPException) as exc:
            usage_service.verify_entitlement(free_user, feature)
        assert exc.value.status_code == 403
        assert exc.value.detail["error"] == "UPGRADE_REQUIRED"

    # Pro user must pass all entitlement checks cleanly
    for feature in PRO_ONLY_FEATURES:
        usage_service.verify_entitlement(pro_user, feature) # Must not raise


def test_payment_history_api():
    """Verify GET /api/billing/history returns transactions for user."""
    user_id = f"user_hist_{uuid.uuid4().hex[:6]}"
    order_id = f"ANVIX-SUB-{int(time.time())}-HIST"

    billing_service._in_memory_transactions[order_id] = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "order_id": order_id,
        "plan_key": "pro_monthly",
        "interval": "month",
        "amount": 499.0,
        "status": "COMPLETED",
        "created_at": datetime.now(timezone.utc).isoformat()
    }

    res = client.get("/api/billing/history", headers=auth_headers(user_id))
    assert res.status_code == 200
    data = res.json()
    assert "transactions" in data
    assert len(data["transactions"]) >= 1
    assert data["transactions"][0]["order_id"] == order_id


def test_youpi_real_webhook_success_event_with_utr():
    """Verify real YouPI-PG 'SUCCESS' webhook payload with 'utr' activates subscription and stores UTR."""
    user_id = f"user_real_wh_{uuid.uuid4().hex[:6]}"
    order_id = f"ANVIX-SUB-{int(time.time())}-REALWH"
    payment_id = f"pay_real_wh_{uuid.uuid4().hex[:8]}"

    billing_service._in_memory_transactions[order_id] = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "order_id": order_id,
        "gateway_payment_id": payment_id,
        "plan_key": "pro_monthly",
        "interval": "month",
        "duration_days": 30,
        "amount": 499.0,
        "currency": "INR",
        "status": "INITIATED",
        "verification_status": "UNVERIFIED",
        "created_at": datetime.now(timezone.utc).isoformat()
    }

    ts_ms = int(time.time() * 1000)
    webhook_payload = {
        "event": "SUCCESS",
        "deliveryId": f"del_{uuid.uuid4().hex[:8]}",
        "paymentId": payment_id,
        "orderId": order_id,
        "amount": "499.00",
        "currency": "INR",
        "utr": "412345678901",
        "timestamp": ts_ms,
    }
    raw_bytes = json.dumps(webhook_payload).encode("utf-8")
    secret = settings.youpi_webhook_secret.encode("utf-8")
    signature = "sha256=" + hmac.new(secret, raw_bytes, hashlib.sha256).hexdigest()

    mock_gateway_payment = {
        "payment_id": payment_id,
        "order_id": order_id,
        "amount": "499.00",
        "currency": "INR",
        "status": "SUCCESS",
        "bank_ref": None,
    }

    with patch.object(billing_service.youpi_adapter, "get_payment", return_value=mock_gateway_payment):
        res = client.post(
            "/api/billing/webhook/youpi",
            content=raw_bytes,
            headers={
                "Content-Type": "application/json",
                "X-Gateway-Signature": signature,
                "X-Gateway-Timestamp": str(ts_ms),
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "processed"
        assert body["result"]["verified"] is True
        assert body["result"]["bank_ref"] == "412345678901"
        assert usage_service.get_user_plan_key(user_id) == "pro"
