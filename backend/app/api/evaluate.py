import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any

from app.services import ai_gateway, usage_service
from app.services.json_store import get_cache_path, load_json, save_json_atomic
from app.engines import answer_evaluator, learning_twin
from app.database import supabase
from app.middleware.auth import get_current_user, normalize_user_id, is_same_user

router = APIRouter(prefix="/evaluate")


def _eval_store_file() -> str:
    return get_cache_path("evaluations.json")


def _load_eval_history() -> List[Dict[str, Any]]:
    data = load_json(_eval_store_file(), list)
    return data if isinstance(data, list) else []


def _save_eval_history() -> None:
    save_json_atomic(_eval_store_file(), _eval_history)


_eval_history: List[dict] = _load_eval_history()


def _resolve_auth_user_id(current_user: Dict[str, Any]) -> str:
    return normalize_user_id(current_user.get("id")) or current_user["id"]


class EvalRequest(BaseModel):
    user_id: Optional[str] = None
    topic: str
    num_questions: Optional[int] = Field(default=5, ge=1, le=20)
    student_answer: Optional[str] = ""
    reference_material: Optional[str] = ""


class AnswerEvalRequest(BaseModel):
    user_id: Optional[str] = None
    topic: str
    question: Optional[str] = "Explain the fundamental mechanism and operation."
    student_answer: str
    reference_material: Optional[str] = ""


@router.get("/")
def evaluate_root():
    return {
        "status": "online",
        "service": "Anvix Logic & Answer Evaluation Engine",
        "count": len(_eval_history),
        "ai_available": ai_gateway.is_available(),
    }


def _evaluate_answer_for_user(req: AnswerEvalRequest, target_id: str) -> Dict[str, Any]:
    topic = req.topic.strip()
    ans = req.student_answer.strip()
    ref = req.reference_material.strip() if req.reference_material else ""

    usage_service.check_and_deduct(user_id=target_id, feature="answer_evaluation")

    base_eval = answer_evaluator.evaluate(ans, ref)
    logic_score = base_eval["logic_score"]
    precision = base_eval["precision"]
    recall = base_eval["recall"]
    missing_concepts = base_eval["missing_concepts"]
    feedback = base_eval["feedback"]

    if ai_gateway.is_available() and len(ans.split()) >= 4:
        prompt = (
            f"You are Anvix Logic Exam Evaluator.\n"
            f"Topic: {topic}\n"
            f"Question: {req.question}\n"
            f"Student's Answer:\n\"\"\"{ans}\"\"\"\n\n"
            f"Reference / Key Material:\n\"\"\"{ref if ref else 'Domain standard definitions and mechanisms'}\"\"\"\n\n"
            "Provide concise, constructive critique on:\n"
            "1. Conceptual accuracy\n2. Logical reasoning flow\n3. Missing technical terms\n"
            "Keep response under 3 sentences."
        )
        try:
            enhanced_feedback = ai_gateway.chat_completion(
                messages=[{"role": "user", "content": prompt}],
                system_prompt="You are a strict, constructive academic examiner. Focus on conceptual logic.",
                temperature=0.3,
                max_tokens=350,
            )
            if enhanced_feedback and len(enhanced_feedback) > 20 and not (
                "Cloud AI reasoning is currently offline" in enhanced_feedback
                or "I have received your study query" in enhanced_feedback
            ):
                feedback = enhanced_feedback
        except Exception:
            pass

    # Consistent rubric breakdown summing to logic_score (40% logic + 30% completeness + 30% accuracy)
    logic_pts = min(40, int(round(logic_score * 0.40)))
    complete_pts = min(30, int(round(recall * 30)))
    accuracy_pts = max(0, min(30, logic_score - logic_pts - complete_pts))

    report_id = str(uuid.uuid4())
    now_iso = datetime.now(timezone.utc).isoformat()
    report = {
        "id": report_id,
        "topic": topic,
        "question": req.question,
        "student_answer": ans,
        "logic_score": logic_score,
        "precision": precision,
        "recall": recall,
        "missing_concepts": missing_concepts,
        "key_strengths": base_eval.get("key_strengths", []),
        "feedback": feedback,
        "rubric": {
            "logic_reasoning": logic_pts,
            "completeness": complete_pts,
            "accuracy": accuracy_pts,
        },
        "user_id": target_id,
        "created_at": now_iso,
    }

    _eval_history.append(report)
    _save_eval_history()

    if supabase:
        try:
            uuid.UUID(target_id)
            supabase.table("answer_evaluations").insert({
                "id": report_id,
                "user_id": target_id,
                "question": req.question or topic,
                "student_answer": ans,
                "logic_score": int(logic_score),
                "missing_concepts": missing_concepts,
                "created_at": now_iso,
            }).execute()
        except Exception:
            pass

    learning_twin.record_learning_signal(
        user_id=target_id,
        topic=topic,
        activity_type="evaluation",
        score=float(logic_score)
    )

    return report


@router.post("/answer")
def evaluate_student_answer(
    req: AnswerEvalRequest,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Evaluates authenticated student's written response against semantic reference concepts,
    computing logic score, precision, recall, missing concepts, and rubric breakdown.
    """
    target_id = _resolve_auth_user_id(current_user)
    return _evaluate_answer_for_user(req, target_id)


@router.post("/run")
def run_evaluation(
    req: EvalRequest,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Unified evaluation endpoint: If student answer is provided, evaluates it;
    if no answer is provided, generates diagnostic practice questions for the topic.
    """
    target_id = _resolve_auth_user_id(current_user)
    topic = req.topic.strip()
    num_q = max(1, min(20, req.num_questions or 5))

    if req.student_answer and req.student_answer.strip():
        ans_req = AnswerEvalRequest(
            topic=topic,
            question=f"Explain key principles of {topic}.",
            student_answer=req.student_answer,
            reference_material=req.reference_material
        )
        res = _evaluate_answer_for_user(ans_req, target_id)
        return {
            "id": res["id"],
            "topic": topic,
            "questions": num_q,
            "score": int(round((res["logic_score"] / 100) * num_q)),
            "total": num_q,
            "logic_score": res["logic_score"],
            "precision": res["precision"],
            "recall": res["recall"],
            "missing_concepts": res["missing_concepts"],
            "feedback": res["feedback"],
            "sample_questions": [
                f"Define the fundamental concept of {topic}.",
                f"Explain the primary mechanism in {topic}.",
                f"State two key applications or constraints of {topic}."
            ],
            "weak_areas": res["missing_concepts"] if res["missing_concepts"] else ["Precision in terminology"],
            "strengths": res.get("key_strengths", ["Attempted explanation"]),
            "ai_powered": ai_gateway.is_available(),
            "user_id": target_id,
        }

    base_qs = [
        f"Define the fundamental concept of {topic} and state its significance.",
        f"Explain the primary operational mechanism of {topic}.",
        f"What are the main constraints or boundary conditions in {topic}?",
        f"Compare {topic} with alternate approaches in this domain.",
        f"Describe a real-world application where {topic} is critical.",
    ]
    sample_qs = (base_qs * ((num_q // len(base_qs)) + 1))[:num_q]

    report = {
        "id": str(uuid.uuid4()),
        "topic": topic,
        "questions": num_q,
        "score": 0,
        "total": num_q,
        "logic_score": 0,
        "precision": 0.0,
        "recall": 0.0,
        "missing_concepts": ["Answer not yet submitted"],
        "feedback": f"Diagnostic questions generated for '{topic}'. Submit your detailed answer to receive real logic scores, precision, and recall.",
        "sample_questions": sample_qs,
        "weak_areas": [f"Untested topic: {topic}"],
        "strengths": [],
        "ai_powered": ai_gateway.is_available(),
        "user_id": target_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    _eval_history.append(report)
    _save_eval_history()
    return report


@router.get("/history")
def get_eval_history(current_user: Dict[str, Any] = Depends(get_current_user)):
    target_id = _resolve_auth_user_id(current_user)
    filtered = [e for e in _eval_history if is_same_user(e.get("user_id"), target_id)]
    return {"history": filtered, "count": len(filtered)}
