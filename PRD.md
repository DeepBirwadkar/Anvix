



# ANVIX - Product Requirements Document (PRD)
## Next-Gen Adaptive AI Learning Twin Platform

**Version:** 1.0  
**Last Updated:** September 2026  
**Project Leads:** Deep Dinesh Birwadkar, Harshali Kudu, Ritik Pawar, Ambuj Yadav  
**Status:** Active Development

---

## 1. EXECUTIVE SUMMARY

Anvix is an AI-driven personalized learning platform that bridges the gap between static educational content and adaptive mentorship. Unlike generic chatbots or traditional LMS platforms, Anvix creates a "Learning Twin" for each student—a cognitive profile that tracks memory retention, weak areas, and learning patterns in real-time.

### Core Value Proposition
- **Personalized Learning Paths:** AI adapts content based on individual memory retention
- **Multi-Modal Input:** Handwritten notes, PDFs, voice, text all processed intelligently
- **Practical Learning:** Interactive scenario simulations and roleplay-based evaluation
- **Visual Understanding:** 3D diagrams, whiteboards, and interactive visualizations
- **Performance Tracking:** Real-time Exam Readiness scores and revision scheduling

---

## 2. PROBLEM STATEMENT

### Current Market Gaps
1. **Generic AI Tools (ChatGPT, Claude):** Provide instant answers but lack:
   - Long-term memory of student progress
   - Understanding of weak areas
   - Hallucination prevention with textbook accuracy
   - Practical scenario testing

2. **Traditional LMS (Moodle, Google Classroom):**
   - Static content delivery
   - No adaptive intelligence
   - Manual revision planning
   - No memory retention tracking

3. **Quiz & Assessment Apps:**
   - Fixed MCQ formats
   - Cannot evaluate subjective logical reasoning
   - No practical scenario understanding
   - Feedback is generic and unhelpful

### Student Pain Points
- **Information Overload:** Content scattered across PDFs, videos, notes without coherence
- **Passive Learning:** No active feedback on understanding depth
- **Memory Decay:** No system to identify when students forget key concepts
- **Isolated Skills:** No practical application scenarios
- **No Personal Mentorship:** Learning feels impersonal and generic

---

## 3. TARGET AUDIENCE

### Primary Users
- **Diploma Engineering Students (MSBTE K-Scheme):** Focus on technical subjects
- **Age Range:** 16-22 years
- **Technical Proficiency:** Intermediate (familiar with web, mobile apps)
- **Learning Style:** Mix of visual, kinesthetic, and text-based

### Secondary Users
- **Educators:** Track student progress, identify weak topics
- **Parents:** Monitor learning progress and exam readiness
- **Institutions:** Integrate Anvix for institutional learning paths

### User Segments
1. **Self-Learners:** Want independent, AI-guided study
2. **Exam-Focused:** Preparing for board exams, competitive exams
3. **Practical-Oriented:** Want hands-on scenario simulations
4. **Visual Learners:** Benefit from 3D visualizations and diagrams

---

## 4. PRODUCT FEATURES & USER STORIES

### 4.1 Feature: Learning Twin Core (Memory Retention Tracking)

**User Story 1: Student Creates Learning Profile**
- **As a** new student
- **I want to** create a profile with learning preferences (language, subjects, learning style)
- **So that** Anvix can personalize my learning experience

**Acceptance Criteria:**
- User can sign up with email/phone and create profile
- Profile captures: name, grade level, subjects, preferred language (Marathi/English)
- System initializes empty "memory profile" with no weak areas
- Profile syncs across all devices

**User Story 2: AI Tracks Memory Retention**
- **As a** student learning new concepts
- **I want** Anvix to track what I remember and forget
- **So that** I can revise weak areas before exams

**Acceptance Criteria:**
- System logs every interaction (question asked, answer given, time spent)
- Memory decay calculated using spaced repetition algorithm (SM-2)
- Weak topics identified when accuracy drops below 70%
- Real-time dashboard shows memory strength for each topic (Strong/Medium/Weak)

**User Story 3: Auto-Scheduled Revision**
- **As a** student with busy schedule
- **I want** Anvix to auto-schedule revisions for topics I'm forgetting
- **So that** I don't have to manually plan revisions

**Acceptance Criteria:**
- System generates revision schedule based on memory decay curves
- Notifications sent 24 hours before scheduled revision
- User can adjust revision time preferences
- Dashboard shows upcoming revision calendar

---

### 4.2 Feature: Multimodal OCR Engine (Note Processing)

**User Story 4: Upload Handwritten Notes**
- **As a** student with handwritten class notes
- **I want to** upload images/PDFs of my notes
- **So that** Anvix converts them into structured study guides

**Acceptance Criteria:**
- User can upload JPEG, PNG, PDF formats
- System processes images within 10 seconds
- Handwriting recognized with 85%+ accuracy (for clear handwriting)
- Extracted text saved and searchable

**User Story 5: OCR to Structured Study Guide**
- **As a** student with scanned notes
- **I want** OCR to convert notes into organized topics and subtopics
- **So that** I have clean, structured study material

**Acceptance Criteria:**
- OCR extracts text with formatting preservation
- AI categorizes extracted content into: Definitions, Formulas, Examples, Key Points
- Study guide generated with proper headings and bullet points
- User can edit extracted content for corrections
- Export study guide as PDF/Markdown

**User Story 6: Search & Link Notes to Topics**
- **As a** a student studying multiple subjects
- **I want to** search my notes and link them to specific topics
- **So that** my notes are organized and findable

**Acceptance Criteria:**
- Full-text search across all uploaded notes
- User can tag notes with subject and topic
- Notes auto-linked to relevant curriculum topics
- Notes appear alongside lessons in Learning Twin dashboard

---

### 4.3 Feature: Interactive Scenario Simulator (Practical Learning)

**User Story 7: Role-Play Based Scenario Simulations**
- **As a** student wanting practical knowledge
- **I want to** participate in AI-led scenario simulations (e.g., troubleshoot a circuit, conduct an interview)
- **So that** I can apply theoretical knowledge to real situations

**Acceptance Criteria:**
- Pre-built scenarios available for each subject (at least 5 per subject initially)
- User responds to scenario prompts (text/voice)
- AI evaluates responses in real-time
- Feedback explains correct approach and common mistakes
- Session saved for review later

**User Story 8: Answer Logic Evaluation**
- **As a** student wanting feedback on my reasoning
- **I want** Anvix to analyze the logic of my answer, not just correctness
- **So that** I understand where my thinking went wrong

**Acceptance Criteria:**
- System evaluates: correctness, reasoning chain, problem-solving approach
- Detailed feedback provided for each aspect
- Score breakdown: Logic (40%), Completeness (30%), Correctness (30%)
- Comparison with ideal answer structure

**User Story 9: Scenario Progress Tracking**
- **As a** student training for exams
- **I want to** track my progress across different scenario types
- **So that** I know which practical skills need more work

**Acceptance Criteria:**
- Dashboard shows scenario performance by type
- Tracks: completion rate, average score, improvement trend
- Recommendations for scenarios to practice
- Certificates/badges earned for mastering scenario types

---

### 4.4 Feature: Visual 3D Canvas (Interactive Visualizations)

**User Story 10: 3D Model Visualization**
- **As a** visual learner studying complex structures
- **I want to** view interactive 3D models of concepts (e.g., molecular structures, circuit diagrams, mechanical systems)
- **So that** I can understand spatial relationships better

**Acceptance Criteria:**
- 3D models rotate, zoom, and can be dissected
- Models for core topics: electronics circuits, mechanical systems, chemistry structures
- WebGL rendering for smooth performance
- Mobile touch gestures supported

**User Story 11: Interactive Whiteboard**
- **As a** a student learning problem-solving
- **I want to** use an interactive whiteboard to draw, annotate, and work through problems
- **So that** I can practice writing solutions like on exam paper

**Acceptance Criteria:**
- Whiteboard supports: drawing, text, eraser, layers
- Pen pressure sensitivity (for drawing tablets)
- Can upload background (printed worksheet, problem statement)
- Save/export whiteboard as image or PDF
- Undo/redo functionality

**User Story 12: Step-by-Step Problem Walkthrough**
- **As a** student confused about a problem
- **I want** to see a step-by-step visual walkthrough with 3D/whiteboard aids
- **So that** I understand each step of the solution

**Acceptance Criteria:**
- Each major concept has 3+ step-by-step visual walkthroughs
- Visualizations animate to show progression
- User can pause, rewind, adjust playback speed
- Narration available (voice explanation)

---

### 4.5 Feature: Logic Dashboard (Performance Analytics)

**User Story 13: Real-Time Exam Readiness Score**
- **As a** student preparing for exams
- **I want** to see my "Exam Readiness" score updated in real-time
- **So that** I know if I'm ready or need more study

**Acceptance Criteria:**
- Exam Readiness score calculated from:
  - Topic mastery (80% weight)
  - Recent practice performance (10% weight)
  - Consistency (10% weight)
- Score ranges: Not Ready (0-40%), Partially Ready (40-70%), Ready (70-85%), Highly Ready (85%+)
- Breakdown by subject and topic
- Updated after every learning activity

**User Story 14: Performance Analytics Dashboard**
- **As a** student wanting to analyze my progress
- **I want** detailed analytics on my learning patterns
- **So that** I can identify weaknesses and improve strategically

**Acceptance Criteria:**
- Charts showing: accuracy over time, time spent per topic, mastery progression
- Identifies: strongest topics, weakest topics, learning curve trends
- Comparison metrics: predicted score vs target score
- Time analytics: study consistency, peak productivity hours
- Export analytics as PDF report

**User Story 15: Weak Area Identification & Recommendations**
- **As a** a student with limited time
- **I want** Anvix to identify and recommend focus areas
- **So that** I study strategically, not everything equally

**Acceptance Criteria:**
- Weak areas defined as: <70% accuracy or <3 consecutive correct answers
- Weak areas highlighted in red on dashboard
- Recommendations: specific topics to revise, practice scenarios to try
- Priority ranking: which topics to study first
- Updated weekly

---

### 4.6 Feature: Voice Interaction (Multimodal Input)

**User Story 16: Voice-Based Learning**
- **As a** student preferring audio learning
- **I want** to ask questions using voice and get audio explanations
- **So that** I can learn while commuting or during breaks

**Acceptance Criteria:**
- Voice input captured using Whisper API with 95%+ accuracy
- System processes voice queries and responds with explanations
- Voice output available for all explanations
- Context maintained across multiple voice turns
- Noise filtering for low-quality audio

**User Story 17: Voice Note Taking**
- **As a** student in lectures
- **I want** to record voice notes that are auto-transcribed
- **So that** I capture important points without writing

**Acceptance Criteria:**
- Voice recording with timestamp
- Auto-transcription with 90%+ accuracy
- Transcription stored and searchable
- Can be linked to topics and converted to study notes
- Support for code-switching (Marathi-English mix)

---

## 5. NON-FUNCTIONAL REQUIREMENTS

### Performance
- Page load time: <2 seconds
- API response time: <500ms
- OCR processing: <10 seconds for standard notebook page
- Concurrent users supported: 1000+ (initial phase)

### Reliability
- System uptime: 99.5%
- Data backup: Daily automated backups
- Disaster recovery time: <1 hour

### Security
- End-to-end encryption for user data
- Password hashing: bcrypt with salt
- API authentication: JWT tokens with 24-hour expiration
- GDPR/COPPA compliant for student data

### Scalability
- Auto-scaling database for peak loads
- CDN integration for content delivery
- Serverless architecture for API functions
- Support growth to 100,000+ users

### Accessibility
- WCAG 2.1 AA compliance
- Mobile-first responsive design
- Keyboard navigation support
- Alt text for all images

### Usability
- Onboarding tutorial: <5 minutes
- Intuitive UI with <2 clicks to main features
- Consistent design language across platforms
- Localization: English & Marathi support

---

## 6. DEPENDENCIES & INTEGRATIONS

### External APIs & Services
- **OpenAI API / Groq LLM:** For AI reasoning and explanations
- **Whisper API:** For voice-to-text conversion
- **Cloud Vision API / Groq Vision:** For OCR and image processing
- **Supabase:** For database and authentication
- **Stripe (future):** For premium features

### Third-Party Libraries
- Frontend: React.js, Tailwind CSS, Shadcn UI, Recharts, Fabric.js, Three.js (3D)
- Backend: FastAPI, SQLAlchemy, Celery (async tasks)

### LMS Integration (Future)
- Moodle API for curriculum sync
- Google Classroom integration for assignment import
- Canvas LMS API for institutional deployment

---

## 7. SUCCESS METRICS & KPIs

### User Engagement
- Daily Active Users (DAU): Target 50% of registered users
- Session duration: Average 45 minutes
- Return rate: 70% of users return weekly

### Learning Outcomes
- Average improvement in weak areas: 15% month-over-month
- Student satisfaction: 4.5/5 star rating
- Exam score improvement: 20% average increase (tracked via partnerships)

### Platform Metrics
- OCR accuracy: 85%+ on handwritten notes
- Scenario completion rate: 60%+
- Feature adoption: 80%+ of users use 3+ features monthly

### Business Metrics (Future)
- User growth: 10% month-over-month
- Subscription conversion: 30% of free users convert
- Churn rate: <5% monthly

---

## 8. ROADMAP & PHASES

### Phase 1: MVP (Months 1-3)
- ✓ Learning Twin Core (basic memory tracking)
- ✓ OCR Engine (handwritten notes)
- ✓ Voice Q&A
- ✓ Basic Dashboard

### Phase 2: Enhanced Features (Months 4-6)
- Interactive Scenario Simulator (5+ scenarios per subject)
- 3D Visualization for core topics
- Advanced Analytics Dashboard
- Mobile app launch

### Phase 3: Advanced Learning (Months 7-9)
- AI Viva examinations
- Collaborative group learning
- LMS integrations
- Institutional partnerships

### Phase 4: Scale & Expand (Months 10-12)
- AR/VR support
- Multi-language support (expand beyond Marathi)
- Advanced personalization algorithms
- International expansion

---

## 9. CONSTRAINTS & ASSUMPTIONS

### Constraints
- Budget: Limited to open-source and freemium AI APIs initially
- Team size: 4 developers (full-time equivalent)
- Deployment: Cloud-based (Supabase infrastructure)
- Scope: Focus on STEM subjects initially

### Assumptions
- Users have reliable internet connection (broadband)
- Students willing to upload handwritten notes
- AI APIs remain accessible and affordable
- Educational institutions willing to integrate
- Handwriting quality sufficient for OCR (clear, standard size)

---

## 10. GLOSSARY

| Term | Definition |
|------|-----------|
| Learning Twin | AI-generated cognitive profile tracking student memory and learning patterns |
| Memory Retention | Tracked via spaced repetition principles; accuracy of recall |
| Weak Area | Topic with <70% accuracy or inconsistent performance |
| Exam Readiness | Composite score indicating preparation level (0-100%) |
| Scenario Simulation | Interactive AI role-play for practical skill assessment |
| OCR | Optical Character Recognition for converting images to text |
| RAG | Retrieval-Augmented Generation; ensures accurate, sourced answers |
| LMS | Learning Management System (platform for course delivery) |
| Hallucination | AI generating false or fabricated information |
| Spaced Repetition | Learning technique spacing out reviews to improve retention |

---

## 11. APPROVAL & SIGN-OFF

| Role | Name | Signature | Date |
|------|------|-----------|------|
| Project Lead | Deep Dinesh Birwadkar | | |
| Co-Lead | Harshali Kudu | | |
| Co-Lead | Ritik Pawar | | |
| Co-Lead | Ambuj Yadav | | |

---

## 12. UNIFIED AI STUDY WORKSPACE & PRO SUBSCRIPTION SYSTEM (UPGRADE SPECIFICATION)

### 12.1 Central AI Study Workspace
- **Multi-Format Input:** Drag-and-drop ingestion supporting PDF, DOCX/DOC, PPTX/PPT, XLSX, CSV, TXT, and Images (PNG/JPG/WEBP).
- **Server-Side File Pipeline:** Validation → Plan Quota Check → Format Extraction → Text Cleaning → Semantic Chunking → Indexing.
- **Dedicated YouTube Lecture Ingestion:** Legal subtitle/transcript extraction via `youtube-transcript-api`. Explicit disclaimer: *Analysis generated strictly from transcript and metadata; raw video frames are not streamed.*
- **Structured 8-Part Synthesis Summary:**
  1. Overview
  2. Main Concepts
  3. Important Definitions
  4. Key Points
  5. Important Formulas & Equations
  6. Examples & Applications
  7. Quick Revision (Active Recall Anchors)
  8. Important Exam Points
- **Exam Question Generator:** Categorized sets for 2-mark, 4-mark, 6-mark, MCQs (with options & explanations), and Viva questions. Clear disclaimer: *Important / High-priority based on uploaded material; estimated priority, not an official board paper.*
- **Multi-File Comparative Analysis (Pro):** Deep synthesis comparing themes and contrasts across up to 3 documents.
- **Grounded Document RAG Chat:** Source-verified citations (document name + section). Explicit fallback notice when concepts are missing from material.

### 12.2 Subscription Model & Central Quota Limits
| Metric | Anvix Free | Anvix Pro |
|--------|------------|-----------|
| Pricing | ₹0 / month | ₹499 / month (or ₹4,990 / year) |
| Monthly AI Credits | 100 credits | 5,000 credits |
| Daily AI Requests | 20 requests | 300 requests |
| Monthly Document Uploads | 5 files (max 10MB) | 100 files (max 50MB) |
| Cloud Study Storage | 50 MB | 2,000 MB (2 GB) |
| YouTube Video Analyses | 3 videos / month | 50 videos / month |
| Handwritten Note OCR | 5 scans / month | 100 scans / month |
| RAG Document Queries | 25 queries / month | 1,000 queries / month |
| Multi-File Comparison | Gated (Pro-only) | Full access |
| Deep Academic Analysis | Gated (Pro-only) | Full access |

### 12.3 Stripe Test-Mode Billing Integration
- **Server-Authoritative:** Client cannot forge payment status or credit amounts.
- **Stripe Checkout:** Seamless upgrades for Pro Monthly and Pro Yearly.
- **Stripe Webhooks:** Cryptographic signature verification (`stripe-signature`) with idempotent event processing.
- **Stripe Customer Portal:** In-app self-service subscription management, renewals, and cancellations.
- **Development Simulation Mode:** Test toggle for local developer testing without requiring live payment credentials.

---

**Document Version History:**
- v1.0 - Initial PRD created based on project synopsis
- v2.0 - Complete Dashboard & AI Study Workspace Upgrade + Pro Subscription & Billing System
