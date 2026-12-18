# ANVIX – Detailed Feature Comparison & Benchmark Matrix

This document provides a fine-grained comparative evaluation of the 11 audited open-source AI tutoring repositories alongside ANVIX's current implementation and target milestones.

---

## 1. Comprehensive Feature Breakdown

| Evaluated Dimension | ChatTutor | HeyTutor | EchoAI | Agathon | ai-math-tutor | OpenTutor | StudyOnce | StudySync | ExplainIt | Tera | Clark AI | **ANVIX (Current)** | **ANVIX (Target)** |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Interactive Whiteboard** | Yes | Yes | Yes | Yes | Yes | No | No | Unverified | No | No | No | Partial (UI only) | **Yes (TLDraw + AI)** |
| **Voice & Speech Tutoring** | No | Yes | No | Yes | No | No | Yes | Unverified | Yes | No | No | **Yes (ADA Engine)** | **Yes (Socratic ADA)** |
| **PDF Document Upload** | No | No | No | No | Partial | Yes | Yes | Unverified | Yes | Yes | Yes | **Yes** | **Yes (Multi-Format)** |
| **RAG Vector Search** | No | No | Partial | No | No | Yes | Partial | Unverified | No | Yes | Partial | Partial (In-Memory) | **Yes (pgvector)** |
| **Step-by-Step Problem Solver**| Yes | Yes | Yes | Yes | Yes | Yes | No | Unverified | Partial | Yes | No | **Yes** | **Yes** |
| **LaTeX / Formula Rendering** | Yes | Yes | Yes | Partial | Yes | Yes | No | Unverified | No | Partial | No | Partial | **Yes (KaTeX)** |
| **Auto-Generated Quizzes** | No | No | No | No | No | Yes | Yes | Unverified | Yes | No | Yes | Partial (Backend) | **Yes (Studio UI)** |
| **Cognitive Modeling / Twin** | No | No | No | No | Yes | Yes | No | Unverified | No | No | No | **Yes (SM-2)** | **Yes (FSRS Engine)** |
| **Spaced Repetition Scheduler**| No | No | No | No | No | Yes (FSRS)| No | Unverified | No | No | No | **Yes (SM-2)** | **Yes (FSRS Engine)** |
| **Supabase Integration** | No | No | No | Yes | No | No | No | Unverified | No | Yes | No | **Yes (Auth/Postgres)**| **Yes (Native pgvector)**|
| **Multi-Turn Socratic Guidance**| No | Yes | Yes | Yes | Yes | Yes | No | Unverified | No | No | No | Partial | **Yes** |
| **Handwritten OCR Vision** | No | No | No | Yes | Yes | No | No | Unverified | No | No | No | No | **Yes (Groq Vision)** |
| **Mindmap Generation** | Yes | No | Yes | No | No | Yes | No | Unverified | No | No | No | No | **Yes (Mermaid.js)** |
| **Open-Source License** | AGPL-3.0| None | **MIT** | None | None | **MIT** | None | Unverified | None | None | None | Proprietary | *Hybrid Core* |

*Legend: Yes = Fully Verified; Partial = Limited / Prototype; No = Not Implemented; Unverified = Repository Inaccessible.*

---

## 2. Key Architecture Insights by Module

### A. Interactive Whiteboard Module
*   **Most Relevant:** `mntrushmore/agathon` (TLDraw + Supabase) & `kaizen403/heytutor` (Dual-Stream synchronization).
*   **Key Finding:** Building a custom HTML5 canvas with Fabric.js introduces high maintenance. Adopting **TLDraw** gives ANVIX an out-of-the-box infinite canvas with native React 19 support, free-hand pencil smoothing, math shapes, and JSON export that saves directly to Supabase `whiteboard_sessions`.

### B. Study Workspace & Document Ingestion
*   **Most Relevant:** `zijinz456/OpenTutor` & `talocode/tera`.
*   **Key Finding:** `OpenTutor` runs the exact same stack (FastAPI backend + Next.js frontend). Its block-based study cards (Summary, Key Terms, Flashcards, Quiz) provide the ideal visual upgrade for ANVIX's Study page.

### C. ADA Voice Assistant
*   **Most Relevant:** `Akshobhya-codes/StudyOnce` & `kaizen403/heytutor`.
*   **Key Finding:** Hands-free voice sessions with audio waveforms and automatic speech re-triggering dramatically boost student engagement compared to push-to-talk buttons.
