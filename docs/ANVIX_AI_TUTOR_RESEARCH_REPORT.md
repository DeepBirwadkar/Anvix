# ANVIX – AI Tutor Research Report

## 1. Executive Summary
This report analyzes 11 open-source AI tutoring projects to guide the enhancement of **ANVIX** (Next-Gen Adaptive AI Learning Twin Platform). By examining interactive whiteboard tutors and document-based upload-and-learn systems, we identified high-value features compatible with ANVIX's existing React + FastAPI + Supabase architecture. The top recommendations include integrating a synced AI-voice whiteboard (inspired by HeyTutor and ai-math-tutor) and creating an adaptive, block-based study workspace (inspired by OpenTutor and StudyOnce). 

## 2. ANVIX Project Overview
ANVIX is a personalized AI learning environment targeting college and engineering students. 
*   **Current Stack**: React (Next.js), TailwindCSS, FastAPI, Supabase (Auth/PostgreSQL), and Groq for AI inference.
*   **Verified Existing Features**: Basic UI Dashboard, Document Upload & Summarization (in-memory chunks), RAG Pipeline (chatting with docs), Learning Twin (mastery tracking), and ADA Voice Assistant. A basic frontend `Whiteboard.tsx` exists but currently lacks AI integration.

## 3. Research Methodology
11 GitHub repositories were fetched using the GitHub REST API. Codebases, READMEs, and technical architectures were audited. One repository (`roshankodi/StudySync`) was unavailable (404).

---

## 4. Individual Analysis of Repositories

### A. Whiteboard Tutors

#### 1. ChatTutor (HugeCatLab)
*   **Status/License**: Active / AGPL-3.0
*   **Purpose**: Visual and interactive AI tutor focusing on STEM and math.
*   **Stack**: Vue.js, PostgreSQL
*   **Features**: Math Canvas, Mindmap generation, electronic whiteboard interaction.
*   **Relevance to ANVIX**: The concept of parsing math onto a canvas is excellent, but Vue.js doesn't map directly to ANVIX's React stack. 

#### 2. HeyTutor (kaizen403)
*   **Status/License**: Active / Unlicensed (No License Provided)
*   **Purpose**: AI whiteboard tutor that talks and draws simultaneously.
*   **Stack**: Next.js 15, React 19, Tailwind, Fireworks AI, ElevenLabs TTS, Prisma, Postgres, Konva.
*   **Features**: Coordinated streams (narrated work + scene geometry). Uses a deterministic solver to prevent hallucinated diagrams.
*   **Relevance to ANVIX**: High. The architecture separating the "Scene Engine" (deterministic) from the "Teaching Stream" (LLM + TTS) is brilliant and directly maps to ANVIX's React/Next.js stack.

#### 3. EchoAI (WhaleFell)
*   **Status/License**: Active / MIT
*   **Purpose**: Open-source LLM education platform with a whiteboard and step-by-step teaching mode.
*   **Stack**: Next.js, TypeScript, D3, Postgres, Qdrant, Drizzle.
*   **Features**: Uses an open-source DSL engine (Sciux) for vector graphics, smart step-by-step teaching, and a lesson marketplace.
*   **Relevance to ANVIX**: High. The use of a DSL to render dynamic SVGs/components via LLMs is highly efficient. MIT license allows reuse.

#### 4. Agathon (mntrushmore)
*   **Status**: Limited information. TypeScript repository. 

#### 5. ai-math-tutor (e-roy)
*   **Status**: Active / Unlicensed
*   **Purpose**: Socratic-style AI math tutor for multi-turn visual problem-solving.
*   **Stack**: Next.js, Zustand, Neon Postgres, Excalidraw, KaTeX, Vercel AI SDK.
*   **Features**: Socratic dialogue, image upload (vision parsing), math rendering, persistent skill mastery tracking.
*   **Relevance to ANVIX**: High. Excalidraw integration in React is a robust alternative to ANVIX's custom `Whiteboard.tsx`. The Socratic tracking aligns perfectly with ANVIX's "Learning Twin".

### B. Upload-and-Learn Tutors

#### 6. OpenTutor (zijinz456)
*   **Status/License**: Active / MIT
*   **Purpose**: Local-first, block-based adaptive learning workspace.
*   **Stack**: Python (FastAPI/Backend), Next.js, Docker, FSRS spaced repetition.
*   **Features**: PDF upload, auto-generated flashcards/quizzes, knowledge graph, FSRS spaced repetition.
*   **Relevance to ANVIX**: Very High. The stack is identical to ANVIX (Next.js + Python/FastAPI). The block-based adaptive workspace and knowledge graph concepts are highly relevant for the Study Workspace module.

#### 7. StudyOnce (Akshobhya-codes)
*   **Status**: Active
*   **Purpose**: Voice-first AI tutoring with celebrity personas.
*   **Stack**: Next.js 14, OpenAI GPT-4o, MiniMax Speech API.
*   **Features**: Hands-free voice sessions, auto-flashcards/quizzes, source-grounded retrieval.
*   **Relevance to ANVIX**: The voice-first UI provides great inspiration for upgrading ANVIX's ADA Voice Assistant. 

#### 8. StudySync (roshankodi)
*   *Repository unavailable (404 Not Found).*

#### 9. ExplainIt / pdf-teacher (SHARVAI101)
*   **Status**: Active
*   **Purpose**: PDF tutor with dynamic quiz generation.
*   **Stack**: React, Firebase, Node.js.
*   **Features**: Text-to-speech, dynamic quizzes, personal notes.
*   **Relevance to ANVIX**: Medium. Good product flow, but Firebase/Node.js stack differs from ANVIX.

#### 10. Tera (talocode)
*   **Status**: Active
*   **Purpose**: AI workspace for deep research and writing.
*   **Stack**: Next.js, Supabase, NextAuth.
*   **Features**: File uploads, web search, deep research, PDF exports.
*   **Relevance to ANVIX**: High architectural relevance (Next.js + Supabase). Showcases strong UI patterns for handling document limits and chat states.

#### 11. Clark AI (segunojo1)
*   **Status**: Active
*   **Purpose**: Personal study sidekick.
*   **Stack**: Next.js, React.
*   **Features**: PDF to interactive content, quizzes, flashcards.
*   **Relevance to ANVIX**: Standard implementation of RAG study features; validates ANVIX's current trajectory.

---

## 5. ANVIX Existing Codebase Audit

*   **Landing Page**: Implemented (`app/page.tsx`).
*   **Dashboard**: Implemented (`app/(dashboard)/home/page.tsx`).
*   **Study Workspace**: Implemented (`app/(dashboard)/study/page.tsx`).
*   **Document Processing & RAG**: Implemented (`docs.py`). RAG uses an in-memory `_document_chunks` store. Needs persistent vector DB (e.g., Supabase pgvector) for scalability.
*   **Learning Twin**: Partially implemented (`memory.py`). Tracks `topic_mastery`.
*   **Interactive Whiteboard**: UI Only (`Whiteboard.tsx`). Supports drawing and downloading, but has no AI vision/teaching integration.
*   **ADA Voice Assistant**: Implemented (`chat.py`). Transcribes via `voice_engine`.
*   **Authentication & Security**: Fully implemented (Supabase Auth). Replicating to `public.users` via triggers. Robust programmatic RLS applied via headers.

---

## 6. Database and Security Recommendations

1.  **Vector Storage (pgvector)**: Currently, ANVIX stores documents in an in-memory dictionary. Move `_document_chunks` to a Supabase `documents` table with a `vector` embedding column to enable semantic search via pgvector.
2.  **Row Level Security (RLS)**: Enforce RLS on the new vector tables `auth.uid() = user_id`.
3.  **Storage**: Move file storage to Supabase Storage buckets with RLS rather than keeping raw files in memory. 

---

## 7. Cost and Performance Analysis
*   **API Usage**: Using Groq keeps token inference incredibly fast and cheap/free during development. 
*   **Vector DB**: Using Supabase pgvector adds zero extra infrastructure cost since Supabase is already utilized.
*   **TTS/STT Costs**: Audio processing (ADA) using OpenAI Whisper can be costly. Recommend evaluating local Whisper deployments or free tiers if volume spikes.

---

## 8. Final Recommendations
1.  **Best Whiteboard Tutor Ref**: `kaizen403/heytutor` (for simultaneous draw + speak architecture) and `e-roy/ai-math-tutor` (for Excalidraw UI).
2.  **Best Upload-and-Learn Ref**: `zijinz456/OpenTutor` (shares exact Next.js + FastAPI stack; MIT license).
3.  **Priority 1**: Upgrade ANVIX's backend RAG to use Supabase `pgvector` instead of in-memory dictionaries.
4.  **Priority 2**: Connect the existing `Whiteboard.tsx` to the AI via Vision API (taking snapshots of the canvas and sending to Groq/LLaMA-Vision).

