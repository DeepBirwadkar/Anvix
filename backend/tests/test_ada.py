import pytest
from fastapi.testclient import TestClient
from main import app
from conftest import auth_headers

client = TestClient(app)
_HEADERS = auth_headers("test-student-birwadkar", "birwadkar@anvix.ai")


def test_ada_voice_chat_general():
    response = client.post(
        "/api/chat/ada",
        json={
            "message": "Explain Newton's third law of motion simply",
            "language": "en"
        },
        headers=_HEADERS,
    )
    assert response.status_code == 200
    data = response.json()
    assert "reply" in data
    assert len(data["reply"]) > 0
    assert "session_id" in data
    assert data["language"] == "en"


def test_ada_navigation_command():
    response = client.post(
        "/api/chat/ada",
        json={"message": "Please open the study workspace"},
        headers=_HEADERS,
    )
    assert response.status_code == 200
    data = response.json()
    assert data["command"] is not None
    assert data["command"]["type"] == "navigate"
    assert data["command"]["target"] == "/study"


def test_ada_study_action_command():
    response = client.post(
        "/api/chat/ada",
        json={
            "message": "Summarize this document for me",
            "material_title": "Database Management Systems",
            "material_content": "A database management system is software designed to store, retrieve and run queries on data."
        },
        headers=_HEADERS,
    )
    assert response.status_code == 200
    data = response.json()
    assert data["command"] is not None
    assert data["command"]["type"] == "summarize"
    assert data["has_context"] is True
