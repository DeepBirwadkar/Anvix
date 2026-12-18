import math
from datetime import datetime, timedelta, timezone
from typing import Dict, Any, List

from app.services.json_store import get_cache_path, load_json, save_json_atomic
from app.middleware.auth import normalize_user_id

PASSIVE_ACTIVITY_TYPES = {"document_upload", "summary", "ocr", "whiteboard"}


def _state_file() -> str:
    return get_cache_path("learner_state.json")


def _load_persisted_state() -> Dict[str, Dict[str, Any]]:
    data = load_json(_state_file(), dict)
    return data if isinstance(data, dict) else {}


def _save_persisted_state(state: Dict[str, Dict[str, Any]]) -> None:
    save_json_atomic(_state_file(), state)


_user_learner_state: Dict[str, Dict[str, Any]] = _load_persisted_state()


def _resolve_state_key(user_id: str) -> str:
    if not user_id:
        return "guest"
    if user_id in _user_learner_state:
        return user_id
    norm = normalize_user_id(user_id)
    if norm and norm in _user_learner_state:
        return norm
    return norm or user_id


def calculate_retention(elapsed_days: float, stability: float = 1.0) -> float:
    """
    Ebbinghaus Forgetting Curve formula: R = e^(-t / (2.5 * S)) * 100
    - elapsed_days (t): Time passed since last review in days.
    - stability (S): Memory stability parameter, increased with successful reviews.
    Returns retention percentage (0.0 - 100.0%).
    """
    if elapsed_days <= 0:
        return 100.0
    if stability <= 0:
        stability = 0.1
    retention = math.exp(-elapsed_days / (stability * 2.5)) * 100.0
    return round(max(0.0, min(100.0, retention)), 2)


def sm2_next_review(quality: int, repetitions: int, easiness_factor: float, interval: int) -> Dict[str, Any]:
    """
    SuperMemo 2 (SM-2) Spaced Repetition Algorithm.
    - quality (0-5): User performance grade (0: total blackout, 5: perfect recall).
    - repetitions: Consecutive successful reviews count.
    - easiness_factor (EF): Topic difficulty factor (default 2.5, min 1.3).
    - interval: Current review interval in days.
    """
    if quality < 0 or quality > 5:
        quality = 3

    new_ef = easiness_factor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
    new_ef = max(1.3, round(new_ef, 2))

    if quality >= 3:
        if repetitions == 0:
            new_interval = 1
        elif repetitions == 1:
            new_interval = 6
        else:
            new_interval = int(round(interval * new_ef))
        new_repetitions = repetitions + 1
    else:
        new_repetitions = 0
        new_interval = 1

    next_date = (datetime.now(timezone.utc) + timedelta(days=new_interval)).strftime("%Y-%m-%d")

    return {
        "repetitions": new_repetitions,
        "easiness_factor": new_ef,
        "interval_days": new_interval,
        "next_review_date": next_date,
    }


def _refresh_topic_decay(topic: Dict[str, Any], now: datetime) -> None:
    """Recomputes elapsed days and Ebbinghaus retention from last_reviewed_at."""
    last_at_str = topic.get("last_reviewed_at")
    if not last_at_str:
        return
    try:
        last_dt = datetime.fromisoformat(str(last_at_str).replace("Z", "+00:00"))
        if last_dt.tzinfo is None:
            last_dt = last_dt.replace(tzinfo=timezone.utc)
        elapsed_days = max(0.0, (now - last_dt).total_seconds() / 86400.0)
        topic["last_reviewed_days"] = int(elapsed_days)
        if elapsed_days > 0.01:
            base_ret = float(topic.get("base_retention", 100.0))
            stability = float(topic.get("ef", 2.5)) * max(1, int(topic.get("repetitions", 1)))
            decayed = calculate_retention(elapsed_days, stability=stability)
            topic["retention"] = round(min(100.0, (base_ret / 100.0) * decayed), 2)
    except Exception:
        pass


def compute_cognitive_profile(topics: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Compute aggregate mastery and average retention across all learner topics.
    Zero fake baseline: if no topics exist, returns 0.
    """
    if not topics:
        return {
            "overall_mastery": 0.0,
            "average_retention": 0.0,
            "due_revisions": 0,
            "total_topics": 0
        }

    total_mastery = sum(t.get("mastery", 0) for t in topics)
    total_retention = sum(t.get("retention", 0) for t in topics)
    due_count = sum(1 for t in topics if t.get("retention", 0) < 60 or t.get("mastery", 0) < 70)

    return {
        "overall_mastery": round(total_mastery / len(topics), 1),
        "average_retention": round(total_retention / len(topics), 1),
        "due_revisions": due_count,
        "total_topics": len(topics),
    }


def record_learning_signal(
    user_id: str,
    topic: str,
    activity_type: str,
    score: float = 80.0,
    subject: str = "General"
) -> Dict[str, Any]:
    """
    Registers a study event into the student's cognitive twin profile.
    Clamps score to [0, 100], persists SM-2 state, and separates passive exposure from active mastery.
    """
    key = _resolve_state_key(user_id)
    clamped_score = round(max(0.0, min(100.0, float(score))), 1)
    is_passive = activity_type in PASSIVE_ACTIVITY_TYPES

    now = datetime.now(timezone.utc)
    now_iso = now.isoformat()
    today_str = now.strftime("%Y-%m-%d")

    state = _user_learner_state.setdefault(key, {
        "topics": [],
        "sessions_count": 0,
        "active_days": [],
        "recent_activities": [],
    })
    active_days = state.setdefault("active_days", [])
    if today_str not in active_days:
        active_days.append(today_str)
        state["active_days"] = active_days[-60:]

    found = False
    for t in state["topics"]:
        if t["name"].lower() == topic.lower():
            if is_passive:
                # Passive exposure records familiarity without inflating mastery or skipping SM-2 intervals
                t["last_reviewed_at"] = now_iso
                t["last_reviewed_days"] = 0
                found = True
                break

            quality = min(5, max(0, int(clamped_score / 20)))
            sm = sm2_next_review(
                quality,
                int(t.get("repetitions", 1)),
                float(t.get("ef", 2.5)),
                int(t.get("interval", 2)),
            )
            t["mastery"] = round((float(t["mastery"]) * 0.7) + (clamped_score * 0.3), 1)
            base_ret = round(min(100.0, 70.0 + clamped_score * 0.3), 1) if quality >= 3 else round(max(20.0, clamped_score), 1)
            t["base_retention"] = base_ret
            t["retention"] = base_ret
            t["repetitions"] = sm["repetitions"]
            t["ef"] = sm["easiness_factor"]
            t["interval"] = sm["interval_days"]
            t["next_review"] = sm["next_review_date"]
            t["last_reviewed_at"] = now_iso
            t["last_reviewed_days"] = 0
            t["status"] = "Weak" if t["mastery"] < 70 else ("Competent" if t["mastery"] < 85 else "Mastered")
            found = True
            break

    if not found:
        if is_passive:
            init_mastery = 50.0
            init_ret = 65.0
            init_sm = sm2_next_review(3, 0, 2.5, 1)
        else:
            init_mastery = clamped_score
            quality = min(5, max(0, int(clamped_score / 20)))
            init_ret = round(min(100.0, 70.0 + clamped_score * 0.3), 1) if quality >= 3 else round(max(20.0, clamped_score), 1)
            init_sm = sm2_next_review(quality, 0, 2.5, 1)

        state["topics"].append({
            "name": topic,
            "subject": subject or "General",
            "mastery": init_mastery,
            "base_retention": init_ret,
            "retention": init_ret,
            "last_reviewed_at": now_iso,
            "last_reviewed_days": 0,
            "status": "Mastered" if init_mastery >= 85 else ("Learning" if init_mastery >= 70 else "Weak"),
            "next_review": init_sm["next_review_date"],
            "repetitions": init_sm["repetitions"],
            "ef": init_sm["easiness_factor"],
            "interval": init_sm["interval_days"],
        })

    state["sessions_count"] += 1
    state["recent_activities"].insert(0, {
        "type": activity_type,
        "topic": topic,
        "timestamp": now.strftime("%I:%M %p"),
        "score": None if is_passive else clamped_score,
        "is_passive": is_passive,
    })
    state["recent_activities"] = state["recent_activities"][:20]

    _save_persisted_state(_user_learner_state)

    from app.database import supabase
    if supabase and key not in ("guest", "anonymous", ""):
        try:
            import uuid
            effective_uid = normalize_user_id(key)
            uuid.UUID(effective_uid)
            supabase.table("user_memory").insert({
                "user_id": effective_uid,
                "retention_score": int(round(clamped_score)),
                "last_seen": now_iso,
                "review_count": 1
            }).execute()
        except Exception as e:
            print(f"[learning_twin] Supabase sync notice: {e}")

    return {"status": "recorded", "topic": topic, "sessions_count": state["sessions_count"]}


def get_learner_overview(user_id: str = "") -> Dict[str, Any]:
    """
    Provides comprehensive real-data overview for Dashboard:
    - Recomputes dynamic Ebbinghaus decay on read
    - Exam Readiness weighted from active mastery (80%), active practice (10%), multi-day consistency (10%)
    """
    key = _resolve_state_key(user_id)
    state = _user_learner_state.setdefault(key, {
        "topics": [],
        "sessions_count": 0,
        "active_days": [],
        "recent_activities": [],
    })

    topics = state["topics"]
    now = datetime.now(timezone.utc)
    for t in topics:
        _refresh_topic_decay(t, now)

    if not topics:
        return {
            "user_id": key,
            "has_data": False,
            "learning_progress": {
                "subjects_count": 0,
                "subjects": [],
                "topics_studied": 0,
                "completed_sessions": state["sessions_count"],
                "revision_due_count": 0,
                "weak_topics_count": 0,
                "weak_topics": [],
            },
            "exam_readiness": {
                "has_data": False,
                "score_pct": 0,
                "confidence_band": "No Data Yet",
                "disclaimer": "Estimated learning metric based on study activity and retention. Not an official exam score.",
                "recommendation": "Complete a learning session or assessment to calculate your Exam Readiness."
            },
            "todays_revision": {
                "due_today": [],
                "overdue": [],
                "recommended_focus": None,
            },
            "recent_study": state["recent_activities"][:5],
            "topics_breakdown": [],
        }

    weak_topics = [t for t in topics if t.get("mastery", 70) < 70 or t.get("retention", 80) < 60]
    due_topics = [t for t in topics if t.get("retention", 80) < 75 or t.get("last_reviewed_days", 0) >= 3]

    # 80% Topic Mastery, 10% Active Practice, 10% Study Consistency
    avg_mastery = sum(t.get("mastery", 0) for t in topics) / max(1, len(topics))

    recent_acts = state.get("recent_activities", [])
    active_scores = [float(a["score"]) for a in recent_acts[:10] if a.get("score") is not None]
    practice_score = (sum(active_scores) / len(active_scores)) if active_scores else avg_mastery

    sessions = state.get("sessions_count", 0)
    distinct_days = len(state.get("active_days", []))
    if distinct_days > 0:
        consistency_score = min(100.0, distinct_days * 20.0 + min(20.0, sessions * 2.0))
    else:
        consistency_score = min(60.0, sessions * 15.0) if sessions > 0 else 0.0

    readiness_float = (avg_mastery * 0.8) + (practice_score * 0.1) + (consistency_score * 0.1)
    readiness_score = int(round(max(0.0, min(100.0, readiness_float))))

    if readiness_score >= 85:
        confidence_band = "Highly Ready"
    elif readiness_score >= 70:
        confidence_band = "Ready"
    elif readiness_score >= 40:
        confidence_band = "Partially Ready"
    else:
        confidence_band = "Not Ready"

    subjects = list(set(t.get("subject", "General") for t in topics if t.get("subject")))

    if weak_topics:
        rec = f"Review weak topic '{weak_topics[0]['name']}' to improve conceptual familiarity."
    elif due_topics:
        rec = f"Reinforce '{due_topics[0]['name']}' to counter estimated memory decay."
    else:
        rec = "Mastery is strong across current topics! Upload new chapter materials to continue progress."

    return {
        "user_id": key,
        "has_data": True,
        "learning_progress": {
            "subjects_count": len(subjects),
            "subjects": subjects,
            "topics_studied": len(topics),
            "completed_sessions": state["sessions_count"],
            "revision_due_count": len(due_topics),
            "weak_topics_count": len(weak_topics),
            "weak_topics": [t["name"] for t in weak_topics],
        },
        "exam_readiness": {
            "has_data": True,
            "score_pct": readiness_score,
            "confidence_band": confidence_band,
            "components": {
                "topic_mastery_pct": round(avg_mastery, 1),
                "recent_practice_pct": round(practice_score, 1),
                "consistency_pct": round(consistency_score, 1),
            },
            "disclaimer": "Estimated learning metric based on study activity and retention. Not an official exam score.",
            "recommendation": rec
        },
        "todays_revision": {
            "due_today": [t["name"] for t in due_topics[:3]],
            "overdue": [t["name"] for t in weak_topics[:2]],
            "recommended_focus": weak_topics[0]["name"] if weak_topics else (due_topics[0]["name"] if due_topics else topics[0]["name"]),
        },
        "recent_study": state["recent_activities"][:5],
        "topics_breakdown": topics,
    }
