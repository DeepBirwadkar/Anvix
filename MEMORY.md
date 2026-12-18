# MEMORY.md

# Anvix Project Memory

## Project Identity

**Project Title:** Anvix – Next-Gen Adaptive AI Learning Twin Platform

**Project Type:** Academic, non-sponsored project

## Team

| Sr. No. | Name | Roll No. | Enrollment No. |
|---|---|---:|---|
| 1 | Birwadkar Deep Dinesh | 2509 | 24111000401 |
| 2 | Kudu Harshali Jitendra | 2531 | 24111000426 |
| 3 | Pawar Ritik Santosh | 2547 | 24111000443 |
| 4 | Yadav Ambuj Shyampat | 2563 | 24111000460 |

## Project Vision

Anvix is an AI-driven **Learning Twin** platform designed to create a personalized cognitive profile for a student.

The platform focuses on:
- Memory retention tracking
- Personalized revision
- Handwritten-note OCR
- Voice explanations
- Dynamic 3D visualizations
- Interactive scenario simulations
- Subjective answer evaluation
- Exam Readiness tracking

## Problem

Current digital learning tools mainly provide static content rather than personalized mentorship.

The identified problems include:
- Generic AI tools provide instant answers without understanding weak areas or memory retention.
- Students lack practical scenario testing.
- Handwritten notes are not easily processed.
- Complex topics lack real-time visual aids.

## Literature Survey / Gap

### Existing Systems

**Generic AI Chatbots**
- Fast question answering
- Limited long-term memory
- Hallucination concerns
- Lack integrated 3D/whiteboard aids

**Traditional LMS**
- Basic content hosting
- No adaptive intelligence
- No integrated personalized revision planner

**Static Quiz & OCR Apps**
- Fixed MCQs
- Limited subjective answer-logic evaluation
- Limited practical scenario understanding

### Identified Gap

There is a gap for a single platform combining:
- Memory retention tracking
- OCR note parsing
- 3D visual aids
- Interactive scenario evaluation

## Main Objectives

1. Build a personalized AI Learning Twin that tracks memory decay and weak areas.
2. Integrate a RAG pipeline for textbook-based explanations.
3. Develop an OCR engine for handwritten notes and structured study guides.
4. Implement interactive scenario simulations for practical roleplay evaluation.
5. Provide dynamic 3D visualizations and whiteboards.
6. Build an ML Answer Evaluator for subjective logical reasoning.

## Five Main Engines

### 1. Learning Twin Core
Tracks memory retention and creates dynamic revision schedules.

### 2. Multimodal OCR Engine
Converts uploaded PDFs and handwritten notes into study guides.

### 3. Interactive Scenario Simulator
Evaluates practical understanding through AI roleplay simulations.

### 4. Visual 3D Canvas
Provides interactive 3D models and whiteboards for complex topics.

### 5. Logic Dashboard
Evaluates subjective answer depth and displays Exam Readiness scores.

## Technology Stack

### Frontend
- React.js
- Tailwind CSS
- Shadcn UI
- Recharts
- Fabric.js

### Backend
- Python
- FastAPI

### Database & Authentication
- Supabase
- PostgreSQL
- Supabase Vector DB

### AI & Voice
- OpenAI API
- Groq AI
- Whisper API

### OCR & Vision
- Groq Vision API
- Cloud Vision API

### Development & Tools
- Visual Studio Code
- Supabase Studio
- Git
- GitHub
- Figma
- Google Chrome

## Hardware Requirements

### Development
- Laptop / PC
- Intel i5/i7
- 8GB–16GB RAM
- SSD

### Testing
- Smartphone or laptop
- Camera
- Internet connection

## Expected Outcome

A web platform that allows students to:
- Upload handwritten notes
- Interact through real-time voice
- View 3D diagrams
- Practice skills using scenario simulations
- Track Exam Readiness scores

## Future Scope

- LMS integration through APIs
- AI technical viva examinations
- AR/VR support for 3D models

## Important Project Terminology

- Learning Twin
- Memory Retention
- Memory Decay
- RAG
- OCR
- Multimodal AI
- Scenario Simulation
- 3D Visualization
- Whiteboard
- Logic Evaluation
- Exam Readiness

## Core Architecture Decisions & System Upgrades (2026)

### 1. Multi-Format File Ingestion Engine
- Supported native parsing: PDF (`pypdf`), DOCX (`python-docx`), PPTX (`python-pptx`), XLSX & CSV (`pandas`), plain text/code (`utf-8` / `latin-1`), and images (`Groq Vision` / Tesseract OCR).
- Unified chunking: 800-word sliding windows with 100-word overlap for high semantic recall in RAG.
- Multi-document comparison: computes shared themes, contrasting concepts, and unified exam matrices.

### 2. YouTube Learning Pipeline & Transparency
- Engine: Uses `youtube-transcript-api` to legally extract spoken subtitles and timestamps.
- Zero-Hallucination Policy: Never claims to have "watched" or "viewed" video streams. Always states clearly: *"Generated strictly from video transcript and subtitle metadata."*

### 3. Multi-Provider AI Gateway & Secret Security
- Supported Providers: Grok (`xAI` api.x.ai/v1), Groq (`openai/gpt-oss-120b`, `llama-3.3-70b-versatile`), and OpenAI (`gpt-4o-mini`).
- All secrets (`XAI_API_KEY`, `GROQ_API_KEY`, `OPENAI_API_KEY`, `STRIPE_SECRET_KEY`) strictly maintained server-side. Zero exposure to frontend bundles.

### 4. Free vs. Pro Entitlements & Server-Authoritative Credits
- Centralized configuration: `backend/app/services/plan_config.py`.
- Free tier: 10,000 monthly credits (~50 requests), 5MB file cap, 3 files/month, 50MB storage, basic summaries and MCQs.
- Pro tier: 100,000 monthly credits (~500 requests), 50MB file cap, 50 files/month, 5GB storage, 8-part summaries, multi-tier questions (2/4/6-mark & viva), YouTube ingestion, OCR, and multi-file RAG.
- Strict enforcement: Backend returns `403 UPGRADE_REQUIRED` or `403 USAGE_LIMIT_REACHED` before expensive AI operations.

### 5. Stripe Billing in Test Mode
- Subscriptions managed through Stripe Checkout and Stripe Customer Portal.
- Webhook endpoint (`/api/billing/webhook`) requires valid HMAC signatures (`stripe.Webhook.construct_event`).
- Synchronization is idempotent and updates both Supabase `subscriptions` table and local dev caches.

### 6. Exam Readiness Metric Transparency
- Exam Readiness is modeled as an estimated retention metric derived from Learning Twin cognitive decay curves, quiz results, and topic familiarity.
- Required UI disclaimer: *"Estimated learning metric based on your study activity and retention. Not an official exam score."*

### 7. Supabase Database Schema & Resilient Fallback
- Migration `008_usage_and_billing.sql` adds tables: `subscriptions`, `ai_usage`, `usage_periods`, and metadata columns to `documents`.
- Database client implements in-memory dev cache fallback for offline testing or when placeholder Supabase credentials are used, preventing system crashes.
