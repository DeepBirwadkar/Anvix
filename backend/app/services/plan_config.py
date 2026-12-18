"""
Centralized Plan Configurations & Entitlement Rules for Anvix.
All tier quotas, credit costs, and feature gates are managed here.
"""
from typing import Dict, Any

PLAN_TIERS: Dict[str, Dict[str, Any]] = {
    "free": {
        "key": "free",
        "name": "Anvix Free",
        "price_inr": 0,
        "price_usd": 0,
        "interval": "month",
        "duration_days": 30,
        "badge": "Free",
        "description": "Essential AI study tools to experience adaptive learning.",
        "limits": {
            "ai_credits_monthly": 100,
            "ai_requests_daily": 20,
            "monthly_file_uploads": 5,
            "max_file_size_mb": 10,
            "storage_mb": 50,
            "youtube_analyses": 3,
            "ocr_requests": 5,
            "document_analyses": 5,
            "rag_queries": 25,
            "question_generations": 5,
            "answer_evaluations": 5,
        },
        "features": [
            "Basic AI Chat & Study Assistant",
            "PDF & Document Text Extraction (up to 10MB)",
            "Basic 8-Part Summaries",
            "Basic Exam Question Generation (2 & 4 marks)",
            "Limited YouTube Video Analysis (3 videos)",
            "Basic Handwritten Notes OCR",
            "Basic Learning Twin Memory Retention Tracking",
        ],
        "gated_features": [
            "multi_file_compare",
            "advanced_rag",
            "deep_analysis",
            "full_6mark_viva_generation",
            "priority_processing",
        ]
    },
    "pro_monthly": {
        "key": "pro_monthly",
        "plan_tier": "pro",
        "name": "Anvix Pro Monthly",
        "price_inr": 499,
        "price_usd": 9,
        "interval": "month",
        "duration_days": 30,
        "badge": "Pro",
        "description": "Unleash the full power of your AI Learning Twin with advanced reasoning, deep RAG, and comprehensive exam preparation for 30 days.",
        "limits": {
            "ai_credits_monthly": 5000,
            "ai_requests_daily": 300,
            "monthly_file_uploads": 100,
            "max_file_size_mb": 50,
            "storage_mb": 2000, # 2 GB
            "youtube_analyses": 50,
            "ocr_requests": 100,
            "document_analyses": 100,
            "rag_queries": 1000,
            "question_generations": 100,
            "answer_evaluations": 100,
        },
        "features": [
            "Generous AI Usage (5,000 monthly credits)",
            "Large Document Uploads up to 50MB (PDF, DOCX, PPTX, XLSX, Images)",
            "Multi-File Comparative Analysis",
            "Advanced 8-Part Synthesis (Shorten, Expand, Export)",
            "Complete Exam Generator (2-mark, 4-mark, 6-mark, MCQs & Viva)",
            "Comprehensive YouTube Lecture Distillation",
            "Advanced Handwritten Notes Vision & OCR",
            "Full RAG Multi-Document Retrieval with Exact Citations",
            "Advanced Learning Twin (Adaptive Spaced Repetition & Exam Readiness)",
            "Priority AI Processing",
        ],
        "gated_features": []
    },
    "pro_yearly": {
        "key": "pro_yearly",
        "plan_tier": "pro",
        "name": "Anvix Pro Yearly",
        "price_inr": 4499,
        "price_usd": 79,
        "interval": "year",
        "duration_days": 365,
        "badge": "Best Value (Save 25%)",
        "description": "Year-round uninterrupted access to your AI Learning Twin with highest priority processing and continuous retention tracking for 365 days.",
        "limits": {
            "ai_credits_monthly": 5000,
            "ai_requests_daily": 300,
            "monthly_file_uploads": 100,
            "max_file_size_mb": 50,
            "storage_mb": 2000, # 2 GB
            "youtube_analyses": 50,
            "ocr_requests": 100,
            "document_analyses": 100,
            "rag_queries": 1000,
            "question_generations": 100,
            "answer_evaluations": 100,
        },
        "features": [
            "All Pro Monthly Features included",
            "Year-Round Continuous Retention & Spaced Repetition Tracking",
            "Highest Priority AI Inference Queue",
            "Early Access to Experimental Learning Twin Capabilities",
            "Exclusive 25% Annual Discount (₹375/mo equivalent)",
        ],
        "gated_features": []
    }
}

# Backward compatibility alias
PLAN_TIERS["pro"] = PLAN_TIERS["pro_monthly"]

def resolve_plan(plan_key: str, interval: str = "month") -> Dict[str, Any]:
    """Resolves plan dictionary given plan key and interval."""
    pk = (plan_key or "free").lower().strip()
    if pk in ("pro_yearly", "yearly"):
        return PLAN_TIERS["pro_yearly"]
    if pk in ("pro_monthly", "monthly"):
        return PLAN_TIERS["pro_monthly"]
    if pk == "pro":
        return PLAN_TIERS["pro_yearly"] if interval == "year" else PLAN_TIERS["pro_monthly"]
    return PLAN_TIERS.get(pk, PLAN_TIERS["free"])

CREDIT_COSTS: Dict[str, int] = {
    "chat": 1,
    "rag": 1,
    "summary": 3,
    "questions": 3,
    "youtube": 4,
    "ocr": 2,
    "document_analysis": 3,
    "multi_file_compare": 5,
    "answer_evaluation": 2,
    "scenario": 2,
}

PRO_ONLY_FEATURES = {
    "multi_file_compare",
    "advanced_rag",
    "deep_analysis",
    "priority_processing",
}
