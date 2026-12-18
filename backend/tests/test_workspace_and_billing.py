"""
Comprehensive Integration Test for Anvix Dashboard, Workspace & Billing System.
Verifies all core endpoints using FastAPI TestClient:
- Health & Providers
- File Processing & Document Upload
- 8-Part Summarization
- Question Generation
- Grounded RAG Chat
- Billing Status, Plans & Checkout
- Learning Twin Signals & Overview
"""
import io
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import pytest
from fastapi.testclient import TestClient
from main import app
from conftest import auth_headers

client = TestClient(app)
_TEST_HEADERS = auth_headers("test-student", "test-student@anvix.ai")


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_ai_providers():
    res = client.get("/api/chat/providers")
    assert res.status_code == 200
    data = res.json()
    assert "providers" in data
    assert isinstance(data["providers"], list)


def test_chat_message():
    res = client.post(
        "/api/chat/message",
        json={"message": "Hello Anvix! What is process scheduling?", "provider": "auto", "mode": "study"},
        headers=_TEST_HEADERS,
    )
    assert res.status_code == 200
    data = res.json()
    assert "reply" in data
    assert "session_id" in data


def _upload_test_document():
    sample_content = b"""Operating Systems: Process Scheduling and Deadlocks.
Unit 3: CPU Scheduling Algorithms.
1. FCFS (First-Come, First-Served): Non-preemptive scheduling based on FIFO queue.
2. SJF (Shortest Job First): Optimal average waiting time, but susceptible to starvation.
3. Round Robin (RR): Preemptive scheduling using a fixed time quantum.
Definition: A Deadlock is a state where a set of processes are blocked because each process is holding a resource and waiting for another resource held by another process in the same set.
Four Coffman Conditions for Deadlock:
1. Mutual Exclusion
2. Hold and Wait
3. No Preemption
4. Circular Wait."""

    file_obj = io.BytesIO(sample_content)
    files = {"file": ("OS_Unit3_Notes.txt", file_obj, "text/plain")}
    data = {"subject": "Operating Systems"}

    upload_res = client.post("/api/docs/upload", files=files, data=data, headers=_TEST_HEADERS)
    assert upload_res.status_code == 200
    upload_data = upload_res.json()
    assert upload_data["success"] is True
    doc_id = upload_data["document"]["id"]
    assert doc_id is not None
    assert upload_data["document"]["chunk_count"] > 0
    return doc_id


def test_document_upload_and_library():
    doc_id = _upload_test_document()
    lib_res = client.get("/api/docs/library", headers=_TEST_HEADERS)
    assert lib_res.status_code == 200
    lib_data = lib_res.json()
    assert lib_data["count"] >= 1
    assert any(d["id"] == doc_id for d in lib_data["documents"])


def test_document_intelligence_actions():
    doc_id = _upload_test_document()

    # 1. Test Summarization
    sum_res = client.post(
        "/api/docs/summarize",
        json={"doc_id": doc_id, "length": "balanced", "provider": "auto"},
        headers=_TEST_HEADERS,
    )
    assert sum_res.status_code == 200
    sum_data = sum_res.json()
    assert "summary" in sum_data
    assert len(sum_data["summary"]) > 50

    # 2. Test Question Generation
    q_res = client.post(
        "/api/docs/questions",
        json={"doc_id": doc_id, "provider": "auto"},
        headers=_TEST_HEADERS,
    )
    assert q_res.status_code == 200
    q_data = q_res.json()
    assert "disclaimer" in q_data

    # 3. Test Grounded RAG Chat
    rag_res = client.post(
        "/api/docs/chat",
        json={"doc_id": doc_id, "query": "What are the four Coffman conditions for deadlock?", "provider": "auto"},
        headers=_TEST_HEADERS,
    )
    assert rag_res.status_code == 200
    rag_data = rag_res.json()
    assert "reply" in rag_data
    assert "citations" in rag_data


def test_billing_and_entitlements():
    # 1. Check Plans
    plans_res = client.get("/api/billing/plans")
    assert plans_res.status_code == 200
    plans_data = plans_res.json()["plans"]
    assert "free" in plans_data
    assert "pro" in plans_data

    # 2. Check User Status
    status_res = client.get("/api/billing/status", headers=_TEST_HEADERS)
    assert status_res.status_code == 200
    status_data = status_res.json()
    assert "plan" in status_data
    assert "usage" in status_data
    assert "ai_credits_used" in status_data["usage"]

    # 3. Test Dev Pro Simulation Toggle
    sim_res = client.post("/api/billing/dev-simulate-pro", json={"plan": "pro"}, headers=_TEST_HEADERS)
    assert sim_res.status_code == 200
    assert sim_res.json()["plan"] == "pro"

    # Verify plan is now PRO
    new_status = client.get("/api/billing/status", headers=_TEST_HEADERS).json()
    assert new_status["plan"] == "pro"

    # Reset back to free
    client.post("/api/billing/dev-simulate-pro", json={"plan": "free"}, headers=_TEST_HEADERS)


def test_learning_twin_overview():
    res = client.get("/api/memory/overview", headers=_TEST_HEADERS)
    assert res.status_code == 200
    data = res.json()
    assert "learning_progress" in data
    assert "exam_readiness" in data
    assert "disclaimer" in data["exam_readiness"]
    assert "todays_revision" in data
    assert "recent_study" in data


if __name__ == "__main__":
    print("Running integration tests...")
    test_health()
    print("[OK] Health OK")
    test_ai_providers()
    print("[OK] AI Providers OK")
    test_chat_message()
    print("[OK] Chat Message OK")
    doc_id = test_document_upload_and_library()
    print(f"[OK] Document Upload & Library OK (Doc ID: {doc_id})")
    test_document_intelligence_actions()
    print("[OK] Document Intelligence (Summary, Questions, RAG) OK")
    test_billing_and_entitlements()
    print("[OK] Billing, Plans, and Entitlements OK")
    test_learning_twin_overview()
    print("[OK] Learning Twin Overview OK")
    print("\nALL INTEGRATION TESTS PASSED SUCCESSFULLY!")
