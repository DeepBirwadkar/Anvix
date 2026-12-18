# ANVIX – Proposed Architecture

## Core Conceptual Modules

### Frontend (React/Next.js)
*   **Study Workspace**: The primary environment holding the PDF viewer, Chat interface, and generated block-based notes.
*   **Interactive Whiteboard**: Enhanced `Whiteboard.tsx` with Vision-API capability.
*   **Learning Twin Dashboard**: Data visualization (Recharts) mapping student mastery.

### Backend (Python/FastAPI)
*   **Document Service (`docs.py`)**: Handles upload, text extraction, and vectorization via pgvector.
*   **Chat/Tutor Service (`chat.py`)**: RAG logic and ADA Voice processing.
*   **Analytics Service (`memory.py`)**: Updates `topic_mastery` and triggers spaced repetition schedules.

## Data Flow: Document-Based Tutoring
```mermaid
graph TD
    A[Student Uploads PDF] --> B[Frontend API Call]
    B --> C[FastAPI docs.py]
    C --> D[Extract Text & Chunk]
    D --> E[Generate Embeddings]
    E --> F[(Supabase pgvector)]
    A2[Student Asks Question] --> B2[FastAPI chat.py]
    B2 --> C2[Embed Query & Vector Search]
    C2 --> F
    F --> D2[Retrieve Top K Chunks]
    D2 --> E2[Groq LLM Generation]
    E2 --> F2[Frontend Response]
```

## Security & Database Schema (Supabase)
Proposed additions to the Supabase Database to support this architecture:

1.  **`documents`**: `id`, `user_id` (FK to auth.users), `title`, `created_at`.
2.  **`document_chunks`**: `id`, `document_id` (FK), `user_id`, `content`, `embedding` (vector).
3.  **`study_sessions`**: `id`, `user_id`, `topic`, `duration`, `mastery_delta`.

*All tables must strictly implement Row Level Security (RLS) verifying `auth.uid() = user_id`.*
