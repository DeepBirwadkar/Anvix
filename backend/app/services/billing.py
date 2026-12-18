"""
Subscription & Billing Service for Anvix.
Integrates YouPI-PG as the authoritative UPI payment gateway for Anvix subscriptions.
Handles checkout initiation, trusted server-side payment verification, idempotent activation,
and cryptographically signed webhook ingestion.
"""
import logging
import time
import uuid
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, Optional, List
from urllib.parse import urlparse

from app.config import settings
from app.services import usage_service
from app.services.plan_config import resolve_plan
from app.services.youpi_adapter import youpi_adapter
from app.database import supabase
from app.middleware.auth import normalize_user_id, is_same_user

logger = logging.getLogger("anvix.billing")

# Resilient in-memory store for payment transactions and processed webhook events
_in_memory_transactions: Dict[str, Dict[str, Any]] = {}
_processed_webhook_events = set()


def _validate_return_url(url: Optional[str], default_url: str) -> str:
    """Validates client-supplied redirect URL against trusted frontend hosts to prevent open redirects."""
    if not url:
        return default_url
    try:
        parsed = urlparse(url.strip())
        if parsed.scheme not in ("http", "https") or not parsed.hostname:
            return default_url
        allowed_hosts = {"localhost", "127.0.0.1"}
        for cfg_url in (settings.frontend_url, settings.app_url):
            host = urlparse(cfg_url or "").hostname
            if host:
                allowed_hosts.add(host)
        if parsed.hostname in allowed_hosts:
            return parsed.geturl()
    except Exception:
        pass
    return default_url


def _persist_tx_update(order_id: str, fields: Dict[str, Any]) -> None:
    if not supabase:
        return
    try:
        supabase.table("payment_transactions").update(fields).eq("order_id", order_id).execute()
    except Exception as exc:
        logger.warning(f"Failed to persist transaction update for {order_id}: {exc}")


def create_checkout_session(
    user_id: str,
    email: str = "student@anvix.ai",
    plan_key: str = "pro_monthly",
    interval: str = "month",
    success_url: Optional[str] = None,
    cancel_url: Optional[str] = None
) -> Dict[str, Any]:
    """
    Creates a secure payment session via YouPI-PG UPI Gateway.
    Generates a unique internal order reference, records pending payment,
    and returns a validated gateway checkout URL.
    Server validates plan and price — client-supplied amounts are never trusted.
    """
    # 1. Resolve and validate plan server-side
    plan = resolve_plan(plan_key, interval)
    if not plan or plan.get("price_inr", 0) <= 0:
        raise ValueError(f"Invalid subscription plan '{plan_key}'. Cannot initiate checkout for free plan.")

    amount_inr = float(plan["price_inr"])
    duration_days = int(plan.get("duration_days", 30))

    # 2. Generate unique internal order reference
    order_id = f"ANVIX-SUB-{int(time.time())}-{uuid.uuid4().hex[:6].upper()}"

    # 3. Construct validated return URL pointing back to Anvix billing dashboard
    default_return = f"{settings.frontend_url.rstrip('/')}/billing?order_id={order_id}&status=processing"
    return_target = _validate_return_url(success_url, default_return)
    safe_cancel = _validate_return_url(cancel_url, f"{settings.frontend_url.rstrip('/')}/pricing")

    norm_uid = normalize_user_id(user_id) or user_id

    # 4. Create pending transaction record
    tx_record = {
        "id": str(uuid.uuid4()),
        "user_id": norm_uid,
        "order_id": order_id,
        "gateway_payment_id": None,
        "plan_key": plan["key"],
        "interval": plan.get("interval", "month"),
        "duration_days": duration_days,
        "amount": amount_inr,
        "currency": "INR",
        "status": "INITIATED",
        "verification_status": "UNVERIFIED",
        "verified_at": None,
        "bank_ref": None,
        "checkout_url": None,
        "provider": "youpi",
        "raw_metadata": {
            "email": email,
            "plan_name": plan["name"],
            "cancel_url": safe_cancel,
        },
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    _in_memory_transactions[order_id] = tx_record

    # Persist to database if available (only valid UUIDs satisfy FK constraint)
    if supabase:
        try:
            uuid.UUID(norm_uid)
            supabase.table("payment_transactions").insert(tx_record).execute()
        except Exception:
            try:
                supabase.table("billing_events").insert({
                    "provider_event_id": order_id,
                    "event_type": "checkout.initiated",
                    "status": "pending",
                    "received_at": datetime.now(timezone.utc).isoformat()
                }).execute()
            except Exception:
                pass

    # 5. Call YouPI-PG Gateway Adapter
    metadata = {
        "user_id": norm_uid,
        "order_id": order_id,
        "plan_key": plan["key"],
        "interval": plan.get("interval", "month"),
        "app": "anvix"
    }

    try:
        gateway_res = youpi_adapter.create_payment(
            order_id=order_id,
            amount_inr=amount_inr,
            return_url=return_target,
            customer_info={"fullName": (email.split("@")[0] if email else "Learner")},
            metadata=metadata,
            idempotency_key=order_id
        )

        payment_id = gateway_res.get("payment_id") or gateway_res.get("paymentId")
        checkout_url = gateway_res.get("checkout_url") or gateway_res.get("checkoutUrl")

        if not payment_id:
            raise KeyError("Gateway response did not include payment_id or paymentId.")

        # Update transaction with gateway identifiers
        tx_record["gateway_payment_id"] = payment_id
        tx_record["checkout_url"] = checkout_url
        tx_record["status"] = gateway_res.get("status", "INITIATED")
        _in_memory_transactions[order_id] = tx_record
        _in_memory_transactions[payment_id] = tx_record

        _persist_tx_update(order_id, {
            "gateway_payment_id": payment_id,
            "checkout_url": checkout_url,
            "status": tx_record["status"],
            "updated_at": datetime.now(timezone.utc).isoformat()
        })

        return {
            "order_id": order_id,
            "payment_id": payment_id,
            "checkout_url": checkout_url,
            "amount": amount_inr,
            "currency": "INR",
            "plan_name": plan["name"],
            "interval": plan["interval"],
            "duration_days": duration_days,
            "provider": "youpi",
            "mode": "youpi_upi"
        }

    except Exception as e:
        logger.error(f"Failed to initiate YouPI-PG checkout for order {order_id}: {e}")
        tx_record["status"] = "FAILED"
        tx_record["raw_metadata"]["error"] = str(e)
        tx_record["updated_at"] = datetime.now(timezone.utc).isoformat()
        _persist_tx_update(order_id, {
            "status": "FAILED",
            "raw_metadata": tx_record["raw_metadata"],
            "updated_at": tx_record["updated_at"],
        })
        raise


def get_transaction(identifier: str) -> Optional[Dict[str, Any]]:
    """Retrieves transaction record by order_id or gateway_payment_id safely."""
    if not identifier:
        return None
    if identifier in _in_memory_transactions:
        return _in_memory_transactions[identifier]

    for tx in _in_memory_transactions.values():
        if tx.get("order_id") == identifier or tx.get("gateway_payment_id") == identifier:
            return tx

    # Check Supabase using parameterized equality filters (never string-interpolated .or_())
    if supabase:
        for col in ("order_id", "gateway_payment_id"):
            try:
                res = supabase.table("payment_transactions").select("*").eq(col, identifier).limit(1).execute()
                if res.data and len(res.data) > 0:
                    tx = res.data[0]
                    _in_memory_transactions[tx["order_id"]] = tx
                    if tx.get("gateway_payment_id"):
                        _in_memory_transactions[tx["gateway_payment_id"]] = tx
                    return tx
            except Exception:
                pass
    return None


def verify_and_activate_payment(
    payment_id: Optional[str] = None,
    order_id: Optional[str] = None,
    user_id: Optional[str] = None,
    utr_override: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Authoritative server-side payment verification.
    Queries YouPI-PG server, checks transaction status, validates amount/currency/order,
    and idempotently activates subscription if completed.
    Never trusts client-supplied query parameters alone.
    """
    identifier = payment_id or order_id
    if not identifier:
        raise ValueError("Either payment_id or order_id must be provided for verification.")

    tx = None
    if payment_id:
        tx = get_transaction(payment_id)
    if not tx and order_id:
        tx = get_transaction(order_id)

    if not tx and payment_id:
        try:
            g_pay = youpi_adapter.get_payment(payment_id)
            if g_pay and g_pay.get("order_id"):
                tx = get_transaction(g_pay["order_id"])
        except Exception:
            pass

    if not tx:
        raise KeyError(f"Transaction not found for identifier '{identifier}'.")

    # Security check: verify authenticated user ownership when user_id provided
    if user_id is not None and tx.get("user_id") and not is_same_user(tx["user_id"], user_id):
        raise PermissionError("Access denied: Transaction belongs to another user.")

    # Idempotent shortcut: if already verified, return existing confirmed state
    if tx.get("verification_status") == "VERIFIED" and tx.get("status") == "COMPLETED":
        return {
            "verified": True,
            "status": "COMPLETED",
            "order_id": tx["order_id"],
            "payment_id": tx.get("gateway_payment_id"),
            "plan": tx.get("plan_key", "pro"),
            "amount": tx.get("amount"),
            "bank_ref": tx.get("bank_ref"),
            "verified_at": tx.get("verified_at"),
            "message": "Payment verified and subscription is active."
        }

    actual_payment_id = payment_id or tx.get("gateway_payment_id")
    if not actual_payment_id:
        return {
            "verified": False,
            "status": "INITIATED",
            "order_id": tx["order_id"],
            "message": "Payment session not yet initialized with gateway."
        }

    # Query gateway server-to-server
    gateway_data = youpi_adapter.get_payment(actual_payment_id)
    gateway_status = (gateway_data.get("status") or "").upper()

    # If completed: execute full validation and activate subscription
    if gateway_status in ("COMPLETED", "SUCCESS"):
        # 1. Validate Amount
        expected_amount = float(tx["amount"])
        received_amount = float(gateway_data.get("amount") or 0)
        now_iso = datetime.now(timezone.utc).isoformat()
        if received_amount < expected_amount:
            logger.error(f"Amount mismatch for {tx['order_id']}: expected {expected_amount}, got {received_amount}")
            tx["verification_status"] = "REJECTED"
            tx["status"] = "FAILED"
            tx["updated_at"] = now_iso
            _persist_tx_update(tx["order_id"], {"status": "FAILED", "verification_status": "REJECTED", "updated_at": now_iso})
            return {
                "verified": False,
                "status": "FAILED",
                "error": "AMOUNT_MISMATCH",
                "message": f"Payment amount mismatch: expected ₹{expected_amount:.2f}, got ₹{received_amount:.2f}."
            }

        # 2. Validate Currency
        if (gateway_data.get("currency") or "INR").upper() != "INR":
            tx["verification_status"] = "REJECTED"
            tx["status"] = "FAILED"
            tx["updated_at"] = now_iso
            _persist_tx_update(tx["order_id"], {"status": "FAILED", "verification_status": "REJECTED", "updated_at": now_iso})
            return {"verified": False, "status": "FAILED", "error": "CURRENCY_MISMATCH"}

        # 3. Validate Order ID
        if gateway_data.get("order_id") and gateway_data["order_id"] != tx["order_id"]:
            tx["verification_status"] = "REJECTED"
            tx["status"] = "FAILED"
            tx["updated_at"] = now_iso
            _persist_tx_update(tx["order_id"], {"status": "FAILED", "verification_status": "REJECTED", "updated_at": now_iso})
            return {"verified": False, "status": "FAILED", "error": "ORDER_ID_MISMATCH"}

        # 4. Activate Subscription
        now = datetime.now(timezone.utc)
        duration_days = int(tx.get("duration_days", 30))
        end_dt = now + timedelta(days=duration_days)
        bank_ref = utr_override or gateway_data.get("bank_ref") or "UPI-VERIFIED"

        usage_service.set_user_subscription(
            user_id=tx["user_id"],
            plan="pro",
            status="active",
            interval=tx.get("interval", "month"),
            duration_days=duration_days,
            provider="youpi",
            latest_order_id=tx["order_id"],
            latest_payment_id=actual_payment_id,
            amount_paid=expected_amount,
            current_period_start=now,
            current_period_end=end_dt
        )

        # 5. Update transaction record
        tx["status"] = "COMPLETED"
        tx["verification_status"] = "VERIFIED"
        tx["verified_at"] = now.isoformat()
        tx["bank_ref"] = bank_ref
        tx["updated_at"] = now.isoformat()
        _in_memory_transactions[tx["order_id"]] = tx
        _in_memory_transactions[actual_payment_id] = tx

        _persist_tx_update(tx["order_id"], {
            "status": "COMPLETED",
            "verification_status": "VERIFIED",
            "verified_at": tx["verified_at"],
            "bank_ref": bank_ref,
            "updated_at": tx["updated_at"]
        })

        logger.info(f"Payment verified for user {tx['user_id']}. Anvix Pro activated for {duration_days} days.")
        return {
            "verified": True,
            "status": "COMPLETED",
            "order_id": tx["order_id"],
            "payment_id": actual_payment_id,
            "plan": tx.get("plan_key", "pro"),
            "amount": expected_amount,
            "bank_ref": bank_ref,
            "expires_at": end_dt.isoformat(),
            "message": f"Payment successfully verified! Anvix Pro activated until {end_dt.strftime('%b %d, %Y')}."
        }

    # If pending / processing (waiting for UPI observation)
    elif gateway_status in ("INITIATED", "ACTIVE", "PROCESSING", "QUEUED"):
        tx["status"] = gateway_status
        return {
            "verified": False,
            "status": gateway_status,
            "order_id": tx["order_id"],
            "payment_id": actual_payment_id,
            "message": "Payment transfer is processing. Awaiting bank credit confirmation."
        }

    # If failed / expired / cancelled
    else:
        now_iso = datetime.now(timezone.utc).isoformat()
        tx["status"] = gateway_status or "FAILED"
        tx["verification_status"] = "REJECTED"
        tx["updated_at"] = now_iso
        _persist_tx_update(tx["order_id"], {
            "status": tx["status"],
            "verification_status": "REJECTED",
            "updated_at": now_iso,
        })
        return {
            "verified": False,
            "status": tx["status"],
            "order_id": tx["order_id"],
            "payment_id": actual_payment_id,
            "message": f"Payment was not completed (Status: {tx['status']}). Please try again."
        }


def handle_youpi_webhook(
    raw_bytes: bytes,
    signature: str,
    timestamp: Optional[str] = None,
    delivery_id: Optional[str] = None
) -> Dict[str, Any]:
    """
    Ingests and validates YouPI-PG HMAC-signed webhook notifications.
    Enforces signature authenticity, replay protection, and idempotency.
    """
    # 1. Cryptographically verify signature & timestamp before trusting payload
    parsed = youpi_adapter.verify_webhook_signature(
        raw_body_bytes=raw_bytes,
        signature_header=signature,
        timestamp_header=timestamp
    )

    # Prefer signed deliveryId inside verified JSON over unsigned header
    event_id = str(parsed.get("deliveryId") or delivery_id or f"del_{int(time.time() * 1000)}")
    if event_id in _processed_webhook_events:
        logger.info(f"YouPI-PG webhook event {event_id} already processed. Skipping.")
        return {"status": "already_processed", "event_id": event_id}

    if supabase:
        try:
            existing_evt = (
                supabase.table("billing_events")
                .select("id")
                .eq("provider_event_id", event_id)
                .limit(1)
                .execute()
            )
            if existing_evt.data:
                _processed_webhook_events.add(event_id)
                return {"status": "already_processed", "event_id": event_id}
        except Exception:
            pass

    _processed_webhook_events.add(event_id)

    raw_event = str(parsed.get("event") or parsed.get("status") or "payment.event")
    event_norm = raw_event.strip().upper()

    if supabase:
        try:
            supabase.table("billing_events").insert({
                "provider_event_id": event_id,
                "event_type": raw_event,
                "status": "received",
                "received_at": datetime.now(timezone.utc).isoformat()
            }).execute()
        except Exception:
            pass

    payment_id = parsed.get("paymentId") or parsed.get("payment_id")
    order_id = parsed.get("orderId") or parsed.get("order_id")
    utr = parsed.get("utr") or parsed.get("bankRef")

    if event_norm in ("SUCCESS", "COMPLETED", "PAYMENT.COMPLETED", "PAYMENT.SUCCESS") and (payment_id or order_id):
        try:
            result = verify_and_activate_payment(
                payment_id=payment_id,
                order_id=order_id,
                utr_override=utr or None,
            )
            return {"status": "processed", "result": result}
        except KeyError:
            return {"status": "ignored", "event": raw_event, "reason": "transaction_not_found"}

    elif event_norm in ("FAILED", "EXPIRED", "CANCELLED", "PAYMENT.FAILED", "PAYMENT.EXPIRED") and (payment_id or order_id):
        tx = get_transaction(payment_id or order_id)
        if tx:
            terminal = "EXPIRED" if "EXPIRED" in event_norm else ("CANCELLED" if "CANCELLED" in event_norm else "FAILED")
            now_iso = datetime.now(timezone.utc).isoformat()
            tx["status"] = terminal
            tx["verification_status"] = "REJECTED"
            tx["updated_at"] = now_iso
            _persist_tx_update(tx["order_id"], {
                "status": terminal,
                "verification_status": "REJECTED",
                "updated_at": now_iso,
            })
        return {"status": "processed", "event": raw_event}

    return {"status": "ignored", "event": raw_event}


def get_user_payment_history(user_id: str) -> List[Dict[str, Any]]:
    """Returns chronologically ordered list of payment attempts for user."""
    history = []
    seen_orders = set()
    for tx in _in_memory_transactions.values():
        if is_same_user(tx.get("user_id"), user_id) and tx["order_id"] not in seen_orders:
            seen_orders.add(tx["order_id"])
            history.append(tx)

    norm_uid = normalize_user_id(user_id)
    if supabase and norm_uid:
        try:
            res = supabase.table("payment_transactions").select("*").eq("user_id", norm_uid).order("created_at", desc=True).limit(50).execute()
            if res.data:
                for row in res.data:
                    if row["order_id"] not in seen_orders:
                        seen_orders.add(row["order_id"])
                        history.append(row)
        except Exception:
            pass

    history.sort(key=lambda x: x.get("created_at", ""), reverse=True)
    return history


def create_customer_portal_session(user_id: str, return_url: Optional[str] = None) -> Dict[str, Any]:
    """Redirects user to local Anvix subscription management."""
    r_url = _validate_return_url(return_url, f"{settings.frontend_url.rstrip('/')}/billing")
    return {
        "portal_url": r_url,
        "message": "Subscription management is integrated directly in Anvix Billing."
    }
