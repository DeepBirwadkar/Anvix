"""
YouPI-PG Gateway Adapter for Anvix.
Secure server-side adapter isolating YouPI-PG payment gateway integration from ANVIX subscription logic.
Adheres strictly to YouPI-PG's documented API schemas, HMAC verification, and idempotency guarantees.
"""
import hmac
import hashlib
import json
import logging
import time
from typing import Dict, Any, Optional
from urllib.parse import urlparse
import httpx

from app.config import settings

logger = logging.getLogger("anvix.youpi")

# Allowed checkout URL hosts to prevent open redirects (CWE-601)
ALLOWED_CHECKOUT_HOSTS = {
    "localhost",
    "127.0.0.1",
    "checkout.example.com",
    "youpi.local"
}


class YoupiPaymentAdapter:
    """
    Server-side adapter for communicating with YouPI-PG payment gateway.
    Handles payment creation, status verification, and HMAC webhook signature checks.
    """

    def __init__(
        self,
        api_url: Optional[str] = None,
        merchant_id: Optional[str] = None,
        merchant_key: Optional[str] = None,
        webhook_secret: Optional[str] = None,
        checkout_base_url: Optional[str] = None,
    ):
        self.api_url = (api_url or settings.youpi_api_url or "http://localhost:6100").rstrip("/")
        self.merchant_id = merchant_id or settings.youpi_merchant_id
        self.merchant_key = merchant_key or settings.youpi_merchant_key
        self.webhook_secret = webhook_secret or settings.youpi_webhook_secret or self.merchant_key
        self.checkout_base_url = (checkout_base_url or settings.youpi_checkout_base_url or "http://localhost:7000").rstrip("/")

    def validate_checkout_url(self, checkout_url: str) -> bool:
        """Ensures returned checkoutUrl points to a trusted local or configured host."""
        if not checkout_url:
            return False
        try:
            parsed = urlparse(checkout_url)
            if parsed.scheme not in ("http", "https"):
                return False
            hostname = parsed.hostname or ""
            if hostname in ALLOWED_CHECKOUT_HOSTS:
                return True
            # Also allow configured domain hostname if present
            cfg_host = urlparse(self.checkout_base_url).hostname
            if cfg_host and hostname == cfg_host:
                return True
            return False
        except Exception:
            return False

    def create_payment(
        self,
        order_id: str,
        amount_inr: float,
        return_url: str,
        customer_info: Optional[Dict[str, Any]] = None,
        metadata: Optional[Dict[str, Any]] = None,
        idempotency_key: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Creates a payment session on YouPI-PG gateway.
        Returns paymentId, checkoutUrl, and initial status.
        """
        endpoint = f"{self.api_url}/api/v1/payments"
        headers = {
            "Content-Type": "application/json",
            "X-Merchant-Id": self.merchant_id,
            "X-Merchant-Key": self.merchant_key,
        }
        if idempotency_key:
            headers["Idempotency-Key"] = idempotency_key

        payload = {
            "orderId": order_id,
            "amount": f"{amount_inr:.2f}",
            "currency": "INR",
            "returnUrl": return_url,
            "metadata": metadata or {}
        }
        if customer_info:
            payload["customer"] = customer_info

        try:
            with httpx.Client(timeout=10.0) as client:
                res = client.post(endpoint, json=payload, headers=headers)
                if res.status_code >= 400:
                    logger.error(f"YouPI-PG create_payment error [HTTP {res.status_code}]: {res.text}")
                    raise RuntimeError(f"Payment gateway error ({res.status_code}): {res.text}")

                data = res.json()
                checkout_url = data.get("checkoutUrl")

                # Validate checkoutUrl destination
                if not self.validate_checkout_url(checkout_url):
                    logger.warning(f"YouPI-PG returned untrusted checkoutUrl: {checkout_url}. Replacing with configured base.")
                    payment_id = data.get("paymentId")
                    checkout_url = f"{self.checkout_base_url}/checkout/{payment_id}"

                return {
                    "payment_id": data.get("paymentId"),
                    "order_id": data.get("orderId"),
                    "amount": data.get("amount"),
                    "currency": data.get("currency", "INR"),
                    "status": data.get("status", "INITIATED"),
                    "checkout_url": checkout_url,
                    "expires_at": data.get("expiresAt")
                }
        except httpx.ConnectError as ce:
            logger.error(f"YouPI-PG connection failed: {ce}")
            raise ConnectionError(f"YouPI-PG Gateway is currently unreachable at {self.api_url}.")
        except Exception as e:
            logger.error(f"Failed to initiate YouPI-PG payment: {e}")
            raise

    def get_payment(self, payment_id: str) -> Dict[str, Any]:
        """
        Retrieves real-time payment status from YouPI-PG server.
        Server-to-server query authenticated with merchant ID and key.
        """
        endpoint = f"{self.api_url}/api/v1/payments/{payment_id}"
        headers = {
            "X-Merchant-Id": self.merchant_id,
            "X-Merchant-Key": self.merchant_key,
        }

        try:
            with httpx.Client(timeout=10.0) as client:
                res = client.get(endpoint, headers=headers)
                if res.status_code == 404:
                    raise KeyError(f"Payment ID '{payment_id}' not found on gateway.")
                if res.status_code >= 400:
                    raise RuntimeError(f"YouPI-PG query error ({res.status_code}): {res.text}")

                data = res.json()
                return {
                    "payment_id": data.get("paymentId"),
                    "order_id": data.get("orderId"),
                    "amount": data.get("amount"),
                    "amount_paise": data.get("amountPaise"),
                    "currency": data.get("currency", "INR"),
                    "status": data.get("status"),  # INITIATED, ACTIVE, PROCESSING, SUCCESS/COMPLETED, FAILED, EXPIRED
                    "bank_ref": data.get("bankRef") or data.get("utr"),  # UTR
                    "paid_at": data.get("paidAt") or data.get("completedAt"),
                    "metadata": data.get("metadata", {}),
                }
        except httpx.ConnectError as ce:
            logger.error(f"YouPI-PG connection failed: {ce}")
            raise ConnectionError(f"YouPI-PG Gateway is currently unreachable at {self.api_url}.")
        except Exception as e:
            logger.error(f"Failed to query YouPI-PG payment '{payment_id}': {e}")
            raise

    def verify_webhook_signature(
        self,
        raw_body_bytes: bytes,
        signature_header: Optional[str],
        timestamp_header: Optional[str] = None,
        tolerance_ms: int = 300000  # 5 minutes
    ) -> Dict[str, Any]:
        """
        Validates HMAC-SHA256 signature on raw webhook payload and enforces timestamp freshness.
        Supports both raw-body and timestamped-body formats.
        """
        if not self.webhook_secret:
            raise ValueError("Gateway webhook_secret is not configured on server.")

        if not signature_header or not signature_header.startswith("sha256="):
            raise ValueError("Missing or malformed X-Gateway-Signature header. Expected 'sha256=...'.")

        expected_sig = signature_header.split("sha256=", 1)[1].strip()
        secret_bytes = self.webhook_secret.encode("utf-8")

        # 1. Verify HMAC BEFORE parsing or trusting payload contents
        mac1 = hmac.new(secret_bytes, raw_body_bytes, hashlib.sha256).hexdigest()
        matched = hmac.compare_digest(mac1, expected_sig)

        if not matched and timestamp_header:
            ts_payload = f"{timestamp_header}.".encode("utf-8") + raw_body_bytes
            mac2 = hmac.new(secret_bytes, ts_payload, hashlib.sha256).hexdigest()
            matched = hmac.compare_digest(mac2, expected_sig)

        if not matched:
            raise ValueError("Webhook HMAC-SHA256 signature verification failed. Untrusted payload rejected.")

        try:
            parsed = json.loads(raw_body_bytes.decode("utf-8"))
        except Exception as e:
            raise ValueError(f"Malformed JSON payload in verified webhook: {e}")

        # 2. Enforce timestamp freshness (from header or signed payload)
        ts_source = timestamp_header or parsed.get("timestamp")
        if ts_source is None:
            raise ValueError("Missing webhook timestamp for replay protection.")

        try:
            ts_num = int(ts_source)
        except (ValueError, TypeError):
            raise ValueError("Invalid X-Gateway-Timestamp header format.")

        # Normalize seconds vs milliseconds
        if ts_num < 10_000_000_000:
            ts_num *= 1000

        now_ms = int(time.time() * 1000)
        if abs(now_ms - ts_num) > tolerance_ms:
            raise ValueError(f"Webhook timestamp outside accepted tolerance window ({tolerance_ms}ms).")

        if timestamp_header and parsed.get("timestamp") is not None:
            try:
                body_ts = int(parsed["timestamp"])
                if body_ts < 10_000_000_000:
                    body_ts *= 1000
                if abs(body_ts - ts_num) > 5000:
                    raise ValueError("Webhook header timestamp does not match signed payload timestamp.")
            except (ValueError, TypeError) as exc:
                if "does not match" in str(exc):
                    raise
                raise ValueError("Invalid timestamp in webhook payload.")

        return parsed

    def check_health(self) -> bool:
        """Verifies whether YouPI-PG payment API is reachable."""
        try:
            with httpx.Client(timeout=3.0) as client:
                res = client.get(f"{self.api_url}/health")
                return res.status_code == 200
        except Exception:
            return False


# Singleton instance initialized with app settings
youpi_adapter = YoupiPaymentAdapter()
