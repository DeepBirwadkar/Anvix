# ANVIX – Practical Integration Roadmap & Sprint Execution Plan

This roadmap translates the research findings into 4 realistic, sequential phases designed for a student engineering team.

---

## Phase 1: High-Impact Infrastructure & Data Hardening (Weeks 1–2)
*Goal: Eliminate ephemeral in-memory state and ensure permanent multi-user data isolation.*

*   **[P1.1] Supabase pgvector Pipeline:**
    *   *Reference:* OpenTutor / Supabase Best Practices.
    *   *Task:* Run SQL migration to add `documents` and `document_chunks` with `vector(384)`.
    *   *Files Affected:* `backend/app/api/docs.py`, Supabase SQL console.
    *   *Effort:* 3 days | *Priority:* Critical.
*   **[P1.2] Knowledge Bank Persistence:**
    *   *Task:* Create `memory_items` table in Supabase and update `backend/app/api/memory.py` to write/read directly to Supabase instead of the `_memories` dictionary.
    *   *Effort:* 1 day | *Priority:* Critical.
*   **[P1.3] Active Recall Quiz Studio UI:**
    *   *Task:* Build interactive multiple-choice and flashcard interface in `frontend/src/app/(dashboard)/study/page.tsx` utilizing the existing `generate_questions` backend endpoint.
    *   *Effort:* 3 days | *Priority:* High.

---

## Phase 2: Core Study Workspace & Visualizations (Weeks 3–4)
*Goal: Provide students with a block-based study environment with auto-generated concept maps.*

*   **[P2.1] Block-Based Adaptive Workspace:**
    *   *Reference:* OpenTutor block layout.
    *   *Task:* Reconfigure the Study Workspace into collapsible cards (Overview, Key Formulas, Practice Flashcards, Q&A Chat).
    *   *Effort:* 4 days | *Priority:* High.
*   **[P2.2] Dynamic Mermaid.js Mindmaps:**
    *   *Reference:* ChatTutor.
    *   *Task:* Add a prompt pipeline in FastAPI that extracts concept hierarchies and renders Mermaid diagrams in React.
    *   *Effort:* 2 days | *Priority:* Medium.
*   **[P2.3] Multi-Format Ingestion (DOCX, Markdown, TXT):**
    *   *Reference:* StudyOnce.
    *   *Task:* Add `python-docx` and plain-text ingestion to `backend/app/api/docs.py`.
    *   *Effort:* 2 days | *Priority:* Medium.

---

## Phase 3: Interactive TLDraw AI Whiteboard (Weeks 5–6)
*Goal: Connect the whiteboard to backend AI vision models and Supabase session storage.*

*   **[P3.1] TLDraw Canvas Integration:**
    *   *Reference:* Agathon (`mntrushmore/agathon`).
    *   *Task:* Replace custom canvas in `Whiteboard.tsx` with `@tldraw/tldraw`.
    *   *Effort:* 4 days | *Priority:* High.
*   **[P3.2] Whiteboard Session Storage:**
    *   *Task:* Auto-save board JSON state to Supabase `whiteboard_sessions` table.
    *   *Effort:* 2 days | *Priority:* High.
*   **[P3.3] Socratic Vision Review (`/api/whiteboard/review`):**
    *   *Reference:* ai-math-tutor & Agathon.
    *   *Task:* Export canvas PNG snapshot -> Pass to Groq Vision API (LLaMA 3.2 Vision) -> Return step-by-step diagnostic hint.
    *   *Effort:* 3 days | *Priority:* High.

---

## Phase 4: Cognitive Twin Personalization & Voice (Weeks 7–8)
*Goal: Upgrade cognitive retention modeling and deploy hands-free Socratic voice interaction.*

*   **[P4.1] FSRS Spaced Repetition Engine:**
    *   *Reference:* OpenTutor (py-fsrs).
    *   *Task:* Replace legacy SM-2 with FSRS algorithm in `backend/app/engines/learning_twin.py`.
    *   *Effort:* 3 days | *Priority:* Medium.
*   **[P4.2] Hands-Free ADA Voice Loop:**
    *   *Reference:* StudyOnce.
    *   *Task:* Add continuous voice dialogue mode with live audio waveforms.
    *   *Effort:* 3 days | *Priority:* Medium.
