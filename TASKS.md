# TASKS.md

# Anvix – Next-Gen Adaptive AI Learning Twin Platform

## Project Tasks

### 1. Project Setup
- [x] Create React.js frontend project (Next.js 14 App Router)
- [x] Configure Tailwind CSS & Design Tokens
- [x] Configure Shadcn UI & Lucide icons
- [x] Set up FastAPI backend
- [x] Set up Supabase PostgreSQL database
- [x] Configure Git and GitHub repository
- [x] Set up development environment in VS Code

### 2. Learning Twin Core
- [x] Create student cognitive profile
- [x] Track memory retention (decay curves)
- [x] Identify weak topics
- [x] Create adaptive revision schedules
- [x] Build Exam Readiness tracking (with explicit estimated disclaimer)

### 3. Multimodal OCR Engine
- [x] Support PDF uploads
- [x] Support handwritten note uploads
- [x] Integrate OCR/Vision processing (Groq Vision / Tesseract fallback)
- [x] Convert extracted content into structured study guides
- [x] Store processed study material

### 4. RAG-Based Learning
- [x] Create document ingestion pipeline (multi-format extraction & 800-word chunking)
- [x] Generate document embeddings (Supabase vector / TF-IDF local fallback)
- [x] Store vectors in Supabase Vector DB
- [x] Retrieve relevant textbook content
- [x] Generate textbook-based explanations with source citations

### 5. Interactive Scenario Simulator
- [x] Design practical scenario flows
- [x] Implement AI roleplay
- [x] Evaluate student responses
- [x] Track practical understanding

### 6. Visual 3D Canvas & Whiteboard
- [x] Integrate Fabric.js whiteboard
- [x] Create interactive technical visualizations
- [x] Add dynamic 3D visualization support
- [x] Enable students to interact with visual models

### 7. Logic Dashboard & Home
- [x] Create subjective answer evaluation
- [x] Evaluate answer depth and logical reasoning
- [x] Generate Exam Readiness scores with transparent disclaimers
- [x] Display learning progress using Recharts
- [x] Dashboard Home usage & subscription widget

### 8. AI Provider Layer & Voice
- [x] AI Gateway abstraction (Grok via xAI, Groq, OpenAI)
- [x] Server-side secret isolation (no keys exposed to client)
- [x] Add Whisper voice-to-text
- [x] Implement real-time voice interaction
- [x] 8-part synthesis summary generator
- [x] Multi-format exam question generator (2-mark, 4-mark, 6-mark, MCQ, Viva)

### 9. Unified AI Study Workspace & File Ingestion
- [x] Drag-and-drop multi-file uploader
- [x] Multi-format extraction: PDF (`pypdf`), DOCX (`python-docx`), PPTX (`python-pptx`), XLSX/CSV (`pandas`), TXT, Images (OCR)
- [x] Document Library with status tracking, search, and action triggers
- [x] YouTube video link ingestion via `youtube-transcript-api` (honest transcript extraction)
- [x] Document compare and grounded RAG document chat

### 10. Free + Pro Subscription & Entitlements
- [x] Centralized plan configuration (`plan_config.py`)
- [x] Server-authoritative credit usage tracking (`usage_service.py`)
- [x] Feature gating with 403 `UPGRADE_REQUIRED` and quota enforcement
- [x] Responsive Upgrade Modal (`UpgradeModal.tsx`)
- [x] Billing page (`/billing`) with real-time usage progress gauges
- [x] Pricing page (`/pricing`) with Free vs. Pro comparison and billing toggles

### 11. Stripe Integration (Test Mode)
- [x] Stripe Checkout session creation for Monthly and Yearly Pro
- [x] Stripe Customer Portal integration
- [x] HMAC-signed webhook verification (`checkout.session.completed`, `customer.subscription.*`, `invoice.*`)
- [x] Idempotent subscription state synchronization to Supabase / memory cache
- [x] Safe developer simulation endpoint (`/dev-simulate-pro`)

### 12. Authentication & Database
- [x] Implement Supabase authentication
- [x] Create required database tables (`subscriptions`, `ai_usage`, `usage_periods`, `documents`)
- [x] Configure Row Level Security where required
- [x] Store student progress, learning data, and usage records
- [x] Migration script `008_usage_and_billing.sql`

### 13. Testing & Verification
- [x] Test PDF and handwritten-note processing
- [x] Test multi-format file extraction (PDF, DOCX, PPTX, XLSX, TXT)
- [x] Test OCR accuracy
- [x] Test AI explanations, summaries, and exam questions
- [x] Test YouTube transcript fetching and failure handling
- [x] Test revision scheduling and Learning Twin overview
- [x] Test scenario simulations
- [x] Test answer evaluation
- [x] Test Stripe checkout, portal, and webhook endpoints
- [x] Test Free vs. Pro quota limits and gating
- [x] Test responsive UI across desktop, tablet, and mobile
- [x] End-to-end integration test suite (`test_workspace_and_billing.py` - 100% pass)
- [x] Next.js production build (`npm run build` - 100% pass)

### 14. Documentation
- [x] Prepare project documentation (`PRD.md`)
- [x] Prepare system architecture (`ARCHITECTURE.md`)
- [x] Prepare coding & security guidelines (`RULES.md`)
- [x] Prepare design tokens & UI guidelines (`DESIGN.md`)
- [x] Prepare task checklist (`TASKS.md`)
- [x] Record permanent architectural decisions (`MEMORY.md`)

## Future Scope Tasks
- [ ] LMS integration through LTI / Canvas / Google Classroom
- [ ] AI technical viva live conversational audio streaming
- [ ] WebXR AR/VR immersion for 3D engineering models
