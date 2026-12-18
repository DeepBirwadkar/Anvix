import uuid
import logging
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import Optional, Literal, Dict, Any

from app.services import ai_gateway, usage_service
from app.services.json_store import get_cache_path, load_json, save_json_atomic
from app.engines import scenario_engine, learning_twin
from app.database import supabase
from app.middleware.auth import get_current_user, normalize_user_id, is_same_user

logger = logging.getLogger("anvix.scenario")

router = APIRouter(prefix="/scenario", tags=["Scenarios & Simulations"])


def _scenarios_store_file() -> str:
    return get_cache_path("scenarios.json")


def _load_persisted_scenarios() -> Dict[str, Dict[str, Any]]:
    data = load_json(_scenarios_store_file(), dict)
    return data if isinstance(data, dict) else {}


def _save_persisted_scenarios():
    save_json_atomic(_scenarios_store_file(), _scenarios)


_scenarios: Dict[str, Dict[str, Any]] = _load_persisted_scenarios()


def _resolve_auth_user_id(current_user: Dict[str, Any]) -> str:
    return normalize_user_id(current_user.get("id")) or current_user["id"]


SCENARIO_SYSTEM = """You are an interactive academic simulation facilitator for the Anvix AI Learning Twin platform.
Your task: Evaluate the student's decision and practical actions in this scenario.

Structure your evaluation:
1. Decision Analysis: What was effective or risky about the student's response?
2. Technical Accuracy: Did they apply core principles correctly?
3. Actionable Recommendations: Specific steps to improve practical execution.
4. Next Challenge: A follow-up edge case to consider."""


class ScenarioCreateRequest(BaseModel):
    title: str
    description: Optional[str] = ""
    difficulty: Literal["Easy", "Medium", "Hard"] = "Medium"
    user_id: Optional[str] = None


class ScenarioRunRequest(BaseModel):
    user_id: Optional[str] = None
    student_response: Optional[str] = ""


@router.get("/")
def scenario_root():
    return {
        "status": "online",
        "service": "Anvix Scenario Simulation Engine",
        "ai_available": ai_gateway.is_available(),
    }


@router.post("/create")
def create_scenario(
    req: ScenarioCreateRequest,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    scenario_id = str(uuid.uuid4())
    user_id = _resolve_auth_user_id(current_user)
    item = {
        "id": scenario_id,
        "title": req.title,
        "description": req.description,
        "difficulty": req.difficulty,
        "user_id": user_id,
        "status": "pending",
        "result": None,
        "score_data": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    _scenarios[scenario_id] = item
    _save_persisted_scenarios()
    return item


@router.get("/list")
def list_scenarios(current_user: Dict[str, Any] = Depends(get_current_user)):
    target_id = _resolve_auth_user_id(current_user)
    items = [s for s in _scenarios.values() if is_same_user(s.get("user_id"), target_id)]
    return {"scenarios": items, "count": len(items)}


@router.get("/{scenario_id}")
def get_scenario(
    scenario_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    target_id = _resolve_auth_user_id(current_user)
    s = _scenarios.get(scenario_id)
    if not s:
        raise HTTPException(status_code=404, detail="Scenario not found")
    if not is_same_user(s.get("user_id"), target_id):
        raise HTTPException(status_code=403, detail="Unauthorized to access this scenario")
    return s


@router.post("/{scenario_id}/run")
def run_scenario(
    scenario_id: str,
    body: Optional[ScenarioRunRequest] = None,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    user_id = _resolve_auth_user_id(current_user)
    s = _scenarios.get(scenario_id)
    if not s:
        raise HTTPException(status_code=404, detail="Scenario not found")
    if not is_same_user(s.get("user_id"), user_id):
        raise HTTPException(status_code=403, detail="Unauthorized to run this scenario")

    student_ans = body.student_response.strip() if body and body.student_response else ""

    if student_ans:
        usage_service.check_and_deduct(user_id=user_id, feature="scenario")

    score_data = scenario_engine.score(student_ans, scenario_type=s["difficulty"])

    difficulty_hint = {
        "Easy": "beginner level, recall and standard operational procedure",
        "Medium": "intermediate level, diagnosis and troubleshooting",
        "Hard": "advanced level, critical edge-case resolution",
    }.get(s["difficulty"], "intermediate")

    user_prompt = (
        f"Scenario: {s['title']}\n"
        f"Description: {s['description'] or 'Practical simulation'}\n"
        f"Difficulty: {s['difficulty']} ({difficulty_hint})\n"
    )
    if student_ans:
        user_prompt += f"\nStudent Action/Response:\n\"\"\"{student_ans}\"\"\""
    else:
        user_prompt += "\nThe student initiated this scenario. Present the situation and ask for the student's initial decision."

    try:
        feedback = ai_gateway.chat_completion(
            messages=[{"role": "user", "content": user_prompt}],
            system_prompt=SCENARIO_SYSTEM,
            temperature=0.4,
            max_tokens=500,
        )
    except Exception:
        if student_ans:
            feedback = f"Simulation '{s['title']}' recorded. Performance Grade: {score_data['grade']}. {score_data['recommendation']}"
        else:
            feedback = f"Scenario '{s['title']}' ({s['difficulty']}): {s['description'] or 'Analyze the problem and propose your solution.'}"

    s["status"] = "done" if student_ans else "active"
    s["result"] = feedback
    s["score_data"] = score_data if student_ans else None
    _save_persisted_scenarios()

    if supabase and student_ans:
        try:
            supabase.table("scenarios").insert({
                "id": str(uuid.uuid4()),
                "user_id": user_id,
                "score": int(score_data["total_score"]),
                "feedback": feedback[:1000],
                "completed_at": datetime.now(timezone.utc).isoformat()
            }).execute()

            supabase.table("answer_evaluations").insert({
                "id": str(uuid.uuid4()),
                "user_id": user_id,
                "question": s["title"],
                "student_answer": student_ans,
                "logic_score": int(score_data["total_score"]),
                "missing_concepts": score_data.get("missing_concepts", []),
                "created_at": datetime.now(timezone.utc).isoformat()
            }).execute()
        except Exception as e:
            logger.warning(f"[scenario] Supabase sync notice: {e}")

    if student_ans:
        learning_twin.record_learning_signal(
            user_id=user_id,
            topic=s["title"],
            activity_type="scenario",
            score=float(score_data["total_score"])
        )

    return {
        "status": s["status"],
        "result": feedback,
        "score_data": score_data,
        "ai_powered": ai_gateway.is_available()
    }


@router.delete("/{scenario_id}")
def delete_scenario(
    scenario_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    target_id = _resolve_auth_user_id(current_user)
    s = _scenarios.get(scenario_id)
    if not s:
        raise HTTPException(status_code=404, detail="Scenario not found")
    if not is_same_user(s.get("user_id"), target_id):
        raise HTTPException(status_code=403, detail="Unauthorized to delete this scenario")
    _scenarios.pop(scenario_id, None)
    _save_persisted_scenarios()
    return {"status": "deleted", "id": scenario_id}
