"""
Logic & Semantic Answer Evaluator Engine.
Evaluates student answers against reference materials or key concepts,
computing logic score, precision, recall, missing concepts, and detailed feedback.
"""
import re
from typing import Dict, Any

STOPWORDS = {
    "the", "is", "a", "an", "and", "or", "of", "to", "in", "for", "on", "with",
    "that", "this", "it", "as", "be", "are", "was", "were", "by", "from", "at",
    "which", "into", "using", "used", "use", "can", "will", "has", "have", "had",
}

DOMAIN_SIGNAL_TERMS = {
    "mechanism", "process", "principle", "function", "structure", "effect",
    "analysis", "definition", "causality", "result", "evidence", "property",
    "because", "therefore", "algorithm", "protocol", "system", "state",
}


def evaluate(student_answer: str, reference: str = "") -> Dict[str, Any]:
    """
    Evaluate student answer against reference string or domain reasoning indicators.
    Filters stopwords, avoids empty-reference score inflation, and returns 0-100 score.
    """
    if not student_answer or not student_answer.strip():
        return {
            "logic_score": 0,
            "precision": 0.0,
            "recall": 0.0,
            "missing_concepts": ["No answer provided"],
            "key_strengths": [],
            "feedback": "Please submit a complete answer for evaluation."
        }

    student_tokens = [w for w in re.findall(r"\w+", student_answer.lower()) if w not in STOPWORDS]
    student_words = set(student_tokens)
    if not student_words:
        student_words = set(re.findall(r"\w+", student_answer.lower()))

    ref_tokens = [w for w in re.findall(r"\w+", reference.lower()) if w not in STOPWORDS] if reference else []
    ref_words = set(ref_tokens) if ref_tokens else (set(re.findall(r"\w+", reference.lower())) if reference else set())

    word_count = len(student_answer.split())

    if ref_words:
        matched = student_words.intersection(ref_words)
        missing = sorted(list(ref_words - student_words))[:4]
        recall = round(min(1.0, len(matched) / max(1, len(ref_words))), 2)
        precision = round(min(1.0, len(matched) / max(1, len(student_words))), 2)
        concept_score = recall * 70.0
        depth_bonus = min(30.0, len(student_words) * 2.5) if matched else min(10.0, word_count * 1.0)
        total_score = min(100, int(round(concept_score + depth_bonus)))
    else:
        # No reference supplied: evaluate structural reasoning depth without a free 60-point floor
        matched = student_words.intersection(DOMAIN_SIGNAL_TERMS)
        missing = sorted(list(DOMAIN_SIGNAL_TERMS - student_words))[:4]
        recall = round(min(1.0, len(matched) / 5.0), 2)
        precision = round(min(1.0, (len(matched) + min(4, len(student_words) // 4)) / max(1, len(student_words))), 2)
        concept_score = min(45.0, len(matched) * 15.0)
        depth_bonus = min(40.0, len(student_words) * 2.0)
        total_score = min(85, int(round(concept_score + depth_bonus)))

    missing_labels = [m.capitalize() for m in missing] if missing else []
    if not missing_labels and total_score < 85:
        missing_labels = ["Quantitative rationale", "Specific technical terminology"]

    return {
        "logic_score": total_score,
        "precision": precision,
        "recall": recall,
        "missing_concepts": missing_labels,
        "key_strengths": ["Clear structure", "Relevant terminology"] if total_score > 60 else ["Attempted answer"],
        "feedback": f"Your response earned a logic score of {total_score}/100. " + (
            "Excellent understanding of core concepts!" if total_score >= 80 else
            "Good foundational response. Incorporate missing technical terms to reach top tier performance."
        )
    }

