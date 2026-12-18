"""Real unit tests for Scenario Simulation Scoring Engine."""
import pytest
from app.engines import scenario_engine

def test_scenario_empty_response():
    res = scenario_engine.score("")
    assert res["total_score"] == 0
    assert res["grade"] == "F"

def test_scenario_valid_response():
    resp = "To resolve the deadlock, we preempt the held resource and apply Banker's safety algorithm to check safe states."
    res = scenario_engine.score(resp, scenario_type="Hard")
    assert res["total_score"] > 50
    assert res["grade"] in ["A+", "A", "B", "C"]
    assert "recommendation" in res


def test_scenario_gibberish_not_grade_b():
    res = scenario_engine.score("x", scenario_type="Medium")
    assert res["total_score"] < 30
    assert res["grade"] == "F"
