"""Real unit tests for Ebbinghaus Memory Decay and SM-2 Spaced Repetition."""
import pytest
from app.engines import learning_twin

def test_ebbinghaus_decay_formula():
    # Day 0: 100% retention
    r0 = learning_twin.calculate_retention(0, stability=1.0)
    assert r0 == 100.0

    # Day 5 with stability 1.0: significant decay
    r5 = learning_twin.calculate_retention(5, stability=1.0)
    assert r5 < r0
    assert 0.0 <= r5 <= 100.0

def test_sm2_repetition_progression():
    # Perfect quality response grade 5
    sm1 = learning_twin.sm2_next_review(quality=5, repetitions=0, easiness_factor=2.5, interval=1)
    assert sm1["repetitions"] == 1
    assert sm1["interval_days"] == 1

    # Second successful repetition
    sm2 = learning_twin.sm2_next_review(quality=5, repetitions=1, easiness_factor=2.5, interval=1)
    assert sm2["repetitions"] == 2
    assert sm2["interval_days"] == 6

    # Blackout grade 1 resets repetitions
    sm_fail = learning_twin.sm2_next_review(quality=1, repetitions=4, easiness_factor=2.5, interval=14)
    assert sm_fail["repetitions"] == 0
    assert sm_fail["interval_days"] == 1


def test_learning_twin_persists_sm2_and_decays_over_time():
    uid = "decay-test-student"
    learning_twin.record_learning_signal(uid, "Virtual Memory", "quiz", score=95.0, subject="OS")
    learning_twin.record_learning_signal(uid, "Virtual Memory", "quiz", score=95.0, subject="OS")
    overview1 = learning_twin.get_learner_overview(uid)
    topic = next(t for t in overview1["topics_breakdown"] if t["name"] == "Virtual Memory")
    assert topic["repetitions"] == 2
    assert topic["interval"] == 6

    # Simulate 10 days elapsed since last review
    from datetime import datetime, timedelta, timezone
    topic["last_reviewed_at"] = (datetime.now(timezone.utc) - timedelta(days=10)).isoformat()
    overview2 = learning_twin.get_learner_overview(uid)
    topic_after = next(t for t in overview2["topics_breakdown"] if t["name"] == "Virtual Memory")
    assert topic_after["last_reviewed_days"] >= 9
    assert topic_after["retention"] < 90.0
