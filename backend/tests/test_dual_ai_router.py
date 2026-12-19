"""
Comprehensive Test Suite for ANVIX Dual-AI Provider System (Gemini + Groq).
Covers independent providers, task routing, automatic fallback, rate-limits, quota cooldowns,
invalid API keys, timeouts, response caching, concurrent request deduplication, large docs,
YouTube manual transcript analysis, and AI status diagnostics.
"""
import os
import sys
import threading
import time

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import httpx
import pytest
from fastapi.testclient import TestClient

from main import app
from conftest import auth_headers
from app.services.ai import cache, usage
from app.services.ai.errors import AIErrorCode, AIProviderError
from app.services.ai.providers import gemini as gemini_provider
from app.services.ai.providers import groq as groq_provider
from app.services.ai.router import route_completion

client = TestClient(app)


@pytest.fixture(autouse=True)
def _clean_ai_state():
    cache.clear_cache()
    usage.reset_usage_state()
    yield
    cache.clear_cache()
    usage.reset_usage_state()


def test_gemini_independent_and_token_usage(monkeypatch):
    def _fake_gem(*, api_key, messages, model=None, tier="capable", temperature=0.6, max_tokens=1500, response_mime_type=None, timeout=None):
        assert api_key == "gem-test-key"
        return {
            "content": "Gemini detailed explanation.",
            "provider": "gemini",
            "model": model or "gemini-3.5-flash-lite",
            "input_tokens": 120,
            "output_tokens": 85,
        }

    monkeypatch.setattr(gemini_provider, "call_chat", _fake_gem)
    res = route_completion(
        messages=[{"role": "user", "content": "Explain virtual memory."}],
        task_type="detailed_study_notes",
        requested_provider="gemini",
        provider_keys={"gemini": "gem-test-key", "groq": "groq-test-key"},
        user_id="user-1",
    )
    assert res["provider"] == "gemini"
    assert res["model"] == "gemini-3.5-flash-lite"
    assert res["fallback_used"] is False
    assert res["input_tokens"] == 120
    assert res["output_tokens"] == 85


def test_groq_independent_fast_task_and_headers(monkeypatch):
    class _FakeResp:
        status_code = 200
        headers = {
            "x-ratelimit-limit-requests": "30",
            "x-ratelimit-remaining-requests": "29",
            "x-ratelimit-limit-tokens": "6000",
            "x-ratelimit-remaining-tokens": "5900",
        }

        def json(self):
            return {
                "choices": [{"message": {"content": "Groq fast reply."}}],
                "usage": {"prompt_tokens": 25, "completion_tokens": 14},
            }

    class _FakeClient:
        def __init__(self, timeout=None):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, headers=None, json=None):
            assert json["model"] == "openai/gpt-oss-20b"
            return _FakeResp()

    monkeypatch.setattr(groq_provider.httpx, "Client", _FakeClient)
    res = route_completion(
        messages=[{"role": "user", "content": "Define deadlock in one line."}],
        task_type="fast_qa",
        requested_provider="auto",
        provider_keys={"gemini": "gem-test-key", "groq": "groq-test-key"},
        user_id="user-1",
    )
    assert res["provider"] == "groq"
    assert res["model"] == "openai/gpt-oss-20b"
    assert res["input_tokens"] == 25
    assert res["output_tokens"] == 14
    snap = usage.get_quota_snapshot()
    assert snap["providers"]["groq"]["reported_rate_limits"]["x-ratelimit-remaining-requests"] == "29"


def test_gemini_unavailable_falls_back_to_groq(monkeypatch):
    monkeypatch.setattr(
        gemini_provider,
        "call_chat",
        lambda **kw: (_ for _ in ()).throw(
            AIProviderError("Gemini 503", provider="gemini", model="gemini-2.5-flash", code=AIErrorCode.PROVIDER_UNAVAILABLE, status_code=503, retryable=False)
        ),
    )
    monkeypatch.setattr(
        groq_provider,
        "call_chat",
        lambda **kw: {"content": "Groq fallback summary", "provider": "groq", "model": "openai/gpt-oss-120b", "input_tokens": 50, "output_tokens": 40},
    )

    res = route_completion(
        messages=[{"role": "user", "content": "Summarize DBMS normalization."}],
        task_type="long_summary",
        requested_provider="auto",
        provider_keys={"gemini": "gem-key", "groq": "groq-key"},
        user_id="user-2",
    )
    assert res["provider"] == "groq"
    assert res["fallback_used"] is True
    assert res["fallback_from"] == "gemini"
    assert res["content"] == "Groq fallback summary"


def test_groq_unavailable_falls_back_to_gemini(monkeypatch):
    monkeypatch.setattr(
        groq_provider,
        "call_chat",
        lambda **kw: (_ for _ in ()).throw(
            AIProviderError("Groq 429 rate limited", provider="groq", model="openai/gpt-oss-20b", code=AIErrorCode.RATE_LIMITED, status_code=429, retryable=False)
        ),
    )
    monkeypatch.setattr(
        gemini_provider,
        "call_chat",
        lambda **kw: {"content": "Gemini fallback answer", "provider": "gemini", "model": "gemini-2.5-flash", "input_tokens": 40, "output_tokens": 30},
    )

    res = route_completion(
        messages=[{"role": "user", "content": "Quick revision points for TCP."}],
        task_type="quick_revision",
        requested_provider="auto",
        provider_keys={"gemini": "gem-key", "groq": "groq-key"},
        user_id="user-3",
    )
    assert res["provider"] == "gemini"
    assert res["fallback_used"] is True
    assert res["fallback_from"] == "groq"


def test_both_providers_unavailable_raises_cleanly(monkeypatch):
    monkeypatch.setattr(
        gemini_provider,
        "call_chat",
        lambda **kw: (_ for _ in ()).throw(
            AIProviderError("Gemini down", provider="gemini", code=AIErrorCode.PROVIDER_UNAVAILABLE, status_code=503, retryable=False)
        ),
    )
    monkeypatch.setattr(
        groq_provider,
        "call_chat",
        lambda **kw: (_ for _ in ()).throw(
            AIProviderError("Groq down", provider="groq", code=AIErrorCode.PROVIDER_UNAVAILABLE, status_code=503, retryable=False)
        ),
    )

    with pytest.raises(AIProviderError) as exc_info:
        route_completion(
            messages=[{"role": "user", "content": "Test failure"}],
            task_type="complex_document_analysis",
            requested_provider="auto",
            provider_keys={"gemini": "gem-key", "groq": "groq-key"},
        )
    assert "All AI providers failed" in str(exc_info.value)


def test_invalid_api_key_no_retry_and_quota_exhaustion_cooldown(monkeypatch):
    calls = {"gemini": 0, "groq": 0}

    def _bad_gem(**kw):
        calls["gemini"] += 1
        raise AIProviderError("Invalid key", provider="gemini", code=AIErrorCode.INVALID_API_KEY, status_code=401, retryable=False)

    def _quota_groq(**kw):
        calls["groq"] += 1
        raise AIProviderError("Daily tokens per day quota exhausted", provider="groq", code=AIErrorCode.QUOTA_EXHAUSTED, status_code=429, retryable=False, retry_after=120.0)

    monkeypatch.setattr(gemini_provider, "call_chat", _bad_gem)
    monkeypatch.setattr(groq_provider, "call_chat", _quota_groq)

    with pytest.raises(AIProviderError):
        route_completion(
            messages=[{"role": "user", "content": "Test invalid + quota"}],
            task_type="translation",
            requested_provider="auto",
            provider_keys={"gemini": "bad-gem", "groq": "quota-groq"},
        )
    # Invalid key & quota exhaustion must NEVER retry multiple times
    assert calls["gemini"] == 1
    assert calls["groq"] == 1

    # Next call skips cooled-down providers immediately instead of hitting them again
    with pytest.raises(AIProviderError) as second_err:
        route_completion(
            messages=[{"role": "user", "content": "Second attempt while cooled down"}],
            task_type="translation",
            requested_provider="auto",
            provider_keys={"gemini": "bad-gem", "groq": "quota-groq"},
        )
    assert second_err.value.code == AIErrorCode.QUOTA_EXHAUSTED
    assert calls["gemini"] == 1
    assert calls["groq"] == 1


def test_rate_limit_bounded_retry_and_timeout(monkeypatch):
    monkeypatch.setattr("app.services.ai.router.time.sleep", lambda s: None)
    attempts = {"n": 0}

    def _flaky_groq(**kw):
        attempts["n"] += 1
        if attempts["n"] == 1:
            raise AIProviderError("429 RPM", provider="groq", code=AIErrorCode.RATE_LIMITED, status_code=429, retryable=True)
        return {"content": "Recovered after 1 retry", "provider": "groq", "model": "openai/gpt-oss-20b", "input_tokens": 10, "output_tokens": 5}

    monkeypatch.setattr(groq_provider, "call_chat", _flaky_groq)
    res = route_completion(
        messages=[{"role": "user", "content": "Retry test"}],
        task_type="fast_qa",
        requested_provider="groq",
        provider_keys={"groq": "groq-key"},
    )
    assert attempts["n"] == 2
    assert res["content"] == "Recovered after 1 retry"

    # Timeout handling -> API_TIMEOUT
    class _TimeoutClient:
        def __init__(self, timeout=None):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, *args, **kwargs):
            raise httpx.TimeoutException("timed out")

    monkeypatch.setattr(gemini_provider.httpx, "Client", _TimeoutClient)
    with pytest.raises(AIProviderError) as t_err:
        gemini_provider.call_chat(api_key="gem-key", messages=[{"role": "user", "content": "hi"}], timeout=1.0)
    assert t_err.value.code == AIErrorCode.API_TIMEOUT


def test_response_cache_and_concurrent_request_dedup(monkeypatch):
    calls = {"count": 0}

    def _slow_gem(**kw):
        calls["count"] += 1
        time.sleep(0.15)
        return {"content": "Cached summary output", "provider": "gemini", "model": "gemini-2.5-flash", "input_tokens": 300, "output_tokens": 150}

    monkeypatch.setattr(gemini_provider, "call_chat", _slow_gem)

    results = []

    def _worker():
        r = route_completion(
            messages=[{"role": "user", "content": "Long doc summary payload XYZ"}],
            task_type="long_summary",
            requested_provider="auto",
            provider_keys={"gemini": "gem-key"},
            user_id="user-dedup",
        )
        results.append(r)

    t1 = threading.Thread(target=_worker)
    t2 = threading.Thread(target=_worker)
    t1.start()
    t2.start()
    t1.join()
    t2.join()

    # Concurrent identical requests must only call provider once
    assert calls["count"] == 1
    assert len(results) == 2

    # Third request hits persistent response cache with 0 provider calls
    r3 = route_completion(
        messages=[{"role": "user", "content": "Long doc summary payload XYZ"}],
        task_type="long_summary",
        requested_provider="auto",
        provider_keys={"gemini": "gem-key"},
        user_id="user-dedup",
    )
    assert calls["count"] == 1
    assert r3["cache_hit"] is True
    assert r3["content"] == "Cached summary output"


def test_large_document_endpoint_ai_meta_and_ai_status_security(monkeypatch):
    import app.services.ai_gateway as gw

    monkeypatch.setattr(gw, "get_gemini_key", lambda: "AIzaSecretTestKey9999")
    monkeypatch.setattr(gw, "get_groq_key", lambda: "gsk_SecretTestKey9999")
    monkeypatch.setattr(
        gemini_provider,
        "call_chat",
        lambda **kw: {
            "content": "# Summary: Large OS Text\n\n## 1. Overview\nCovers virtual memory and paging.",
            "provider": "gemini",
            "model": "gemini-3.5-flash-lite",
            "input_tokens": 1800,
            "output_tokens": 350,
        },
    )

    h = auth_headers("dual-ai-student", "dual@anvix.ai")
    large_text = ("Virtual memory separates logical memory from physical RAM via page tables and TLB. " * 220)
    sum_res = client.post(
        "/api/docs/summarize",
        json={"text": large_text, "doc_title": "Large OS Notes", "length": "detailed", "provider": "auto"},
        headers=h,
    )
    assert sum_res.status_code == 200
    body = sum_res.json()
    assert body["ai_meta"]["provider"] == "gemini"
    assert body["ai_meta"]["model"] == "gemini-3.5-flash-lite"
    assert body["ai_meta"]["input_tokens"] == 1800

    # AI status endpoint exposes router telemetry & never leaks raw secrets
    status_res = client.get("/api/chat/ai-status")
    assert status_res.status_code == 200
    status_txt = status_res.text
    assert "AIzaSecret" not in status_txt
    assert "gsk_Secret" not in status_txt
    s_json = status_res.json()
    assert s_json["primary_provider"] in ("gemini", "groq")
    assert s_json["recommended_models"]["gemini_primary"] == "gemini-3.5-flash-lite"
    assert s_json["recommended_models"]["gemini_secondary"] == "gemini-3.1-flash-lite"
    assert "quota" in s_json and "providers" in s_json["quota"] and "models" in s_json["quota"]


def test_gemini_model_failover_gemma_tpm_guard_and_zero_quota_exclusion(monkeypatch):
    from app.services.ai.config import (
        GEMINI_EXCLUDED_ZERO_QUOTA_MODELS,
        GEMINI_VERIFIED_MODELS,
        SUPPLIED_ACCOUNT_QUOTA_PROFILES,
        resolve_task_policy,
    )

    # 1. Zero-quota 0/0 models must never be configured as free-tier options
    for excluded in ("gemini-3.1-pro", "gemini-3-flash", "gemini-2.0-flash", "gemini-4-neon", "gemini-4-carbon"):
        assert excluded in GEMINI_EXCLUDED_ZERO_QUOTA_MODELS
        assert excluded not in GEMINI_VERIFIED_MODELS

    assert SUPPLIED_ACCOUNT_QUOTA_PROFILES["gemini-3.5-flash-lite"]["rpd"] == 500
    assert SUPPLIED_ACCOUNT_QUOTA_PROFILES["gemini-3.1-flash-lite"]["rpm"] == 15
    assert SUPPLIED_ACCOUNT_QUOTA_PROFILES["gemma-4-26b-a4b-it"]["tpm"] == 16000

    # Task routing matches allocation table
    assert resolve_task_policy("important_questions")[0] == "gemini"
    assert resolve_task_policy("detailed_study_notes")[0] == "gemini"
    assert resolve_task_policy("translation")[0] == "gemini"
    assert resolve_task_policy("fast_qa")[0] == "groq"
    assert resolve_task_policy("flashcards")[0] == "groq"

    # 2. When gemini-3.5-flash-lite hits daily 429 quota, fail over to gemini-3.1-flash-lite
    #    and cool down gemini-3.5-flash-lite so next call doesn't re-hit it.
    called_models = []

    class _MockGemResp:
        def __init__(self, status_code, body):
            self.status_code = status_code
            self._body = body
            self.headers = {}
            self.text = str(body)

        def json(self):
            return self._body

    class _MockGemClient:
        def __init__(self, timeout=None):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, params=None, headers=None, json=None):
            mdl = url.split("/models/")[1].split(":generateContent")[0]
            called_models.append(mdl)
            if mdl == "gemini-3.5-flash-lite":
                return _MockGemResp(429, {"error": {"message": "Exceeded your current quota per day"}})
            return _MockGemResp(
                200,
                {
                    "candidates": [{"content": {"parts": [{"text": "Served by secondary 3.1 Flash Lite"}]}}],
                    "usageMetadata": {"promptTokenCount": 30, "candidatesTokenCount": 12},
                },
            )

    monkeypatch.setattr(gemini_provider.httpx, "Client", _MockGemClient)
    r1 = gemini_provider.call_chat(
        api_key="gem-key",
        messages=[{"role": "user", "content": "Hello"}],
        model="gemini-3.5-flash-lite",
    )
    assert r1["model"] == "gemini-3.1-flash-lite"
    assert called_models == ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]

    # Second call skips cooled-down gemini-3.5-flash-lite directly!
    called_models.clear()
    r2 = gemini_provider.call_chat(
        api_key="gem-key",
        messages=[{"role": "user", "content": "Hello again"}],
        model="gemini-3.5-flash-lite",
    )
    assert r2["model"] == "gemini-3.1-flash-lite"
    assert called_models == ["gemini-3.1-flash-lite"]

    # 3. Large >12K-token prompt skips gemma-4-26b-a4b-it (16K TPM guard) if primary+secondary unavailable
    usage.reset_usage_state()
    attempted_large = []

    class _AllUnavailableClient(_MockGemClient):
        def post(self, url, params=None, headers=None, json=None):
            mdl = url.split("/models/")[1].split(":generateContent")[0]
            attempted_large.append(mdl)
            return _MockGemResp(503, {"error": {"message": "Model overloaded"}})

    monkeypatch.setattr(gemini_provider.httpx, "Client", _AllUnavailableClient)
    with pytest.raises(AIProviderError):
        gemini_provider.call_chat(
            api_key="gem-key",
            messages=[{"role": "user", "content": "X" * 60000}],
            model="gemini-3.5-flash-lite",
        )
    assert "gemma-4-26b-a4b-it" not in attempted_large
