"""Normalized AI provider error taxonomy for Anvix's Dual-AI Router."""
from typing import Optional


class AIErrorCode:
    API_KEY_MISSING = "API_KEY_MISSING"
    INVALID_API_KEY = "INVALID_API_KEY"
    RATE_LIMITED = "RATE_LIMITED"
    QUOTA_EXHAUSTED = "QUOTA_EXHAUSTED"
    API_TIMEOUT = "API_TIMEOUT"
    MODEL_UNAVAILABLE = "MODEL_UNAVAILABLE"
    PROVIDER_UNAVAILABLE = "PROVIDER_UNAVAILABLE"


class AIProviderError(RuntimeError):
    """Normalized exception raised by AI provider adapters and the central router."""

    def __init__(
        self,
        message: str,
        *,
        provider: str,
        model: str = "",
        code: str = AIErrorCode.PROVIDER_UNAVAILABLE,
        status_code: Optional[int] = None,
        retryable: bool = False,
        retry_after: Optional[float] = None,
    ):
        super().__init__(message)
        self.message = message
        self.provider = provider
        self.model = model
        self.code = code
        self.status_code = status_code
        self.retryable = retryable
        self.retry_after = retry_after

    def to_dict(self) -> dict:
        return {
            "error": self.code,
            "message": self.message,
            "provider": self.provider,
            "model": self.model,
            "status_code": self.status_code,
            "retryable": self.retryable,
            "retry_after": self.retry_after,
        }
