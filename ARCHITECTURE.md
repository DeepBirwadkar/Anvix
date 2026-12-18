# ANVIX - System Architecture Document
## Next-Gen Adaptive AI Learning Twin Platform

**Version:** 1.0  
**Last Updated:** September 2026  
**Architecture Owner:** Deep Dinesh Birwadkar  
**Status:** Design Phase

---

## 1. ARCHITECTURAL OVERVIEW

### 1.1 System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                     CLIENT LAYER                            │
├─────────────────────┬─────────────────────┬─────────────────┤
│   Web Frontend      │   Mobile App        │   Admin Panel    │
│   (React.js)        │   (React Native)    │   (React)        │
└──────────┬──────────┴──────────┬──────────┴─────────┬────────┘
           │                     │                    │
           │         API Gateway (FastAPI)           │
           │                     │                    │
┌──────────▼─────────────────────▼────────────────────▼────────┐
│                    API LAYER (FastAPI)                       │
├──────────────────────────────────────────────────────────────┤
│ Routes:                                                      │
│ ├─ /api/auth/*              (Authentication)                │
│ ├─ /api/profile/*           (User Profile)                  │
│ ├─ /api/learning/*          (Learning Twin Core)            │
│ ├─ /api/ocr/*               (OCR Engine)                    │
│ ├─ /api/scenario/*          (Scenario Simulator)            │
│ ├─ /api/visualization/*     (3D Canvas)                     │
│ ├─ /api/dashboard/*         (Analytics & Logic)             │
│ └─ /api/voice/*             (Voice Processing)              │
└──────────┬──────────────────────────────────────────────────┘
           │
┌──────────▼─────────────────────────────────────────────────┐
│              SERVICE & BUSINESS LOGIC LAYER                │
├──────────────────────────────────────────────────────────────┤
│ ├─ AuthService                                             │
│ ├─ LearningTwinService                                     │
│ ├─ OCRService                                              │
│ ├─ AIReasoningService (RAG Pipeline)                       │
│ ├─ ScenarioEvaluationService                               │
│ ├─ AnalyticsService                                        │
│ ├─ VoiceProcessingService                                  │
│ └─ NotificationService                                     │
└──────────┬────────────────────────────────────────────────┘
           │
┌──────────▼──────────┬────────────────────┬──────────────────┐
│                     │                    │                  │
▼                     ▼                    ▼                  ▼
External AI APIs  Database Layer     Cache Layer       Storage
├─ OpenAI API      ├─ PostgreSQL      ├─ Redis          ├─ S3
├─ Groq LLM        ├─ Vector DB       ├─ Memcached      ├─ CDN
├─ Whisper API     └─ Document DB     └─ Session Store  └─ File
└─ Vision APIs                                             Store
```

### 1.2 Architecture Style
- **Microservices-oriented:** Loosely coupled, independently deployable services
- **Event-driven:** Async processing for heavy workloads (OCR, video generation)
- **API-first:** RESTful APIs as primary interface
- **Cloud-native:** Stateless, containerized, auto-scaling

---

## 2. TECHNOLOGY STACK

### 2.1 Frontend Stack

#### Core Framework
- **React.js** (v18+)
  - Component-based architecture
  - Hooks for state management
  - React Router for navigation

#### UI & Styling
- **Tailwind CSS** - Utility-first CSS framework
- **Shadcn UI** - Pre-built accessible components
- **Radix UI** - Headless UI primitives

#### Data Visualization
- **Recharts** - React chart library for analytics dashboards
- **Chart.js** - Advanced charting (alternatives for complex charts)
- **Three.js** - 3D rendering for visualizations
- **Babylon.js** - Alternative 3D engine with better physics

#### Canvas & Drawing
- **Fabric.js** - Interactive whiteboard canvas
- **DrawingBoard.js** - Alternative drawing library
- **Konva.js** - HTML5 2D canvas library

#### State Management
- **Zustand / Jotai** - Lightweight state management
- **React Query** - Server state management, caching
- **Context API** - For global UI state

#### Form & Validation
- **React Hook Form** - Efficient form handling
- **Zod** - TypeScript-first schema validation

#### Build & Package
- **Vite** - Fast build tool
- **npm/yarn** - Package management
- **ESLint, Prettier** - Code quality

### 2.2 Backend Stack

#### Framework
- **FastAPI** (Python 3.10+)
  - Async/await support
  - Automatic API documentation (Swagger)
  - Built-in validation

#### Database
- **Supabase** (PostgreSQL wrapper)
  - PostgreSQL for relational data
  - pgvector extension for vector embeddings
  - Built-in authentication
  - Real-time subscriptions

#### Vector Database
- **Supabase pgvector** for embeddings (RAG)
- Alternative: Pinecone / Weaviate

#### ORM & Database Tools
- **SQLAlchemy** - Python ORM
- **Alembic** - Database migrations
- **psycopg2-binary** - PostgreSQL adapter

#### Caching
- **Redis** - In-memory cache for sessions, hot data
- **Supabase caching** - Built-in HTTP caching

#### Async Task Queue
- **Celery** - Distributed task queue
- **Redis** - Message broker for Celery
- Tasks: OCR processing, email, file generation

#### Authentication & Authorization
- **PyJWT** - JWT token handling
- **python-jose** - JOSE standards
- **passlib** - Password hashing
- **Supabase Auth** - Built-in authentication

#### AI & ML Libraries
- **OpenAI Python SDK** - For GPT API calls
- **Groq SDK** - For Groq LLM inference
- **LangChain** - For RAG pipeline orchestration
- **Sentence-Transformers** - For embeddings
- **PyPDF2 / pdfplumber** - PDF processing
- **pytesseract / easyocr** - OCR processing
- **SpeechRecognition** - Speech to text backup
- **pydub** - Audio processing

#### API & Web Tools
- **python-multipart** - File upload handling
- **httpx** - Async HTTP client
- **aiofiles** - Async file operations

#### File Storage
- **boto3** - AWS S3 integration for file storage
- **python-dotenv** - Environment configuration

#### Logging & Monitoring
- **python-logging** - Built-in logging
- **sentry-sdk** - Error tracking
- **prometheus-client** - Metrics collection

#### Testing
- **pytest** - Testing framework
- **pytest-asyncio** - Async test support
- **pytest-cov** - Coverage reporting

### 2.3 DevOps & Deployment

#### Containerization
- **Docker** - Container creation
- **Docker Compose** - Local development orchestration

#### Cloud Platform
- **Supabase** - Managed PostgreSQL, Auth, Storage
- **Vercel / Railway** - Frontend & API deployment
- **AWS S3** - File storage
- **CloudFlare** - CDN & DDoS protection

#### CI/CD
- **GitHub Actions** - Automated testing & deployment
- **Git** - Version control
- **GitHub** - Repository hosting

#### Monitoring & Logging
- **Sentry** - Error tracking
- **LogRocket** - Frontend monitoring
- **Datadog** (optional) - Full-stack monitoring

---

## 3. CORE ARCHITECTURAL COMPONENTS

### 3.1 Learning Twin Core Engine

#### Responsibility
- Track student learning progress
- Calculate memory decay using spaced repetition
- Identify weak areas
- Generate revision schedules
- Maintain cognitive profile

#### Key Data Models
```python
class LearningTwinProfile:
    user_id: UUID
    subject: str
    topic: str
    last_reviewed: datetime
    memory_strength: float  # 0-1 (0=forgotten, 1=perfect recall)
    accuracy: float  # 0-1 (based on recent performance)
    next_review_date: datetime
    review_count: int
    creation_date: datetime

class LearningInteraction:
    interaction_id: UUID
    user_id: UUID
    topic_id: UUID
    interaction_type: str  # "quiz", "scenario", "q&a", "revision"
    response_text: str
    is_correct: bool
    reasoning_quality: float  # 0-1
    time_spent: int  # seconds
    timestamp: datetime
```

#### Algorithm: SM-2 Spaced Repetition
```
For each review:
1. If correct answer:
   - Increase ease factor: EF' = EF + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02))
   - Calculate interval: I = Previous_Interval * EF
   - Next review: today + I days

2. If incorrect answer:
   - Reset interval to 1 day
   - Keep ease factor same
   - Next review: tomorrow

Where:
- grade = quality of answer (0-5 scale)
- EF = ease factor (how easy topic is, initial = 2.5)
- I = inter-repetition interval (days)
```

#### Component Diagram
```
┌──────────────────────────────────┐
│  Learning Twin Service           │
├──────────────────────────────────┤
│ ├─ MemoryCalculator              │
│ │  └─ SM-2 Algorithm             │
│ ├─ WeakAreaDetector              │
│ │  └─ Threshold: <70% accuracy   │
│ ├─ RevisionScheduler             │
│ │  └─ Spaced repetition dates    │
│ ├─ CognitiveProfileBuilder       │
│ │  └─ Strength metrics           │
│ └─ ProgressTracker               │
│    └─ Historical analysis        │
└────────────┬─────────────────────┘
             │
     ┌───────▼────────┐
     │ Database       │
     │ (Supabase)     │
     └────────────────┘
```

### 3.2 Multimodal OCR Engine

#### Responsibility
- Process uploaded images and PDFs
- Recognize handwritten text
- Extract structured content
- Generate study guides
- Link to curriculum

#### Technology Stack
- **Primary:** EasyOCR (supports 80+ languages, good for handwriting)
- **Secondary:** Tesseract (fast, local processing)
- **Vision API:** Google Cloud Vision or Groq Vision (fallback, high accuracy)

#### Processing Pipeline
```
Input (Image/PDF)
    ↓
[PDF → Images Converter]
    ↓
[Image Preprocessing]
├─ Grayscale conversion
├─ Noise reduction
├─ Deskewing (rotation correction)
└─ Contrast enhancement
    ↓
[OCR Engine (EasyOCR)]
    ├─ Extract text with coordinates
    ├─ Confidence scoring
    └─ Layout detection
    ↓
[Post-Processing]
├─ Spell checking
├─ Content structuring (headings, bullets)
└─ Formula/diagram detection
    ↓
[AI Content Organization]
├─ Categorize: Definition, Formula, Example, Key Point
├─ Generate study guide
└─ Create searchable index
    ↓
Output (Structured Study Guide)
```

#### Key Classes
```python
class OCRRequest:
    file_id: str
    file_type: str  # "pdf" or "image"
    subject: str
    language: str  # "en" or "mr"
    processing_status: str  # "pending", "processing", "completed"

class ExtractedContent:
    content_id: UUID
    request_id: str
    raw_text: str
    structured_sections: List[Section]
    confidence_score: float
    extracted_metadata: dict

class Section:
    type: str  # "heading", "definition", "formula", "example"
    content: str
    confidence: float
```

### 3.3 RAG Pipeline (Retrieval-Augmented Generation)

#### Purpose
- Ensure 100% textbook-accurate explanations
- Prevent AI hallucinations
- Ground answers in curriculum

#### Architecture
```
User Query
    ↓
[Query Embedding]
(Sentence-Transformer converts query to vector)
    ↓
[Vector Similarity Search]
(Find similar content in Vector DB)
    ↓
[Context Retrieval]
(Top 3-5 relevant documents/sections)
    ↓
[Prompt Construction]
"Given this context: [retrieved_content]
Answer: [user_query]"
    ↓
[LLM Processing]
(OpenAI GPT-4 / Groq LLM)
    ↓
[Response Generation]
(Grounded, accurate explanation)
    ↓
Output
```

#### Vector Database Schema
```sql
CREATE TABLE knowledge_base (
    id UUID PRIMARY KEY,
    subject VARCHAR,
    topic VARCHAR,
    content TEXT,
    source VARCHAR,  -- textbook, lecture note, etc
    embedding vector(1536),  -- OpenAI embedding size
    created_at TIMESTAMP
);

CREATE INDEX ON knowledge_base USING ivfflat (embedding vector_cosine_ops);
```

### 3.4 Interactive Scenario Simulator

#### Responsibility
- Create and manage learning scenarios
- Evaluate student responses
- Provide feedback on logic and reasoning
- Track scenario performance

#### Scenario Structure
```python
class Scenario:
    scenario_id: UUID
    subject: str
    topic: str
    title: str
    description: str
    difficulty: str  # "beginner", "intermediate", "advanced"
    
    scenario_type: str  # "role_play", "problem_solving", "diagnosis"
    
    # Multi-step scenario
    steps: List[ScenarioStep]
    
class ScenarioStep:
    step_id: int
    prompt: str  # AI-generated context
    expected_approach: str  # Solution approach
    ideal_answer_elements: List[str]  # Key points needed
    
class StudentResponse:
    response_id: UUID
    scenario_id: UUID
    step_id: int
    user_id: UUID
    response_text: str
    
    # Evaluation
    logic_score: float  # 0-1 (reasoning quality)
    completeness_score: float  # 0-1 (covered all points)
    correctness_score: float  # 0-1 (factually correct)
    overall_score: float  # weighted average
    feedback: str  # AI-generated feedback
```

#### Evaluation Logic
```
Total Score = (Logic × 0.4) + (Completeness × 0.3) + (Correctness × 0.3)

Logic Score:
- Does response show step-by-step reasoning?
- Are assumptions stated?
- Alternative approaches considered?

Completeness Score:
- Did student address all aspects of prompt?
- All key elements present?
- Missing any critical points?

Correctness Score:
- Factually accurate?
- No hallucinations?
- Aligns with curriculum?
```

### 3.5 Visual 3D Canvas & Whiteboard

#### 3D Visualization Component
- **Engine:** Three.js or Babylon.js
- **Features:**
  - Model rotation, zoom, pan
  - Cross-section views
  - Interactive parts (clickable annotations)
  - Animation sequences
  - Performance optimized (LOD)

#### Interactive Whiteboard Component
- **Library:** Fabric.js
- **Features:**
  - Drawing tools (pen, eraser, shapes)
  - Text annotation
  - Multiple layers
  - Undo/redo stack
  - Background images (problem statements)
  - Export as PNG/PDF

#### Asset Management
```
/assets/3d-models/
├─ electronics/
│  ├─ circuit-diagrams/
│  └─ components/
├─ mechanical/
│  ├─ machines/
│  └─ systems/
└─ chemistry/
   ├─ molecular-structures/
   └─ compounds/

/assets/animations/
├─ tutorials/ (step-by-step walkthroughs)
└─ demonstrations/
```

### 3.6 Analytics & Logic Dashboard

#### Dashboard Components
1. **Exam Readiness Score**
   - Real-time calculation
   - Subject-wise breakdown
   - Topic-wise strength visualization

2. **Performance Analytics**
   - Accuracy trends (line chart)
   - Time spent per topic (bar chart)
   - Mastery progression (gauge chart)
   - Study consistency heatmap

3. **Weak Area Identification**
   - Red highlights for <70% accuracy topics
   - Ranked by urgency
   - Recommended practice scenarios

4. **Comparative Metrics**
   - Predicted vs target score
   - Comparison with class average (anonymized)
   - Improvement rate month-over-month

#### Key Metrics Calculation
```python
def calculate_exam_readiness(user_id, subject):
    topic_scores = get_all_topics_accuracy(user_id, subject)
    
    # Weight by importance
    exam_readiness = sum(
        score * topic_importance[topic]
        for topic, score in topic_scores.items()
    ) / sum(topic_importance.values())
    
    # Factor in recency (more recent = higher weight)
    recent_weight = get_recency_adjustment(topic_scores)
    final_score = exam_readiness * recent_weight
    
    return min(max(final_score, 0), 100)
```

### 3.7 Voice Processing Service

#### Components
1. **Speech-to-Text**
   - API: Whisper (OpenAI)
   - Fallback: SpeechRecognition
   - Languages: English, Marathi (with code-switching)

2. **Voice Normalization**
   - Noise reduction (librosa)
   - Volume normalization
   - Accent adaptation

3. **Text-to-Speech**
   - API: Google TTS or ElevenLabs
   - Languages: English, Marathi
   - Natural pronunciation

#### Voice Processing Pipeline
```
Audio Input (WAV/MP3)
    ↓
[Audio Processing]
├─ Noise reduction
├─ Normalization
└─ Format conversion to WAV
    ↓
[Whisper API]
(Transcription with timestamps)
    ↓
[NLP Processing]
├─ Intent extraction
├─ Entity recognition
└─ Language detection (code-switching)
    ↓
[Query Processing]
(Same as text queries)
    ↓
[TTS Generation]
(Google TTS or ElevenLabs)
    ↓
Audio Output (MP3)
```

---

## 4. DATA MODELS & DATABASE SCHEMA

### 4.1 Core Entities

#### Users Table
```sql
CREATE TABLE users (
    id UUID PRIMARY KEY,
    email VARCHAR UNIQUE NOT NULL,
    phone VARCHAR UNIQUE,
    full_name VARCHAR NOT NULL,
    password_hash VARCHAR,
    language_preference VARCHAR DEFAULT 'en',
    learning_style VARCHAR,
    subjects TEXT[],  -- Array of subject IDs
    created_at TIMESTAMP,
    updated_at TIMESTAMP,
    last_login TIMESTAMP
);
```

#### Topics Table
```sql
CREATE TABLE topics (
    id UUID PRIMARY KEY,
    subject VARCHAR,
    topic_name VARCHAR,
    curriculum_standard VARCHAR,  -- MSBTE K-Scheme
    difficulty_level VARCHAR,
    prerequisites TEXT[],
    learning_objectives TEXT[],
    created_at TIMESTAMP
);
```

#### Learning Interactions Table
```sql
CREATE TABLE learning_interactions (
    id UUID PRIMARY KEY,
    user_id UUID REFERENCES users(id),
    topic_id UUID REFERENCES topics(id),
    interaction_type VARCHAR,  -- 'quiz', 'scenario', 'q&a'
    response_text TEXT,
    is_correct BOOLEAN,
    confidence_score FLOAT,
    time_spent_seconds INT,
    created_at TIMESTAMP
);
```

#### Study Materials Table
```sql
CREATE TABLE study_materials (
    id UUID PRIMARY KEY,
    user_id UUID REFERENCES users(id),
    topic_id UUID REFERENCES topics(id),
    material_type VARCHAR,  -- 'note', 'pdf', 'video'
    original_file_url VARCHAR,
    processed_content TEXT,
    ocr_confidence FLOAT,
    created_at TIMESTAMP,
    updated_at TIMESTAMP
);
```

#### Scenarios Table
```sql
CREATE TABLE scenarios (
    id UUID PRIMARY KEY,
    subject VARCHAR,
    topic_id UUID REFERENCES topics(id),
    title VARCHAR,
    description TEXT,
    scenario_type VARCHAR,
    difficulty VARCHAR,
    steps JSONB,  -- Array of scenario steps
    created_at TIMESTAMP,
    updated_at TIMESTAMP
);
```

#### Vector Embeddings Table (for RAG)
```sql
CREATE TABLE knowledge_embeddings (
    id UUID PRIMARY KEY,
    topic_id UUID REFERENCES topics(id),
    content TEXT,
    embedding vector(1536),
    source VARCHAR,
    created_at TIMESTAMP
);

CREATE INDEX on knowledge_embeddings USING ivfflat 
    (embedding vector_cosine_ops);
```

---

## 5. API DESIGN

### 5.1 RESTful API Endpoints

#### Authentication Endpoints
```
POST   /api/auth/register          Register new user
POST   /api/auth/login             User login
POST   /api/auth/logout            User logout
POST   /api/auth/refresh-token     Refresh JWT token
POST   /api/auth/forgot-password   Password reset
```

#### Learning Twin Endpoints
```
GET    /api/learning/profile/:userId        Get learning profile
GET    /api/learning/memory/:topicId        Get memory strength
GET    /api/learning/weak-areas/:userId     Get weak areas
GET    /api/learning/revision-schedule      Get scheduled revisions
POST   /api/learning/record-interaction     Log learning activity
GET    /api/learning/exam-readiness         Get exam readiness score
```

#### OCR & Material Endpoints
```
POST   /api/ocr/upload              Upload file for OCR
GET    /api/ocr/status/:uploadId    Check processing status
GET    /api/materials/user           Get user's study materials
DELETE /api/materials/:materialId   Delete study material
GET    /api/materials/search         Search materials
```

#### Scenario Endpoints
```
GET    /api/scenarios/list           List available scenarios
GET    /api/scenarios/:scenarioId    Get scenario details
POST   /api/scenarios/:scenarioId/start    Start scenario
POST   /api/scenarios/:step/submit   Submit step response
GET    /api/scenarios/progress       Get user's scenario progress
```

#### Dashboard Endpoints
```
GET    /api/dashboard/analytics     Get performance analytics
GET    /api/dashboard/charts        Get chart data
GET    /api/dashboard/predictions   Get exam score prediction
GET    /api/dashboard/recommendations  Get improvement recommendations
```

#### Voice Endpoints
```
POST   /api/voice/transcribe         Transcribe audio
POST   /api/voice/query             Ask voice question
POST   /api/voice/text-to-speech    Convert text to speech
```

### 5.2 API Response Format
```json
{
    "success": true,
    "status_code": 200,
    "message": "Data retrieved successfully",
    "data": {
        // Response data
    },
    "timestamp": "2026-09-25T10:30:00Z",
    "request_id": "req_12345"
}
```

### 5.3 Error Handling
```json
{
    "success": false,
    "status_code": 400,
    "error_code": "INVALID_INPUT",
    "message": "Validation failed",
    "details": [
        {"field": "email", "error": "Invalid email format"}
    ],
    "timestamp": "2026-09-25T10:30:00Z",
    "request_id": "req_12345"
}
```

---

## 6. DEPLOYMENT ARCHITECTURE

### 6.1 Development Environment
```
Local Machine
├─ Frontend: localhost:5173 (Vite dev server)
├─ Backend: localhost:8000 (FastAPI uvicorn)
├─ Database: Supabase (remote)
└─ Redis: localhost:6379 (Docker container)
```

### 6.2 Production Environment
```
┌─────────────────┐
│   Cloudflare    │ (CDN, DDoS Protection)
└────────┬────────┘
         │
┌────────▼────────────────────────────────────┐
│         Vercel / Railway                    │
│  ┌──────────────┐  ┌──────────────────────┐ │
│  │ Frontend     │  │ Backend (FastAPI)    │ │
│  │ (React.js)   │  │ (Auto-scaling)       │ │
│  └──────────────┘  └──────────────────────┘ │
└────────┬────────────────────────────────────┘
         │
┌────────▼────────────────────────────────┐
│   Supabase (PostgreSQL + pgvector)      │
│   ├─ Database                           │
│   ├─ Authentication                     │
│   ├─ Storage (S3 for files)            │
│   └─ Vector DB (pgvector)               │
└─────────────────────────────────────────┘
```

### 6.3 CI/CD Pipeline
```
Code Push to GitHub
    ↓
GitHub Actions Trigger
    ├─ Run Tests (pytest)
    ├─ Lint Code (ESLint, pylint)
    ├─ Build Artifacts
    └─ Generate Coverage Report
    ↓
If Tests Pass:
    ├─ Build Docker Images
    ├─ Push to Registry
    ├─ Deploy to Staging
    ├─ Run Integration Tests
    └─ Deploy to Production
    ↓
Monitoring & Alerts
    ├─ Sentry (error tracking)
    ├─ Datadog (performance monitoring)
    └─ LogRocket (frontend monitoring)
```

---

## 7. SCALABILITY CONSIDERATIONS

### 7.1 Horizontal Scaling
- Stateless API servers: Can spin up new instances on demand
- Database: Supabase auto-scaling with read replicas
- Cache: Redis cluster for distributed caching
- Task Queue: Celery workers auto-scale based on queue depth

### 7.2 Performance Optimization
- **Frontend:** Code splitting, lazy loading, image optimization
- **Backend:** Database indexing, query optimization, caching strategies
- **API:** Request compression, response pagination
- **Storage:** CDN for static assets, S3 optimization

### 7.3 Load Testing Targets
- Support 1000+ concurrent users (Phase 1)
- Scale to 10,000+ users (Phase 2)
- 99.5% uptime SLA

---

## 8. SECURITY ARCHITECTURE

### 8.1 Authentication & Authorization
- **JWT tokens:** 24-hour expiration
- **Refresh tokens:** 7-day expiration
- **Password:** bcrypt hashing with salt
- **MFA:** TOTP for admin accounts

### 8.2 Data Protection
- **Encryption:** TLS 1.3 in transit
- **At rest:** Supabase encryption
- **Secrets:** Environment variables, no hardcoding

### 8.3 API Security
- **Rate limiting:** 100 requests/minute per user
- **CORS:** Whitelist approved origins
- **Input validation:** Zod schemas
- **CSRF tokens:** For state-changing requests

### 8.4 Compliance
- **GDPR:** Data export, deletion, consent management
- **COPPA:** Additional protections for <13 year olds
- **WCAG 2.1:** Accessibility compliance

---

## 9. MONITORING & OBSERVABILITY

### 9.1 Logging Strategy
```
Level Distribution:
- ERROR: System failures, API errors
- WARN: Deprecated APIs, performance issues
- INFO: User actions, API calls
- DEBUG: Development only
```

### 9.2 Metrics to Track
- **API Metrics:** Response time, error rate, throughput
- **Business Metrics:** DAU, session duration, feature adoption
- **System Metrics:** CPU, memory, disk usage, database connections
- **User Experience:** Page load time, interaction latency, error frequency

### 9.3 Alerting Thresholds
- Error rate >5% → Alert
- API response time >1000ms → Alert
- Database CPU >80% → Alert
- Disk usage >85% → Alert

---

## 10. DISASTER RECOVERY

### 10.1 Backup Strategy
- Database: Daily snapshots (Supabase automated)
- Files: S3 versioning and cross-region replication
- Recovery time objective (RTO): 1 hour
- Recovery point objective (RPO): 1 day

### 10.2 Failover Plan
- Database failover: Automatic (Supabase managed)
- API failover: Multiple instances, load balancer
- Frontend: CDN caches static content

---

## 11. ARCHITECTURE DECISION RECORDS (ADRs)

| # | Decision | Rationale | Alternatives |
|---|----------|-----------|--------------|
| 1 | Use Supabase | Managed PostgreSQL, built-in auth | Firebase, MongoDB Atlas |
| 2 | FastAPI for Backend | Async support, fast, great docs | Django, Flask |
| 3 | React.js Frontend | Large ecosystem, component reuse | Vue, Angular, Svelte |
| 6 | Unified AI Provider Gateway | Abstract LLM providers (Grok, OpenAI, Groq) via single server-side interface | Hardcoded SDK calls |
| 7 | Server-Authoritative Billing | Enforce all usage quotas and plan gating on backend | Client-side feature flags |
| 8 | Spaced Semantic Chunking | 800-word chunks with 100-word overlap for high RAG precision | Entire file prompt stuffing |
| 9 | Legal Transcript YouTube Ingestion | Process spoken subtitles via youtube-transcript-api with transparency | Scraping raw video streams |
| 10 | Idempotent Stripe Webhooks | Deduplicate Stripe events using provider_event_id and billing_events table | Unchecked webhook processing |

---

## 12. MULTI-PROVIDER AI ABSTRACTION ARCHITECTURE

```
                      Anvix Application Layer
                                 │
                 ┌───────────────┴───────────────┐
                 │                               │
       Chat / Doc Intelligence          Usage & Plan Gate
                 │                               │
                 └───────────────┬───────────────┘
                                 │
                      AI Provider Gateway
                     (app/services/ai_gateway)
                                 │
     ┌───────────────────────────┼───────────────────────────┐
     │                           │                           │
▼                        ▼                           ▼
xAI Grok Provider       Groq LLaMA 3 Provider       OpenAI Provider
(grok-beta)             (openai/gpt-oss-120b)       (gpt-4o-mini)
API: api.x.ai/v1        API: api.groq.com/openai    API: api.openai.com
```

### Key Principles:
1. **Zero Secret Leakage:** Provider API keys (`XAI_API_KEY`, `GROQ_API_KEY`, `OPENAI_API_KEY`) reside exclusively in server-side configuration. Never exposed to browser or NEXT_PUBLIC variables.
2. **Dynamic Provider Discovery:** `get_configured_providers()` inspects genuine server environment variables and only advertises active providers to the frontend.
3. **Structured Domain Prompts:** Pre-calibrated prompts for Study Mode, Exam Mode, 8-Part Summarization, Deep Analysis, Revision Coach, and Socratic Tutor.

---

## 13. FILE PROCESSING & RAG PIPELINE

```
User File (PDF, DOCX, PPTX, XLSX, TXT, CSV, Image)
   │
   ▼
[Upload Validation & Plan Limit Check] (Max 10MB Free, 50MB Pro)
   │
   ▼
[Format-Specific Text Extraction] (pypdf, python-docx, python-pptx, pandas, OCR)
   │
   ▼
[Text Cleaning & Normalization]
   │
   ▼
[Semantic Passage Chunking] (800 words / 100 words overlap)
   │
   ▼
[In-Memory & Supabase Vector Indexing]
   │
   ▼
[Grounded RAG Retrieval & Prompt Assembly]
   │
   ▼
[AI Structured Synthesis with Exact Page/Section Citations]
```

---

## 14. STRIPE BILLING & USAGE ARCHITECTURE

```
Frontend Upgrade CTA
   │
   ▼
POST /api/billing/checkout
   │
   ▼
[Backend Verifies User & Generates Stripe Checkout Session]
   │
   ▼
User Completes Payment on Stripe Checkout (Test Mode)
   │
   ▼
Stripe Webhook (checkout.session.completed)
   │
   ▼
POST /api/billing/webhook
   │
   ▼
[HMAC Signature Verification via STRIPE_WEBHOOK_SECRET]
   │
   ▼
[Idempotency Check via billing_events Store]
   │
   ▼
[Synchronize Subscriptions Table & In-Memory Cache]
   │
   ▼
User Effective Plan = 'pro' (5,000 monthly credits unlocked)
```

---

**Architecture Version History:**
- v1.0 - Initial architecture design based on MVP requirements
- v2.0 - Multi-Provider AI Gateway, Grounded RAG, YouTube Engine, and Complete Stripe Billing System
