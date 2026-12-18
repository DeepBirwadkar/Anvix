"""
Grounded RAG (Retrieval-Augmented Generation) Engine for Anvix.
Retrieves matching chunks from user-uploaded study materials,
computes semantic vector embeddings (cosine similarity) and lexical overlap,
and returns grounded citations.
Zero fake documents. If no documents are uploaded, returns an empty result set.
"""
import re
from typing import List, Dict, Any, Optional
from app.middleware.auth import is_same_user, normalize_user_id


def retrieve(
    query: str,
    user_id: Optional[str] = None,
    doc_id: Optional[str] = None,
    top_k: int = 3
) -> List[Dict[str, Any]]:
    """
    Retrieve top-k relevant document chunks grounded with exact filenames,
    chunk indices, vector cosine similarity, and semantic confidence scores.
    Strictly scoped to authenticated user_id; returns [] if user_id is empty/anonymous.
    """
    if not query or not query.strip() or not user_id:
        return []
    norm_uid = normalize_user_id(user_id)
    if not norm_uid:
        return []

    from app.api import docs as docs_api
    from app.database import supabase
    from app.services import embedding

    candidate_chunks = []

    # 1. Search in-memory / local document index strictly scoped to user
    if doc_id:
        doc = docs_api._get_document_record(doc_id)
        if not doc or not is_same_user(doc.get("user_id"), user_id):
            return []
        title = doc.get("filename", "Document")
        for c in docs_api._document_chunks.get(doc_id, []):
            candidate_chunks.append({**c, "doc_title": title, "doc_id": doc_id})
    else:
        for d_id, doc in docs_api._documents.items():
            if is_same_user(doc.get("user_id"), user_id):
                title = doc.get("filename", "Document")
                chunks = docs_api._document_chunks.get(d_id, [])
                for c in chunks:
                    candidate_chunks.append({**c, "doc_title": title, "doc_id": d_id})

    # 2. Check Supabase document_chunks scoped strictly to user's documents
    if not candidate_chunks and supabase:
        try:
            docs_q = supabase.table("documents").select("id, filename").eq("user_id", norm_uid)
            if doc_id:
                docs_q = docs_q.eq("id", doc_id)
            docs_res = docs_q.execute()
            user_doc_map = {d["id"]: d.get("filename", "Stored Material") for d in (docs_res.data or [])}

            if user_doc_map:
                query_builder = supabase.table("document_chunks").select("id, document_id, chunk, page_number")
                if doc_id:
                    query_builder = query_builder.eq("document_id", doc_id)
                else:
                    query_builder = query_builder.in_("document_id", list(user_doc_map.keys()))

                res = query_builder.limit(100).execute()
                if res and res.data:
                    for row in res.data:
                        d_id = row.get("document_id")
                        if d_id in user_doc_map:
                            candidate_chunks.append({
                                "id": row.get("id"),
                                "text": row.get("chunk", ""),
                                "page": row.get("page_number", 1),
                                "doc_title": user_doc_map[d_id],
                                "doc_id": d_id
                            })
        except Exception as e:
            print(f"[rag_engine] Supabase chunk query notice: {e}")

    if not candidate_chunks:
        return []

    # 3. Vector semantic ranking via embedding service
    ranked = embedding.rank_chunks_by_similarity(query, candidate_chunks, top_k=top_k * 2)

    # 4. Token overlap calculation for hybrid confidence & relevance threshold
    query_clean = re.sub(r'[^\w\s]', ' ', query.lower())
    query_tokens = [w for w in query_clean.split() if len(w) > 2]
    if not query_tokens:
        query_tokens = query.lower().split()
    query_token_set = set(query_tokens)

    results = []
    for c in ranked:
        text = c.get("text", c.get("chunk", ""))
        title = c.get("doc_title", c.get("title", "Document"))
        full_content = (text + " " + title).lower()
        chunk_words = re.findall(r'\w+', full_content)
        chunk_word_set = set(chunk_words)

        overlap_tokens = query_token_set.intersection(chunk_word_set)
        overlap_count = len(overlap_tokens)
        sim = float(c.get("similarity", 0.0))

        # Drop completely irrelevant chunks unless explicitly querying a tiny targeted document
        if sim <= 0.05 and overlap_count == 0 and not (doc_id and len(candidate_chunks) <= 3):
            continue

        coverage = overlap_count / max(1, len(query_token_set))
        confidence = round(min(0.99, max(0.05, (sim * 0.70) + (coverage * 0.30))), 2)

        snippet = text[:200] + ("..." if len(text) > 200 else "")
        results.append({
            "id": c.get("id", c.get("doc_id", "chunk")),
            "title": title,
            "doc_title": title,
            "doc_id": c.get("doc_id"),
            "page": c.get("page", c.get("chunk_index", 1)),
            "content": text,
            "text": text,
            "snippet": snippet,
            "confidence": confidence,
            "similarity": sim,
            "overlap": overlap_count
        })

    return results[:top_k]
