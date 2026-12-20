import json
import pytest
from fastapi.testclient import TestClient

from main import app
from conftest import auth_headers
from app.engines.whiteboard_diagram import parse_and_validate_diagram_json
from app.services.ai.errors import AIProviderError

client = TestClient(app)


def test_diagram_schema_sanitizes_white_text_and_resolves_overlaps():
    raw = json.dumps(
        {
            "detected_topic": "Neural Network",
            "title": "Neural Network Layers",
            "diagram_type": "ai_system",
            "spoken_explanation": "Input passes through hidden layers to output.",
            "nodes": [
                {"id": "n1", "type": "rect", "label": "Input Layer", "x": 100, "y": 100, "color": "#ffffff"},
                {"id": "n2", "type": "box", "label": "Hidden Layer", "x": 105, "y": 105, "color": "#FAFAFA"},
                {"id": "n3", "type": "circle", "label": "Output"},
            ],
            "edges": [
                {"id": "e1", "source": "n1", "target": "n2", "label": "weights"},
                {"id": "e2", "source": "n2", "target": "n3", "label": "softmax"},
                {"id": "bad", "source": "n1", "target": "missing_node"},
            ],
        }
    )

    validated = parse_and_validate_diagram_json(raw, "Neural Network")
    assert len(validated["nodes"]) == 3
    # Orphan edge pointing to missing_node must be pruned
    assert len(validated["edges"]) == 2
    # Near-white colors must be darkened so text is visible on cream canvas
    for node in validated["nodes"]:
        assert node["color"].lower() not in ("#ffffff", "#fafafa")
    # Overlapping coordinates must be spread apart cleanly via auto-layout
    positions = {(round(n["x"]), round(n["y"])) for n in validated["nodes"]}
    assert len(positions) == 3
    # No draw_commands should carry white text
    for cmd in validated["draw_commands"]:
        assert (cmd.get("color") or "").lower() != "#ffffff"


def test_diagram_schema_extracts_fenced_json_and_lifts_legacy_commands():
    raw_fenced = """Here is the structured diagram:
```json
{
  "title": "Legacy Block Lift",
  "diagram_type": "flowchart",
  "draw_commands": [
    {"type": "rect", "x": 80, "y": 120, "width": 160, "height": 64, "text": "Start", "color": "#7B5CF0"},
    {"type": "rect", "x": 320, "y": 120, "width": 160, "height": 64, "text": "End", "color": "#2fb27a"},
    {"type": "arrow", "x1": 240, "y1": 152, "x2": 320, "y2": 152, "text": "next"}
  ]
}
```"""
    validated = parse_and_validate_diagram_json(raw_fenced, "Legacy Block Lift")
    assert len(validated["nodes"]) == 2
    assert len(validated["edges"]) == 1
    assert validated["nodes"][0]["label"] == "Start"
    assert validated["nodes"][1]["label"] == "End"

    with pytest.raises(ValueError):
        parse_and_validate_diagram_json("not valid json at all", "Broken")


@pytest.mark.parametrize(
    "prompt,expected_type",
    [
        ("Create an AI model system diagram", "ai_system"),
        ("Explain how machine learning works using a flowchart", "flowchart"),
        ("Create a mind map of operating systems", "mindmap"),
        ("Draw a website architecture diagram", "architecture"),
        ("Create a database management system diagram", "database"),
    ],
)
def test_whiteboard_teach_five_core_diagram_types(monkeypatch, prompt, expected_type):
    from app.services import ai_gateway

    def fake_ai(messages, **kwargs):
        payload = {
            "detected_topic": prompt,
            "title": prompt,
            "diagram_type": expected_type,
            "spoken_explanation": f"Diagram generated for {prompt}.",
            "steps": [
                {"step_number": 1, "title": "Core Flow", "explanation": "Primary components connected."}
            ],
            "groups": [
                {"id": "g1", "label": "Core Layer", "x": 40, "y": 90, "width": 700, "height": 220, "color": "#7B5CF0"}
            ],
            "nodes": [
                {"id": "n1", "type": "pill", "label": "Stage 1 Input", "x": 80, "y": 150, "width": 175, "height": 68, "color": "#7B5CF0"},
                {"id": "n2", "type": "box", "label": "Stage 2 Engine", "x": 340, "y": 150, "width": 175, "height": 68, "color": "#ffc53d"},
                {"id": "n3", "type": "database", "label": "Stage 3 Store", "x": 600, "y": 150, "width": 175, "height": 68, "color": "#2fb27a"},
            ],
            "edges": [
                {"id": "e1", "source": "n1", "target": "n2", "label": "process"},
                {"id": "e2", "source": "n2", "target": "n3", "label": "persist"},
            ],
        }
        return {
            "content": json.dumps(payload),
            "provider": "gemini",
            "model": "gemini-3.5-flash-lite",
            "fallback_used": False,
            "cached": False,
        }

    monkeypatch.setattr(ai_gateway, "chat_completion_with_meta", fake_ai)

    res = client.post(
        "/api/whiteboard/teach",
        json={"prompt": prompt, "depth": "normal"},
        headers=auth_headers("wb-suite-user"),
    )
    assert res.status_code == 200
    data = res.json()
    assert data["success"] is True
    assert data["ai_meta"]["provider"] == "gemini"
    lesson = data["lesson"]
    assert lesson["diagram_type"] == expected_type
    assert len(lesson["nodes"]) == 3
    assert len(lesson["edges"]) == 2
    assert len(lesson["draw_commands"]) >= 5


def test_whiteboard_teach_never_returns_fake_diagram_on_ai_failures(monkeypatch):
    from app.services import ai_gateway
    from app.services.ai.errors import AIErrorCode

    def fail_missing_key(messages, **kwargs):
        raise AIProviderError(
            "No AI provider key is configured.",
            provider="gemini",
            code=AIErrorCode.API_KEY_MISSING,
            status_code=503,
        )

    monkeypatch.setattr(ai_gateway, "chat_completion_with_meta", fail_missing_key)
    res_503 = client.post(
        "/api/whiteboard/teach",
        json={"prompt": "Create an AI model system diagram", "depth": "normal"},
        headers=auth_headers("wb-err-user"),
    )
    assert res_503.status_code == 503

    def fail_rate_limit(messages, **kwargs):
        raise AIProviderError(
            "Quota exceeded on provider.",
            provider="gemini",
            code=AIErrorCode.RATE_LIMITED,
            status_code=429,
        )

    monkeypatch.setattr(ai_gateway, "chat_completion_with_meta", fail_rate_limit)
    res_429 = client.post(
        "/api/whiteboard/teach",
        json={"prompt": "Create an AI model system diagram", "depth": "normal"},
        headers=auth_headers("wb-err-user"),
    )
    assert res_429.status_code == 429

    def return_bad_json(messages, **kwargs):
        return {
            "content": "sorry I cannot output json",
            "provider": "gemini",
            "model": "gemini-3.5-flash-lite",
        }

    monkeypatch.setattr(ai_gateway, "chat_completion_with_meta", return_bad_json)
    res_502 = client.post(
        "/api/whiteboard/teach",
        json={"prompt": "Create an AI model system diagram", "depth": "normal"},
        headers=auth_headers("wb-err-user"),
    )
    assert res_502.status_code == 502


def test_whiteboard_save_and_load_vector_v2_roundtrip():
    h = auth_headers("wb-save-user")
    vector_payload = json.dumps(
        {
            "version": 2,
            "elements": [
                {
                    "id": "n1",
                    "kind": "shape",
                    "shapeType": "rect",
                    "x": 100,
                    "y": 120,
                    "width": 180,
                    "height": 70,
                    "color": "#7B5CF0",
                    "strokeWidth": 2.5,
                    "label": "Saved Vector Node",
                }
            ],
            "viewport": {"panX": 0, "panY": 0, "zoom": 1},
        }
    )

    save_res = client.post(
        "/api/whiteboard/save",
        json={"title": "My Vector Diagram", "canvas_data": vector_payload, "topic": "Architecture"},
        headers=h,
    )
    assert save_res.status_code == 200
    session_id = save_res.json()["id"]

    list_res = client.get("/api/whiteboard/list", headers=h)
    assert list_res.status_code == 200
    assert any(s["id"] == session_id for s in list_res.json()["sessions"])

    get_res = client.get(f"/api/whiteboard/{session_id}", headers=h)
    assert get_res.status_code == 200
    parsed = json.loads(get_res.json()["canvas_data"])
    assert parsed["version"] == 2
    assert parsed["elements"][0]["label"] == "Saved Vector Node"
