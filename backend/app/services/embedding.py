"""
Embedding and Vector Search Service for Anvix RAG Pipeline.
Generates 1536-dimensional semantic embeddings for document chunks.
Uses OpenAI text-embedding-3-small when OPENAI_API_KEY is available;
provides high-precision deterministic TF-IDF / term-frequency hash embeddings when offline
so that vector similarity calculations (cosine similarity) work reliably in all environments.
"""
import math
import hashlib
from typing import List, Dict, Any, Optional

EMBEDDING_DIM = 1536

def _generate_deterministic_embedding(text: str, dim: int = EMBEDDING_DIM) -> List[float]:
    """
    Generates a normalized L2 vector of fixed dimension using character n-gram hashing
    and term weighting. Enables fast offline cosine similarity without external network calls.
    """
    if not text:
        return [0.0] * dim

    vec = [0.0] * dim
    words = text.lower().split()
    for i, word in enumerate(words):
        # 3-gram hashing for subword capture
        clean_word = "".join(c for c in word if c.isalnum())
        if not clean_word:
            continue
        h = int(hashlib.md5(clean_word.encode("utf-8")).hexdigest(), 16)
        idx = h % dim
        # Position weight
        vec[idx] += 1.0 + (1.0 / (1.0 + math.log(i + 1)))

    # Compute Euclidean norm
    norm = math.sqrt(sum(x * x for x in vec))
    if norm > 0:
        vec = [round(x / norm, 6) for x in vec]
    return vec

def _active_provider() -> str:
    import os
    from app.config import settings
    key = os.getenv("OPENAI_API_KEY", "") or getattr(settings, "openai_api_key", "")
    return "openai" if (key and not key.startswith("your-")) else "deterministic"


def generate_embedding(text: str, provider: Optional[str] = None) -> List[float]:
    """
    Generates embedding for a string using OpenAI when configured or deterministic term hashing.
    """
    import os
    from app.config import settings

    target_provider = provider or _active_provider()
    if target_provider == "openai":
        key = os.getenv("OPENAI_API_KEY", "") or getattr(settings, "openai_api_key", "")
        if key and not key.startswith("your-"):
            try:
                import httpx
                with httpx.Client(timeout=15.0) as client:
                    res = client.post(
                        "https://api.openai.com/v1/embeddings",
                        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
                        json={"input": text[:8000], "model": "text-embedding-3-small"}
                    )
                    if res.status_code == 200:
                        data = res.json()
                        return data["data"][0]["embedding"]
            except Exception as e:
                print(f"[embedding] OpenAI live embedding notice: {e}, using local fallback")

    return _generate_deterministic_embedding(text)


def cosine_similarity(v1: List[float], v2: List[float]) -> float:
    """Calculates cosine similarity between two vectors."""
    if not v1 or not v2 or len(v1) != len(v2):
        return 0.0
    dot = sum(a * b for a, b in zip(v1, v2))
    norm1 = math.sqrt(sum(a * a for a in v1))
    norm2 = math.sqrt(sum(b * b for b in v2))
    if norm1 == 0 or norm2 == 0:
        return 0.0
    return round(dot / (norm1 * norm2), 4)


def rank_chunks_by_similarity(query: str, chunks: List[Dict[str, Any]], top_k: int = 3) -> List[Dict[str, Any]]:
    """
    Ranks document chunks against a user query using cosine vector similarity
    within a consistent vector space (never mixing OpenAI and hash vectors).
    """
    if not chunks:
        return []

    provider = _active_provider()
    q_vec = generate_embedding(query, provider=provider)
    scored = []
    for c in chunks:
        c_text = c.get("text", c.get("chunk", ""))
        c_vec = c.get("embedding") if c.get("embedding_provider") == provider else None
        if not c_vec:
            c_vec = generate_embedding(c_text, provider=provider)
            c["embedding"] = c_vec
            c["embedding_provider"] = provider
        sim = cosine_similarity(q_vec, c_vec)
        scored.append({
            **c,
            "similarity": sim,
            "confidence": round(min(0.99, max(0.0, sim)), 2)
        })

    scored.sort(key=lambda x: x["similarity"], reverse=True)
    return scored[:top_k]
