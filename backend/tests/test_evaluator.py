"""Real unit tests for Logic & Semantic Answer Evaluator Engine."""
import pytest
from app.engines import answer_evaluator

def test_empty_answer_evaluation():
    res = answer_evaluator.evaluate("")
    assert res["logic_score"] == 0
    assert "No answer provided" in res["missing_concepts"]

def test_logic_score_calculation():
    student_ans = "The TCP 3-way handshake initializes connection using SYN, SYN-ACK, and ACK packets."
    reference = "TCP three-way handshake uses SYN, SYN-ACK, ACK flags for reliable connection establishment."
    res = answer_evaluator.evaluate(student_ans, reference)
    assert res["logic_score"] > 60
    assert res["precision"] > 0.0
    assert res["recall"] > 0.0
    assert "feedback" in res


def test_gibberish_and_empty_reference_not_inflated():
    res = answer_evaluator.evaluate("asdf", "")
    assert res["logic_score"] < 20
    short_ref = answer_evaluator.evaluate("TCP SYN ACK", "TCP SYN ACK")
    assert short_ref["logic_score"] > 70
