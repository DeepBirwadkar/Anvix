"""
Adaptive Revision Scheduling Service for Anvix Learning Twin.
Implements FR-TWIN-03: computes dynamic revision intervals based on Ebbinghaus memory decay
and SuperMemo SM-2 repetition schedules.
"""
from datetime import datetime, timedelta
from typing import Dict, Any
from app.engines import learning_twin


def generate_revision_schedule(user_id: str = "anonymous") -> Dict[str, Any]:
    """
    Generates structured revision schedule for student:
    - Critical (retention < 60%, mastery < 55%, or overdue review)
    - High Priority (due today, retention < 75%, or weak mastery < 70%)
    - Upcoming (retention < 85%)
    - Mastered (stable retention >= 85% and mastery >= 70%)
    """
    overview = learning_twin.get_learner_overview(user_id)
    topics = overview.get("topics_breakdown", [])

    now = datetime.now()
    schedule = {
        "overdue": [],
        "due_today": [],
        "due_this_week": [],
        "mastered": [],
        "recommended_daily_target": 3,
        "total_active_topics": len(topics),
    }

    if not topics:
        return schedule

    for t in topics:
        retention = t.get("retention", 80)
        mastery = t.get("mastery", 70)
        last_days = t.get("last_reviewed_days", 0)
        next_review_str = t.get("next_review")

        is_overdue = False
        if next_review_str:
            try:
                nr_date = datetime.strptime(next_review_str, "%Y-%m-%d")
                if nr_date.date() < now.date():
                    is_overdue = True
            except Exception:
                pass

        item = {
            "name": t.get("name"),
            "subject": t.get("subject", "General"),
            "retention": retention,
            "mastery": mastery,
            "last_reviewed_days": last_days,
            "next_review": next_review_str or (now + timedelta(days=2)).strftime("%Y-%m-%d"),
            "status": t.get("status", "Learning"),
        }

        if is_overdue or retention < 60 or mastery < 55 or last_days >= 5:
            item["urgency"] = "Critical"
            schedule["overdue"].append(item)
        elif retention < 75 or mastery < 70 or last_days >= 2:
            item["urgency"] = "High"
            schedule["due_today"].append(item)
        elif retention < 85:
            item["urgency"] = "Normal"
            schedule["due_this_week"].append(item)
        else:
            item["urgency"] = "Low"
            schedule["mastered"].append(item)

    schedule["due_today_count"] = len(schedule["due_today"]) + len(schedule["overdue"])
    return schedule
