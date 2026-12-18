# ANVIX – Expanded System Architecture & Security Specification

This document details the multi-layer target architecture for ANVIX, specifying services, data boundaries, and security enforcement mechanisms.

---

## 1. High-Level Architectural Layers

```text
+-----------------------------------------------------------------------------------------+
|                                    PRESENTATION LAYER                                   |
|   Next.js 15 (React 19) • Tailwind CSS • shadcn/ui • TLDraw Canvas • Recharts Analytics  |
+-----------------------------------------------------------------------------------------+
                                             |
                   [HTTPS / WSS with Supabase JWT & X-User-Id Headers]
                                             v
+-----------------------------------------------------------------------------------------+
|                                    APPLICATION LAYER                                    |
|                                FastAPI (Python 3.12 Backend)                            |
|                                                                                         |
|   +-----------------------+  +-----------------------+  +---------------------------+   |
|   | Socratic Tutor Engine |  | Vision OCR & Canvas   |  | RAG & Ingestion Engine    |   |
|   +-----------------------+  +-----------------------+  +---------------------------+   |
|   | Quiz & Practice Gen   |  | FSRS Cognitive Twin   |  | ADA Voice Speech Pipeline |   |
|   +-----------------------+  +-----------------------+  +---------------------------+   |
+-----------------------------------------------------------------------------------------+
                           |                                   |
                           v                                   v
+------------------------------------+       +--------------------------------------------+
|         AI INFERENCE LAYER         |       |              DATA & STORAGE LAYER          |
|                                    |       |          Supabase (Managed PostgreSQL)     |
|   • Groq API (LLaMA 3.3 70B Text)  |       |   • auth.users (Identity)                  |
|   • Groq Vision (LLaMA 3.2 Vision) |       |   • documents & document_chunks (pgvector) |
|   • Whisper Speech-to-Text         |       |   • whiteboard_sessions (JSONB State)      |
|   • FastEmbed (BGE-small Embeddings|       |   • user_memory & memory_items (Notes)     |
+------------------------------------+       +--------------------------------------------+
```

---

## 2. Security & Data Isolation Protocols

1.  **Row Level Security (RLS):** All data tables (`documents`, `document_chunks`, `whiteboard_sessions`, `memory_items`, `user_memory`) must enforce `ENABLE ROW LEVEL SECURITY` with policies anchored strictly on `auth.uid() = user_id`.
2.  **API Gateway Authentication:** The FastAPI backend inspects the `Authorization: Bearer <token>` or `X-User-Id` header on every protected route. If missing or mismatched, endpoints return HTTP 401/403.
3.  **Storage Isolation:** Files stored in Supabase Storage buckets are assigned paths prefixed with `${user_id}/` to ensure pre-signed URL security and avoid cross-account file access.
4.  **Zero Frontend Secrets:** No service-role keys or AI API keys (Groq/OpenAI) are ever exposed in frontend client bundles.
