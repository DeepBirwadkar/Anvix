# ANVIX – Prioritized Integration Roadmap

### Phase 1: High-Impact, Low-Complexity (Immediate)
**Goal:** Stabilize core learning mechanics and replace temporary in-memory systems.
1.  **Persistent RAG System**: Migrate `_documents` and `_document_chunks` in `docs.py` to a Supabase Postgres table with `pgvector`. (Ref: *OpenTutor*)
2.  **Quiz Generation UI**: Connect the existing backend `generate_questions` endpoint in `docs.py` to a frontend React component. (Ref: *Clark AI*)

### Phase 2: Core Learning Experience (Next 30 Days)
**Goal:** Deepen the learning experience using existing material.
1.  **Block-based Workspace**: Enhance the Study Workspace to allow users to save notes, flashcards, and AI responses as distinct "blocks". (Ref: *OpenTutor*)
2.  **Socratic Dialogue Enforcement**: Update system prompts in `ai_gateway.py` to refuse giving direct answers, forcing a step-by-step Socratic teaching method. (Ref: *ai-math-tutor*)

### Phase 3: Interactive Learning (Next 60 Days)
**Goal:** Make learning visual.
1.  **AI-Powered Whiteboard**: Extend `Whiteboard.tsx` with a "Ask AI" button that captures a base64 image of the canvas, sends it to a Vision LLM (e.g. LLaMA-Vision via Groq), and returns an explanation.
2.  **Sync Voice & Canvas**: Allow the ADA assistant to trigger drawing events or highlight regions of the whiteboard while speaking. (Ref: *HeyTutor*)

### Phase 4: Advanced Personalization (Future)
**Goal:** Master the "Learning Twin".
1.  **Spaced Repetition Integration**: Introduce algorithms (like FSRS) to schedule flashcard and quiz reviews automatically based on the user's `topic_mastery` scores. (Ref: *OpenTutor*)
