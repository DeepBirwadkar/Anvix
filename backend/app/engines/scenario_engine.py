"""
AI Scenario & Simulation Scoring Engine.
Evaluates scenario responses on Coverage (40%), Accuracy (40%), and Fluency (20%).
"""
import re
from typing import Dict, Any

_STOPWORDS = {
    "the", "is", "a", "an", "and", "or", "of", "to", "in", "for", "on", "with",
    "that", "this", "it", "as", "be", "are", "was", "were", "by", "from", "at",
}

_REASONING_TERMS = (
    "because", "therefore", "mechanism", "result", "patient", "diagnosis",
    "protocol", "analysis", "code", "data", "system", "solution", "impact",
    "preempt", "algorithm", "state", "safe", "resource", "verify", "check",
)


def score(response: str, scenario_type: str = "general") -> Dict[str, Any]:
    """
    Score user performance in an interactive scenario across Coverage (40%),
    Accuracy (40%), and Fluency (20%), scaling smoothly from 0 to 100.
    """
    if not response or not response.strip():
        return {
            "coverage": 0,
            "accuracy": 0,
            "fluency": 0,
            "total_score": 0,
            "grade": "F",
            "missing_concepts": ["Response required"],
            "recommendation": "Provide a complete response to complete this scenario."
        }

    tokens = re.findall(r"\w+", response.lower())
    word_count = len(tokens)
    content_words = [w for w in tokens if w not in _STOPWORDS and len(w) > 1]
    unique_content = set(content_words)

    # Fluency: length and sentence structure (0-100, no artificial 50-pt floor)
    sentence_count = max(1, len([s for s in re.split(r"[.!?]+", response) if s.strip()]))
    fluency = min(100, int(round(min(80, word_count * 3.8) + min(20, sentence_count * 7))))

    # Coverage: distinct meaningful concepts articulated (0-100)
    coverage = min(100, int(round(len(unique_content) * 5.2)))

    # Accuracy: unique technical/causal reasoning vocabulary (0-100, immune to word repetition)
    matched_terms = {t for t in _REASONING_TERMS if t in unique_content}
    accuracy = min(100, int(round(len(matched_terms) * 20 + min(35, len(unique_content) * 2.2))))

    difficulty_factor = {"Easy": 1.0, "Medium": 0.96, "Hard": 0.92}.get(scenario_type, 1.0)
    raw_total = coverage * 0.40 + accuracy * 0.40 + fluency * 0.20
    total_score = min(100, int(round(raw_total * difficulty_factor)))

    if total_score >= 90:
        grade = "A+"
        recommendation = "Exceptional performance! Outstanding mastery and clear articulation."
    elif total_score >= 80:
        grade = "A"
        recommendation = "Strong performance. Expand on practical edge cases for perfection."
    elif total_score >= 70:
        grade = "B"
        recommendation = "Solid effort. Focus on adding more domain-specific terminology."
    elif total_score >= 50:
        grade = "C"
        recommendation = "Good attempt. Review topic prerequisites to increase answer depth and accuracy."
    else:
        grade = "F"
        recommendation = "Response is too brief or lacks technical reasoning. Explain cause, mechanism, and mitigation."

    missing = []
    if len(matched_terms) < 2:
        missing.append("Causal reasoning & domain protocol terms")
    if len(unique_content) < 8:
        missing.append("Step-by-step operational detail")

    return {
        "coverage": coverage,
        "accuracy": accuracy,
        "fluency": fluency,
        "total_score": total_score,
        "grade": grade,
        "missing_concepts": missing,
        "recommendation": recommendation
    }

