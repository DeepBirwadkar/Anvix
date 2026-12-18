import atexit
import os
import shutil
import sys
import tempfile

# Ensure backend root is on sys.path
backend_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if backend_root not in sys.path:
    sys.path.insert(0, backend_root)

# Isolate all test cache and user data into a temporary directory BEFORE importing app.*
_TEST_TMP_DIR = tempfile.mkdtemp(prefix="anvix_pytest_")
os.environ["ANVIX_CACHE_DIR"] = os.path.join(_TEST_TMP_DIR, "cache")
os.environ["ANVIX_DATA_DIR"] = os.path.join(_TEST_TMP_DIR, "data")
os.environ.setdefault("ENVIRONMENT", "development")
os.environ.setdefault("YOUPI_MERCHANT_ID", "00000000-0000-0000-0000-000000000001")
os.environ.setdefault("YOUPI_MERCHANT_KEY", "test-youpi-merchant-key-0123456789abcdef")
os.environ.setdefault("YOUPI_WEBHOOK_SECRET", "test-youpi-webhook-secret-0123456789abcdef")

atexit.register(lambda: shutil.rmtree(_TEST_TMP_DIR, ignore_errors=True))

import pytest
from app import database as _app_database
from app.api.user import create_access_token

# Prevent unit/regression tests from mutating live remote Supabase
_app_database.supabase = None


def auth_headers(user_id: str, email: str = "test@anvix.ai") -> dict[str, str]:
    """Issues a valid signed Bearer JWT header for test requests."""
    token = create_access_token(user_id, email)
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(autouse=True)
def _disable_live_supabase(monkeypatch):
    """Ensure every module imported after database keeps supabase=None during tests."""
    import app.api.billing as api_billing
    import app.api.chat as api_chat
    import app.api.docs as api_docs
    import app.api.evaluate as api_evaluate
    import app.api.ocr as api_ocr
    import app.api.scenario as api_scenario
    import app.api.user as api_user
    import app.middleware.auth as mw_auth
    import app.services.billing as svc_billing
    import app.services.usage_service as svc_usage

    for mod in (
        _app_database,
        api_chat,
        api_docs,
        api_evaluate,
        api_ocr,
        api_scenario,
        api_user,
        mw_auth,
        svc_billing,
        svc_usage,
    ):
        if hasattr(mod, "supabase"):
            monkeypatch.setattr(mod, "supabase", None)
    yield
