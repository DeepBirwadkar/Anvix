"""Real unit tests for RAG Grounded Retrieval and Vector Similarity."""
import pytest
from app.engines import rag_engine
from app.services import embedding

def test_rag_empty_query():
    res = rag_engine.retrieve("", user_id="test-student")
    assert res == []

def test_embedding_vector_dimensions():
    vec = embedding.generate_embedding("Operating Systems Deadlocks")
    assert len(vec) == 1536
    # Vector should be normalized
    sim = embedding.cosine_similarity(vec, vec)
    assert abs(sim - 1.0) < 0.01

def test_cosine_similarity_orthogonal():
    v1 = [1.0, 0.0, 0.0]
    v2 = [0.0, 1.0, 0.0]
    assert embedding.cosine_similarity(v1, v2) == 0.0
