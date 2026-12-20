import base64
import hmac
import hashlib
import io
import json
import pytest
from fastapi.testclient import TestClient
from main import app
from conftest import auth_headers

client = TestClient(app)


def test_document_upload_resilience():
    sample_content = b"Operating Systems Deadlock conditions: Mutual exclusion, hold and wait, no preemption, circular wait."
    files = {"file": ("OS_Test.txt", io.BytesIO(sample_content), "text/plain")}
    data = {"subject": "OS"}

    upload_res = client.post("/api/docs/upload", files=files, data=data, headers=auth_headers("qa-student-01"))
    assert upload_res.status_code == 200
    res_data = upload_res.json()
    assert res_data["success"] is True
    doc_id = res_data["document"]["id"]
    assert doc_id is not None
    assert res_data["document"]["chunk_count"] >= 1

    # Summary access with matching JWT identity
    sum_res = client.post(
        "/api/docs/summarize",
        json={"doc_id": doc_id, "length": "balanced", "provider": "auto"},
        headers=auth_headers("qa-student-01"),
    )
    assert sum_res.status_code == 200
    assert "summary" in sum_res.json()

    # Unauthorized user access rejection
    unauth_sum = client.post(
        "/api/docs/summarize",
        json={"doc_id": doc_id, "length": "balanced", "provider": "auto"},
        headers=auth_headers("attacker-student"),
    )
    assert unauth_sum.status_code == 403


def test_auth_login_password_bypass_regression():
    # Attempt to log in to existing user with wrong password while providing their user id
    login_res = client.post("/api/user/login", json={
        "email": "deep@anvix.ai",
        "password": "wrong-password-attempt",
        "id": "052d8a9b-6057-5d07-82e4-15adf1dc02b7"
    })
    assert login_res.status_code == 401
    assert "Invalid email or password" in login_res.json()["detail"]

    # Attempt to create an arbitrary account on /login using unverified req.id
    spoof_res = client.post("/api/user/login", json={
        "email": "new-victim@anvix.ai",
        "password": "anything123",
        "id": "052d8a9b-6057-5d07-82e4-15adf1dc02b7"
    })
    assert spoof_res.status_code == 401


def test_memory_clear_scoping_regression():
    h_alpha = auth_headers("user-alpha", "alpha@anvix.ai")
    h_beta = auth_headers("user-beta", "beta@anvix.ai")

    client.post("/api/memory/add", json={"topic": "Compilers", "content": "Lexical analysis produces tokens."}, headers=h_alpha)
    client.post("/api/memory/add", json={"topic": "Networks", "content": "TCP uses three-way handshake."}, headers=h_beta)

    # Unauthenticated clear attempt must fail
    res_unauth = client.delete("/api/memory/")
    assert res_unauth.status_code == 401

    # User 1 clears their memories
    res_user1 = client.delete("/api/memory/", headers=h_alpha)
    assert res_user1.status_code == 200
    assert res_user1.json()["status"] == "cleared"

    # User 2's memory must still exist intact
    list_user2 = client.get("/api/memory/list", headers=h_beta)
    assert list_user2.status_code == 200
    assert list_user2.json()["count"] >= 1
    assert "createdAt" in list_user2.json()["memories"][0]


def test_scenario_ownership_regression():
    h_alice = auth_headers("student-alice")
    h_eve = auth_headers("attacker-eve")

    create_res = client.post(
        "/api/scenario/create",
        json={"title": "Database Crash Recovery", "difficulty": "Hard"},
        headers=h_alice,
    )
    assert create_res.status_code == 200
    scenario_id = create_res.json()["id"]

    # Attacker cannot read or delete Alice's scenario
    assert client.get(f"/api/scenario/{scenario_id}", headers=h_eve).status_code == 403
    assert client.delete(f"/api/scenario/{scenario_id}", headers=h_eve).status_code == 403

    # Alice can delete her own scenario
    del_alice = client.delete(f"/api/scenario/{scenario_id}", headers=h_alice)
    assert del_alice.status_code == 200


def test_whiteboard_ownership_regression():
    h_charlie = auth_headers("student-charlie")
    h_dave = auth_headers("attacker-dave")

    save_res = client.post(
        "/api/whiteboard/save",
        json={
            "title": "Logic Gate Schematic",
            "canvas_data": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        },
        headers=h_charlie,
    )
    assert save_res.status_code == 200
    wb_id = save_res.json()["id"]

    assert client.delete(f"/api/whiteboard/{wb_id}", headers=h_dave).status_code == 403
    assert client.delete(f"/api/whiteboard/{wb_id}", headers=h_charlie).status_code == 200


def test_evaluate_diagnostic_user_id_regression():
    h_eva = auth_headers("student-eva")
    eval_res = client.post(
        "/api/evaluate/run",
        json={"topic": "Cache Coherence", "num_questions": 3},
        headers=h_eva,
    )
    assert eval_res.status_code == 200

    hist_res = client.get("/api/evaluate/history", headers=h_eva)
    assert hist_res.status_code == 200
    assert hist_res.json()["count"] >= 1
    assert any(h["topic"] == "Cache Coherence" for h in hist_res.json()["history"])


def test_jwt_tampered_and_anon_key_forged_rejected():
    from app.middleware.auth import decode_token
    from app.config import settings

    tampered_token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhdHRhY2tlciIsImVtYWlsIjoidmljdGltQGFudml4LmFpIn0.invalid_signature_here"
    assert not decode_token(tampered_token)

    # Forged token signed with public supabase_anon_key must also be rejected
    anon_key = settings.supabase_anon_key or "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.public_anon_key_payload_0123456789"
    hdr = base64.urlsafe_b64encode(json.dumps({"alg": "HS256", "typ": "JWT"}).encode()).decode().rstrip("=")
    bdy = base64.urlsafe_b64encode(json.dumps({"sub": "victim-uuid", "exp": 9999999999}).encode()).decode().rstrip("=")
    sig = base64.urlsafe_b64encode(hmac.new(anon_key.encode(), f"{hdr}.{bdy}".encode(), hashlib.sha256).digest()).decode().rstrip("=")
    forged_anon_jwt = f"{hdr}.{bdy}.{sig}"
    assert not decode_token(forged_anon_jwt)

    # Both tampered and spoofed X-User-Id without valid JWT must return 401
    assert client.get("/api/billing/status", headers={"Authorization": f"Bearer {tampered_token}"}).status_code == 401
    assert client.get("/api/billing/status", headers={"X-User-Id": "victim-uuid"}).status_code == 401


def test_docs_idor_anonymous_rejected():
    content = b"Confidential exam notes for student-private."
    files = {"file": ("private_notes.txt", io.BytesIO(content), "text/plain")}
    upload_res = client.post("/api/docs/upload", files=files, data={"subject": "CS"}, headers=auth_headers("student-private"))
    doc_id = upload_res.json()["document"]["id"]

    # Unauthenticated caller must be rejected with 401
    assert client.get(f"/api/docs/{doc_id}").status_code == 401
    assert client.delete(f"/api/docs/{doc_id}").status_code == 401


def test_signup_duplicate_email_rejected():
    res = client.post("/api/user/signup", json={
        "email": "deep@anvix.ai",
        "password": "somepassword123",
        "name": "Attacker Impersonator"
    })
    assert res.status_code in (400, 409)
    assert "already exists" in res.json()["detail"].lower()


def test_exam_readiness_prd_scoring():
    from app.engines import learning_twin
    learning_twin.record_learning_signal(
        user_id="test-scoring-student",
        topic="Dynamic Programming",
        activity_type="quiz",
        score=90.0,
        subject="Algorithms"
    )

    overview = learning_twin.get_learner_overview("test-scoring-student")
    assert overview["has_data"] is True
    readiness = overview["exam_readiness"]
    assert "score_pct" in readiness
    assert readiness["confidence_band"] in ("Highly Ready", "Ready", "Partially Ready", "Not Ready")
    assert "components" in readiness
    assert "topic_mastery_pct" in readiness["components"]
    assert "recent_practice_pct" in readiness["components"]
    assert "consistency_pct" in readiness["components"]


def test_memory_revision_schedule_endpoint():
    res = client.get("/api/memory/revision-schedule", headers=auth_headers("test-scoring-student"))
    assert res.status_code == 200
    data = res.json()
    assert "due_today" in data
    assert "overdue" in data
    assert "due_this_week" in data
    assert "mastered" in data


def test_billing_dev_endpoints_production_guard(monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "production")
    h = auth_headers("test-user")
    sim_res = client.post("/api/billing/dev-simulate-pro", json={"plan": "pro"}, headers=h)
    assert sim_res.status_code == 403

    toggle_res = client.post("/api/billing/toggle-plan", json={"is_pro": True}, headers=h)
    assert toggle_res.status_code == 403


def test_whiteboard_teach_and_ocr_review(monkeypatch):
    from app.services import ai_gateway

    def fake_teach_ai(messages, **kwargs):
        user_msg = messages[-1]["content"].lower()
        if "cpu" in user_msg:
            payload = {
                "detected_topic": "CPU Architecture",
                "title": "CPU Architecture Block Diagram",
                "diagram_type": "architecture",
                "spoken_explanation": "The CPU coordinates registers, ALU, and Control Unit.",
                "steps": [
                    {"step_number": 1, "title": "Fetch", "explanation": "Control Unit fetches instructions."},
                    {"step_number": 2, "title": "Execute", "explanation": "ALU executes arithmetic logic."},
                ],
                "groups": [],
                "nodes": [
                    {"id": "cu", "type": "box", "label": "Control Unit", "x": 80, "y": 140, "width": 175, "height": 68, "color": "#7B5CF0"},
                    {"id": "alu", "type": "box", "label": "ALU (Arithmetic Logic Unit)", "x": 360, "y": 140, "width": 200, "height": 68, "color": "#ffc53d"},
                    {"id": "reg", "type": "box", "label": "Registers", "x": 660, "y": 140, "width": 160, "height": 68, "color": "#2fb27a"},
                ],
                "edges": [
                    {"id": "e1", "source": "cu", "target": "alu", "label": "control"},
                    {"id": "e2", "source": "alu", "target": "reg", "label": "store"},
                ],
            }
        else:
            payload = {
                "detected_topic": "Quadratic Parabola",
                "title": "Quadratic Parabola Graph",
                "diagram_type": "technical",
                "spoken_explanation": "Vertex at (2, -1) opens upward with roots at x=1 and x=3.",
                "steps": [
                    {"step_number": 1, "title": "Vertex", "formula": "x = -b / 2a = 2", "explanation": "Find symmetry axis."},
                ],
                "groups": [],
                "nodes": [
                    {"id": "eq", "type": "pill", "label": "y = x^2 - 4x + 3", "x": 80, "y": 140, "width": 180, "height": 60, "color": "#7B5CF0"},
                    {"id": "vtx", "type": "box", "label": "Vertex (2, -1)", "x": 360, "y": 140, "width": 175, "height": 68, "color": "#ffc53d"},
                    {"id": "roots", "type": "box", "label": "Roots x = 1, 3", "x": 620, "y": 140, "width": 175, "height": 68, "color": "#2fb27a"},
                ],
                "edges": [
                    {"id": "e1", "source": "eq", "target": "vtx", "label": "complete square"},
                    {"id": "e2", "source": "vtx", "target": "roots", "label": "solve y=0"},
                ],
            }
        return {
            "content": json.dumps(payload),
            "provider": "gemini",
            "model": "gemini-3.5-flash-lite",
            "fallback_used": False,
            "cached": False,
        }

    monkeypatch.setattr(ai_gateway, "chat_completion_with_meta", fake_teach_ai)

    h = auth_headers("wb-teach-student")
    teach_res = client.post(
        "/api/whiteboard/teach",
        json={"prompt": "Plot quadratic parabola y = x^2 - 4x + 3", "depth": "new"},
        headers=h,
    )
    assert teach_res.status_code == 200
    body = teach_res.json()
    assert body["success"] is True
    lesson = body["lesson"]
    assert len(lesson["steps"]) >= 1
    assert len(lesson["nodes"]) >= 3
    assert len(lesson["draw_commands"]) >= 3

    review_res = client.post(
        "/api/whiteboard/review",
        json={
            "image_base64": "data:image/png;base64,iVBORw0KGgo=",
            "cropped_image_base64": "data:image/png;base64,iVBORw0KGgo=",
            "region_hint": "Circled step 2",
            "mode": "ocr",
            "depth": "revision",
        },
        headers=h,
    )
    assert review_res.status_code == 200
    assert review_res.json()["success"] is True

    cpu_res = client.post(
        "/api/whiteboard/teach",
        json={"prompt": "draw cpu architecture diagram", "depth": "normal"},
        headers=h,
    )
    assert cpu_res.status_code == 200
    cpu_lesson = cpu_res.json()["lesson"]
    assert any(
        cmd.get("type") == "text" and "ALU" in (cmd.get("text") or "")
        for cmd in cpu_lesson.get("draw_commands", [])
    )


def test_user_byok_api_keys_isolation():
    assert client.get("/api/user/api-keys").status_code == 401

    h_a = auth_headers("byok-user-a")
    h_b = auth_headers("byok-user-b")

    bad_url = client.put(
        "/api/user/api-keys",
        json={"custom_base_url": "http://169.254.169.254/latest"},
        headers=h_a,
    )
    assert bad_url.status_code == 400

    save_res = client.put(
        "/api/user/api-keys",
        json={
            "preferred_provider": "custom",
            "groq_api_key": "gsk_secret_alpha_9999",
            "custom_base_url": "https://openrouter.ai/api/v1",
            "custom_api_key": "or_key_user_a_4321",
            "custom_model": "google/gemini-2.0-flash-001",
        },
        headers=h_a,
    )
    assert save_res.status_code == 200
    cfg_a = save_res.json()["config"]
    assert cfg_a["groq_configured"] is True
    assert cfg_a["groq_preview"] == "gsk_••••9999"
    assert "alpha" not in str(cfg_a)
    assert cfg_a["custom_preview"] == "or_k••••4321"
    assert cfg_a["preferred_provider"] == "custom"

    # Isolation: User B must not see User A's keys
    get_b = client.get("/api/user/api-keys", headers=h_b)
    assert get_b.status_code == 200
    cfg_b = get_b.json()
    assert cfg_b["using_custom_keys"] is False
    assert cfg_b["groq_preview"] == ""

    del_a = client.delete("/api/user/api-keys", headers=h_a)
    assert del_a.status_code == 200
    assert del_a.json()["config"]["using_custom_keys"] is False


def test_supabase_es256_jwks_and_http_user_verification(monkeypatch):
    import jwt as pyjwt
    from cryptography.hazmat.primitives.asymmetric import ec
    import app.middleware.auth as mw_auth

    priv_key = ec.generate_private_key(ec.SECP256R1())
    pub_jwk = json.loads(pyjwt.algorithms.ECAlgorithm.to_jwk(priv_key.public_key()))
    pub_jwk["kid"] = "test-es256-kid"
    pub_jwk["alg"] = "ES256"
    pub_jwk["use"] = "sig"

    expected_iss = f"{mw_auth._get_supabase_base_url()}/auth/v1"
    valid_es256 = pyjwt.encode(
        {
            "sub": "11111111-1111-4111-8111-111111111111",
            "email": "oauth@anvix.ai",
            "iss": expected_iss,
            "aud": "authenticated",
            "exp": 9999999999,
        },
        priv_key,
        algorithm="ES256",
        headers={"kid": "test-es256-kid"},
    )

    other_key = ec.generate_private_key(ec.SECP256R1())
    forged_es256 = pyjwt.encode(
        {
            "sub": "11111111-1111-4111-8111-111111111111",
            "email": "oauth@anvix.ai",
            "iss": expected_iss,
            "exp": 9999999999,
        },
        other_key,
        algorithm="ES256",
        headers={"kid": "test-es256-kid"},
    )

    monkeypatch.setattr(mw_auth, "_fetch_jwks", lambda base_url, force_refresh=False: [pub_jwk])
    monkeypatch.setattr(mw_auth, "_verify_via_supabase", lambda token: None)

    decoded = mw_auth.decode_token(valid_es256)
    assert decoded is not None
    assert decoded["sub"] == "11111111-1111-4111-8111-111111111111"
    assert decoded["email"] == "oauth@anvix.ai"
    assert mw_auth.decode_token(forged_es256) is None

    # Protected endpoint accepts the verified ES256 Supabase token even with supabase SDK = None
    me_res = client.get("/api/user/me", headers={"Authorization": f"Bearer {valid_es256}"})
    assert me_res.status_code == 200
    assert me_res.json()["email"] == "oauth@anvix.ai"

    # Also verify HTTP /auth/v1/user fallback when supabase SDK client is None
    monkeypatch.undo()
    mw_auth._SUPABASE_TOKEN_CACHE.clear()

    class _FakeResp:
        def __init__(self, status_code: int, body: dict):
            self.status_code = status_code
            self._body = body

        def json(self):
            return self._body

    monkeypatch.setattr(mw_auth, "supabase", None)
    monkeypatch.setattr(mw_auth, "_get_supabase_api_key", lambda: "anon-key-test")
    monkeypatch.setattr(
        mw_auth.httpx,
        "get",
        lambda url, headers=None, timeout=5.0: _FakeResp(
            200,
            {"id": "22222222-2222-4222-8222-222222222222", "email": "http@anvix.ai", "user_metadata": {"name": "HttpUser"}},
        ),
    )
    sb_user = mw_auth._verify_via_supabase("sb-opaque-hs256-token")
    assert sb_user is not None
    assert sb_user["sub"] == "22222222-2222-4222-8222-222222222222"
    assert sb_user["email"] == "http@anvix.ai"


def test_youtube_ip_block_and_manual_transcript_fallback(monkeypatch):
    from youtube_transcript_api import IpBlocked
    import app.engines.youtube_engine as yt_engine

    class _BlockedApi:
        def fetch(self, video_id, languages=None):
            raise IpBlocked(video_id)

    monkeypatch.setattr(yt_engine, "_build_transcript_api", lambda: _BlockedApi())
    monkeypatch.setattr(
        yt_engine,
        "inspect_youtube_video_status",
        lambda vid: {"status": "ok", "title": "Operating Systems Lecture 1"},
    )
    h = auth_headers("yt-student-1", "yt1@anvix.ai")

    blocked_res = client.post(
        "/api/docs/youtube",
        json={"url": "https://www.youtube.com/watch?v=r59HdtdfBQs"},
        headers=h,
    )
    assert blocked_res.status_code == 400
    detail = blocked_res.json()["detail"]
    assert "YOUTUBE_IP_BLOCKED" in detail
    assert "jdepoix" not in detail

    # Manual pasted transcript succeeds cleanly without hitting YouTube fetch
    monkeypatch.setattr(yt_engine, "_fetch_oembed_title", lambda vid: "Operating Systems Lecture 1")
    monkeypatch.setattr(
        yt_engine.ai_gateway,
        "analyze_youtube_transcript",
        lambda transcript, video_title, video_id, provider="auto", target_language="English": {
            "title": video_title,
            "overview": "Process scheduling and context switching explained.",
            "key_concepts": [{"title": "Context Switch", "explanation": "Saving PCB state."}],
            "timestamp_notes": [],
            "study_summary": "Summary of OS scheduling.",
            "important_questions": [{"question": "What is a PCB?", "answer": "Process Control Block."}],
            "revision_anchors": ["PCB"],
        },
    )
    manual_res = client.post(
        "/api/docs/youtube",
        json={
            "url": "https://www.youtube.com/watch?v=r59HdtdfBQs",
            "transcript_text": "Today we learn operating system process scheduling, PCB, and context switching across CPU cores.",
        },
        headers=h,
    )
    assert manual_res.status_code == 200
    body = manual_res.json()
    assert body["success"] is True
    assert body["title"] == "Operating Systems Lecture 1"
    assert body["doc_id"]


def test_youtube_link_only_auto_fallback_via_gemini_byok(monkeypatch):
    from youtube_transcript_api import IpBlocked
    import app.engines.youtube_engine as yt_engine

    class _BlockedApi:
        def fetch(self, video_id, languages=None):
            raise IpBlocked(video_id)

    monkeypatch.setattr(yt_engine, "_build_transcript_api", lambda: _BlockedApi())
    monkeypatch.setattr(
        yt_engine,
        "inspect_youtube_video_status",
        lambda vid: {"status": "ok", "title": "CN Computer Networks"},
    )

    captured = {}

    def _fake_gemini_yt(youtube_url, video_title="YouTube Lecture", video_id="", model=None, target_language="English"):
        captured["key"] = yt_engine.ai_gateway.get_gemini_key()
        captured["url"] = youtube_url
        return {
            "title": video_title,
            "overview": "TCP/IP and OSI layers covered cleanly.",
            "key_concepts": ["OSI Model", "TCP"],
            "timestamp_notes": [{"point": "Transport", "detail": "TCP vs UDP"}],
            "study_summary": "Complete networking lecture notes.",
            "important_questions": [{"question": "Compare TCP and UDP", "answer": "Reliable vs fast."}],
            "revision_anchors": ["7 Layers"],
        }

    monkeypatch.setattr(yt_engine.ai_gateway, "analyze_youtube_url_via_gemini", _fake_gemini_yt)

    h_gemini = auth_headers("yt-gemini-user", "ytgem@anvix.ai")
    save_gem = client.put(
        "/api/user/api-keys",
        json={"gemini_api_key": "AIzaTestKeyForYouTube1234", "gemini_model": "gemini-2.5-flash"},
        headers=h_gemini,
    )
    assert save_gem.status_code == 200
    assert save_gem.json()["config"]["gemini_configured"] is True
    assert save_gem.json()["config"]["gemini_preview"] == "AIza••••1234"

    # Link-only request (NO transcript_text!) succeeds via user's Gemini key even when YouTube blocks server IP
    res = client.post(
        "/api/docs/youtube",
        json={"url": "https://youtu.be/PRp5Y543LN0"},
        headers=h_gemini,
    )
    assert res.status_code == 200
    data = res.json()
    assert data["success"] is True
    assert data["title"] == "CN Computer Networks"
    assert data["transcript_extracted"] is False
    assert data["transcript_source"] == "gemini_video_url"
    assert captured["key"] == "AIzaTestKeyForYouTube1234"
    assert captured["url"] == "https://www.youtube.com/watch?v=PRp5Y543LN0"

    client.delete("/api/user/api-keys", headers=h_gemini)


def test_universal_web_url_translation_and_ssrf_guard(monkeypatch):
    import app.engines.youtube_engine as yt_engine

    h = auth_headers("web-student-1", "web1@anvix.ai")

    # 1. SSRF guard must block private/loopback/cloud-metadata URLs
    for bad_url in (
        "http://127.0.0.1:8000/health",
        "http://localhost:3000",
        "http://169.254.169.254/latest/meta-data/",
    ):
        bad_res = client.post("/api/docs/url", json={"url": bad_url}, headers=h)
        assert bad_res.status_code == 400
        assert "INVALID_URL" in bad_res.json()["detail"]

    # 2. Valid public web URL extracts content and translates into target_language
    monkeypatch.setattr(
        yt_engine,
        "_fetch_web_url_content",
        lambda url: {
            "success": True,
            "url": "https://example.org/ai-notes",
            "title": "Les Bases de l'IA",
            "full_text": "L'intelligence artificielle transforme l'education moderne et l'apprentissage adaptatif.",
            "word_count": 11,
        },
    )
    monkeypatch.setattr(
        yt_engine.ai_gateway,
        "analyze_web_url_content",
        lambda text, page_title, source_url, provider="auto", target_language="English": {
            "title": "Basics of AI (Translated)",
            "detected_language": "French",
            "translated_to": target_language,
            "overview": "Artificial intelligence transforms modern education and adaptive learning.",
            "key_concepts": ["Adaptive Learning", "AI"],
            "timestamp_notes": [{"point": "Overview", "detail": "Explains AI impact on learning."}],
            "study_summary": "Complete translated notes on AI in education.",
            "important_questions": [{"question": "How does AI help learning?", "answer": "Adaptive personalization."}],
            "revision_anchors": ["AI personalizes learning"],
        },
    )

    ok_res = client.post(
        "/api/docs/url",
        json={"url": "https://example.org/ai-notes", "target_language": "English"},
        headers=h,
    )
    assert ok_res.status_code == 200
    body = ok_res.json()
    assert body["success"] is True
    assert body["source_type"] == "web"
    assert body["detected_language"] == "French"
    assert body["translated_to"] == "English"
    assert body["title"] == "Basics of AI (Translated)"
    assert body["doc_id"]


def test_youtube_error_taxonomy_proxy_and_captions_api(monkeypatch):
    from requests import Timeout as RequestsTimeout
    from youtube_transcript_api import IpBlocked, TranscriptsDisabled, AgeRestricted, VideoUnavailable
    import app.engines.youtube_engine as yt_engine

    h = auth_headers("yt-audit-user", "ytaudit@anvix.ai")
    monkeypatch.setattr(yt_engine.ai_gateway, "get_gemini_key", lambda: "")

    # 1. WebshareProxyConfig selection from environment variables
    monkeypatch.setenv("WEBSHARE_PROXY_USERNAME", "ws_user")
    monkeypatch.setenv("WEBSHARE_PROXY_PASSWORD", "ws_pass")
    monkeypatch.setenv("WEBSHARE_PROXY_LOCATIONS", "us,in")
    assert yt_engine._get_proxy_config_mode() == "webshare"
    api_instance = yt_engine._build_transcript_api()
    assert hasattr(api_instance, "fetch") and hasattr(api_instance, "list")
    monkeypatch.delenv("WEBSHARE_PROXY_USERNAME")
    monkeypatch.delenv("WEBSHARE_PROXY_PASSWORD")
    monkeypatch.delenv("WEBSHARE_PROXY_LOCATIONS")

    # 2. All 6 required error codes verified honestly
    monkeypatch.setattr(yt_engine, "inspect_youtube_video_status", lambda vid: {"status": "ok", "title": "Test Video"})

    class _RaiseApi:
        def __init__(self, exc_factory):
            self._exc_factory = exc_factory

        def fetch(self, video_id, languages=None):
            raise self._exc_factory(video_id)

    for exc_factory, expected_status, expected_code in (
        (lambda vid: IpBlocked(vid), 400, "YOUTUBE_IP_BLOCKED"),
        (lambda vid: TranscriptsDisabled(vid), 400, "TRANSCRIPT_UNAVAILABLE"),
        (lambda vid: AgeRestricted(vid), 400, "VIDEO_PRIVATE"),
        (lambda vid: VideoUnavailable(vid), 404, "VIDEO_NOT_FOUND"),
        (lambda vid: RequestsTimeout("timed out"), 504, "API_TIMEOUT"),
    ):
        monkeypatch.setattr(yt_engine, "_build_transcript_api", lambda ef=exc_factory: _RaiseApi(ef))
        r = client.post("/api/docs/youtube", json={"url": "https://youtu.be/dQw4w9WgXcQ"}, headers=h)
        assert r.status_code == expected_status, f"{expected_code}: got {r.status_code} {r.text}"
        assert expected_code in r.json()["detail"]

    # Private / deleted video status from YouTube Data API v3 inspector
    monkeypatch.setattr(
        yt_engine,
        "inspect_youtube_video_status",
        lambda vid: {"status": "private", "code": "VIDEO_PRIVATE", "error": "Private video."},
    )
    r_priv = client.post("/api/docs/youtube", json={"url": "https://youtu.be/dQw4w9WgXcQ"}, headers=h)
    assert r_priv.status_code == 400
    assert "VIDEO_PRIVATE" in r_priv.json()["detail"]

    # API_KEY_MISSING when transcript exists cleanly but no AI key is configured
    monkeypatch.setattr(yt_engine, "inspect_youtube_video_status", lambda vid: {"status": "ok", "title": "OS Lecture"})
    monkeypatch.setattr(yt_engine.ai_gateway, "is_available", lambda: False)
    r_nokey = client.post(
        "/api/docs/youtube",
        json={
            "url": "https://youtu.be/dQw4w9WgXcQ",
            "transcript_text": "Operating systems manage CPU scheduling, virtual memory, and disk synchronization.",
        },
        headers=h,
    )
    assert r_nokey.status_code == 503
    assert "API_KEY_MISSING" in r_nokey.json()["detail"]

    # 3. Authorized YouTube Captions API v3 extraction path (without AI fake fallback)
    monkeypatch.setattr(yt_engine.ai_gateway, "is_available", lambda: True)
    monkeypatch.setattr(
        yt_engine.ai_gateway,
        "analyze_youtube_transcript",
        lambda transcript, video_title, video_id, provider="auto", target_language="English": {
            "title": video_title,
            "overview": "Captions API overview.",
            "key_concepts": ["Captions"],
            "timestamp_notes": [],
            "study_summary": transcript,
            "important_questions": [],
            "revision_anchors": [],
        },
    )

    class _MockHttpResp:
        def __init__(self, status_code: int, json_data=None, text: str = ""):
            self.status_code = status_code
            self._json = json_data or {}
            self.text = text

        def json(self):
            return self._json

    def _fake_httpx_get(url, params=None, headers=None, timeout=5.0):
        if url.endswith("/youtube/v3/captions"):
            return _MockHttpResp(200, {"items": [{"id": "cap-1", "snippet": {"language": "en"}}]})
        if "/youtube/v3/captions/cap-1" in url:
            return _MockHttpResp(200, text="1\n00:00:00,000 --> 00:00:03,000\nAuthorized caption line one.\n")
        return _MockHttpResp(404)

    monkeypatch.setattr(yt_engine.httpx, "get", _fake_httpx_get)
    r_cap = client.post(
        "/api/docs/youtube",
        json={"url": "https://youtu.be/dQw4w9WgXcQ", "youtube_oauth_token": "ya29.test-oauth"},
        headers=h,
    )
    assert r_cap.status_code == 200
    cap_body = r_cap.json()
    assert cap_body["transcript_extracted"] is True
    assert cap_body["transcript_source"] == "youtube_captions_api"
    assert "Authorized caption line one." in cap_body["study_summary"]




