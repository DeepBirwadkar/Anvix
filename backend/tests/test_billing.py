"""Real unit tests for Billing & Plan Entitlement Logic."""
import pytest
from app.services.plan_config import PLAN_TIERS, PRO_ONLY_FEATURES
from app.services import usage_service

def test_plan_tiers_configuration():
    assert "free" in PLAN_TIERS
    assert "pro" in PLAN_TIERS
    assert PLAN_TIERS["free"]["limits"]["ai_credits_monthly"] < PLAN_TIERS["pro"]["limits"]["ai_credits_monthly"]
    assert "multi_file_compare" in PRO_ONLY_FEATURES

def test_usage_tracking_initial_state():
    usage = usage_service.get_usage_record("test-student-unique-123")
    assert usage["ai_credits_used"] == 0
    assert usage["file_uploads"] == 0
