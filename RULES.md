# ANVIX - Business Rules & Logic Document
## Next-Gen Adaptive AI Learning Twin Platform

**Version:** 1.0  
**Last Updated:** September 2026  
**Rules Owner:** Deep Dinesh Birwadkar, Ritik Pawar

---

## 1. LEARNING TWIN RULES

### 1.1 Memory Strength Calculation Rules

**Rule LT-01: Memory Decay Formula**
```
Memory Strength = Base Strength × Decay Factor

Where:
- Base Strength = Current accuracy (0-1 scale)
- Decay Factor = exp(-λ × days_since_review)
  - λ (lambda) = 0.2 (decay constant)
  - Days since review calculated from last interaction date

Example:
If student got 80% accuracy (0.8) 5 days ago:
Memory Strength = 0.8 × exp(-0.2 × 5) = 0.8 × 0.368 = 0.294
→ ~29% of knowledge remains (61% decay in 5 days)
```

**Rule LT-02: Accuracy Calculation**
```
Topic Accuracy = (Correct Responses / Total Responses) × 100%

IMPORTANT:
- Only last 10 responses count (moving average)
- Responses older than 30 days excluded
- Minimum 3 responses needed to calculate accuracy
- Default accuracy for new topics: 0% (no credit until attempted)

Example:
Last 10 responses: [✓, ✓, ✗, ✓, ✓, ✓, ✗, ✓, ✓, ✗]
Accuracy = 7/10 × 100% = 70%
```

**Rule LT-03: Weak Area Threshold**
```
Topic is marked "WEAK" if ANY of these conditions met:

1. Accuracy < 70%
   - Student hasn't mastered concept
   
2. Streak of wrong answers ≥ 2 consecutive
   - Recent difficulty indicated
   
3. Zero correct answers in last 5 attempts
   - Systematic misunderstanding
   
4. Time spent > 3× average for topic
   - Struggling to understand
   
5. Consistency < 50% (definition: variance in accuracy)
   - Inconsistent performance, unstable knowledge

ACTION: Mark in red, add to revision queue, notify student
```

**Rule LT-04: Topic Mastery Levels**

| Mastery Level | Criteria | Memory | Accuracy | Status |
|---------------|----------|--------|----------|--------|
| **Not Started** | 0 attempts | N/A | 0% | Not shown in profile |
| **Beginner** | 1-3 attempts | <30% | <50% | Red badge |
| **Learning** | 4-10 attempts | 30-60% | 50-75% | Yellow badge |
| **Competent** | 11-20 attempts | 60-85% | 75-90% | Blue badge |
| **Mastered** | 20+ attempts | >85% | >90% | Green badge |

### 1.2 Revision Schedule Rules

**Rule LT-05: Spaced Repetition Scheduling (SM-2 Algorithm)**

```
Initial Review: 1 day after first learning
Subsequent Reviews:
  Day 1 → Day 1 (next day)
  Day 1 → Day 3 (3 days later)
  Day 3 → Day 7 (4 days later)
  Day 7 → Day 14 (1 week later)
  Day 14 → Day 30 (2 weeks later)
  Day 30 → Day 60 (1 month later)
  Day 60 → Day 120 (2 months later)
  ...and so on

Ease Factor Formula:
EF_new = EF_old + (0.1 - (5 - q) × (0.08 + (5 - q) × 0.02))

Where q = quality of response:
  5 = perfect, correct with no hesitation
  4 = correct, required some effort
  3 = correct, significant effort, recall was difficult
  2 = incorrect, but correct answer recognized
  1 = incorrect, no memory of correct answer
  0 = complete blackout, no response

Minimum EF = 1.3 (prevents too-quick forgetting)
```

**Rule LT-06: Revision Priority Assignment**

Weak topics get priority based on:
```
Priority Score = (1 - Memory Strength) × Importance Weight × Urgency Factor

Where:
- Memory Strength: Current retention (0-1)
- Importance Weight: Topic importance for exams (1-3, determined by curriculum)
- Urgency Factor: Days until exam / (Days until exam + days_since_review)

Topics ranked highest to lowest priority
Top 5 topics recommended for daily review
```

**Rule LT-07: Revision Notifications**

```
Notification Trigger:
- Send notification 24 hours BEFORE scheduled revision
- Frequency: Max 1 notification per day
- Best time: Based on user's peak productivity hour
- Channel: In-app notification + email (if subscribed)

Snooze Rules:
- User can snooze max 2 times per revision
- Each snooze = +24 hours
- After 3 snoozes, topic auto-marked for urgent review

Ignore Rules:
- If ignored >3 times, escalate to critical
- Admin/parent notified if critical topics ignored for >1 week
```

---

## 2. PERFORMANCE SCORING RULES

### 2.1 Exam Readiness Score

**Rule PS-01: Exam Readiness Calculation**

```
Exam Readiness = Σ (Topic_Accuracy × Topic_Importance) / Σ Topic_Importance

Applied Weights:
50% - Topic Mastery (accuracy, consistency)
30% - Memory Strength (recent reviews, retention)
20% - Practice Completion (scenarios done, time invested)

Score Ranges:
  0-40%   = NOT READY (Red) - Major gaps identified
  41-70%  = PARTIALLY READY (Yellow) - Some weak areas
  71-85%  = READY (Green) - Well prepared
  86-100% = HIGHLY READY (Dark Green) - Excellent preparation
```

**Rule PS-02: Predicted Exam Score**

```
Predicted Score = (Exam Readiness × Max_Marks) × Exam_Difficulty_Multiplier

Where Exam Difficulty Multiplier:
- Easy exam: 0.95 (slight reduction due to overconfidence risk)
- Normal exam: 1.0 (baseline)
- Hard exam: 0.85 (difficulty penalty)

Confidence Interval:
- ±15% for prediction (based on historical variance)

Example:
Exam Readiness: 75%, Max Marks: 100, Normal Difficulty
Predicted Score: 75 × 100 × 1.0 = 75 marks
Confidence Range: 60-90 marks (75 ± 15%)
```

**Rule PS-03: Real-Time Score Updates**

```
Update Frequency:
- Every learning interaction (quiz, scenario, Q&A)
- Max 1 second delay (cached calculation)

Recalculation Triggers:
1. New quiz/scenario completed
2. Revision session finished
3. Daily refresh at midnight
4. Manual refresh requested by user (max 5/day)
```

### 2.2 Answer Evaluation Scoring

**Rule PS-04: Answer Quality Grading**

```
Total Score = (Logic × 0.4) + (Completeness × 0.3) + (Correctness × 0.3)

LOGIC SCORE (0-100%):
✓ 90-100%: Clear step-by-step reasoning, all assumptions stated
✓ 70-89%:  Good reasoning, minor logical gaps
✓ 50-69%:  Basic reasoning shown, significant gaps
✓ 30-49%:  Minimal reasoning, mostly guessing
✓ 0-29%:   No logical reasoning shown

COMPLETENESS SCORE (0-100%):
✓ 90-100%: Addresses all aspects, no missing elements
✓ 70-89%:  Covers main points, 1-2 minor omissions
✓ 50-69%:  Covers 60-70% of required elements
✓ 30-49%:  Partial coverage, significant gaps
✓ 0-29%:   Minimal coverage, mostly incomplete

CORRECTNESS SCORE (0-100%):
✓ 100%: Completely accurate, no errors
✓ 85%:  Minor arithmetic/spelling errors only
✓ 70%:  1 factual error, overall concept correct
✓ 50%:  Multiple errors but shows understanding
✓ 20%:  Mostly wrong, some correct elements
✓ 0%:   Completely incorrect or hallucinated
```

**Rule PS-05: Confidence Score Assignment**

```
Confidence = Average_Score × Consistency_Factor

Where Consistency Factor:
- If standard deviation < 10%: 1.0 (consistent)
- If standard deviation 10-20%: 0.95 (slightly inconsistent)
- If standard deviation > 20%: 0.85 (very inconsistent)

Low Confidence (<40%) = Mark for extra review
High Confidence (>80%) = Topic likely mastered
```

---

## 3. OCR & CONTENT PROCESSING RULES

### 3.1 OCR Processing Rules

**Rule OC-01: File Upload Constraints**

```
Accepted Formats:
- Images: JPEG, PNG, WebP, GIF
- Documents: PDF (up to 20 MB)
- Max file size: 50 MB
- Max files per upload: 100 pages
- Allowed resolution: 100-600 DPI

Preprocessing Requirements:
- Image must be ≥800×600 pixels (min legibility)
- Color depth: 8-bit or higher
- Compression: Acceptable (not corrupted)
- Orientation: Auto-corrected
```

**Rule OC-02: OCR Confidence Thresholds**

```
Use OCR result if:
- Confidence Score ≥ 85% → Use automatically
- Confidence Score 70-84% → Flag for user review, offer correction UI
- Confidence Score < 70% → Ask user to manually transcribe
  - Warn: "Handwriting unclear, please review/type corrections"

For Handwritten Content:
- Clear handwriting: 80-95% accuracy expected
- Cursive: 70-85% accuracy expected
- Mixed quality: 60-75% accuracy expected
- Illegible/blurry: Manual transcription required
```

**Rule OC-03: Document Segmentation**

```
Detected Sections:
1. Heading/Title (≥14pt, bold)
   - Store as: section_type = "heading"
   
2. Definition/Key Term (highlighted, indented)
   - Store as: section_type = "definition"
   
3. Formula/Equation (mathematical notation)
   - Store as: section_type = "formula"
   - OCR with math-specific engine
   
4. Example/Worked Problem (labeled "Example", "Q.", "Prob.")
   - Store as: section_type = "example"
   
5. Regular Text/Notes
   - Store as: section_type = "note"

6. Diagrams/Illustrations
   - If diagram contains text, OCR embedded text
   - Store image reference separately
   - Mark as: section_type = "diagram"
```

**Rule OC-04: Study Guide Auto-Generation**

```
From extracted content, auto-create:

1. Table of Contents (from headings)
2. Definitions Index (searchable glossary)
3. Formula Sheet (organized by topic)
4. Worked Examples (with step labeling)
5. Summary Points (bulleted key takeaways)
6. Cross-Reference Links (related topics)

User can:
- Edit extracted content
- Rearrange sections
- Add/delete content
- Mark important sections
- Export as PDF/Markdown
```

### 3.2 Content Organization Rules

**Rule OC-05: Topic Linking**

```
Auto-Link Study Material to Curriculum if:
- Content matches topic keywords (90%+ match)
- Subject matches
- Difficulty level similar

Confidence Levels:
- 95-100%: Auto-link without confirmation
- 80-94%: Auto-link with user notification (can change)
- 60-79%: Ask user for confirmation
- <60%: Don't link, treat as general notes

Example Linking:
"Circuit Analysis using Kirchhoff's Law" → Math > Network Analysis
```

**Rule OC-06: Duplicate Detection**

```
If similar content already uploaded:
- Calculate content similarity (cosine similarity on embeddings)
- If similarity > 90%: Warn user, show existing version
- Allow merge or replace
- Prevent duplicate storage
```

---

## 4. SCENARIO SIMULATION RULES

### 4.1 Scenario Difficulty & Matching

**Rule SC-01: Scenario Difficulty Matching**

```
Recommend scenarios based on:

Current Mastery Level → Recommended Difficulty
- Not Started             → Not Available (learn first)
- Beginner (<50%)        → Easy (simplified scenarios)
- Learning (50-75%)      → Medium (realistic scenarios)
- Competent (75-90%)     → Hard (challenging scenarios)
- Mastered (>90%)        → Expert (edge cases, variations)

Difficulty Progression:
Easy → Medium → Hard → Expert (guided path)
User can jump to harder levels if they want
```

**Rule SC-02: Scenario Attempt Limits**

```
Per Scenario:
- Can attempt same scenario up to 5 times
- Each attempt resets the scenario
- Scores stored for all attempts
- Best score shown in portfolio

Cooldown:
- After 3 attempts in one day: 24-hour cooldown
- Purpose: Prevent rote memorization, encourage reflection
- User can request override (tracked for analytics)
```

**Rule SC-03: Step-by-Step Navigation**

```
Scenario Flow:
Step 1 (Initial Prompt) →
    Student Response →
        AI Feedback → 
            Next Step OR End Scenario

Rules:
- Cannot skip steps
- Cannot go back to previous step (once submitted)
- Time limit per step: 10 minutes (soft - warning only, not hard cutoff)
- Can pause and resume (within 24 hours)

After 24 hours of inactivity: Scenario auto-closes, can restart
```

### 4.2 Answer Evaluation in Scenarios

**Rule SC-04: Response Quality Evaluation**

```
Evaluation Framework:

1. Syntax Check (if applicable)
   - Code: Compiles/runs without errors? Y/N
   - Math: Equation follows correct format? Y/N
   - Logical: Follows problem constraints? Y/N

2. Logic Analysis
   - Uses correct approach?
   - Identifies all necessary steps?
   - Reasoning chain clear?

3. Correctness Check
   - Against ideal answer
   - Against curriculum standards
   - Accounts for alternative correct approaches

4. Completeness Check
   - All required elements present?
   - Addresses follow-up questions?
   - Shows work/explanation?

Scoring: See Rule PS-04 (Answer Quality Grading)
```

**Rule SC-05: Contextual Feedback Generation**

```
Feedback must include:

1. What was correct
   - Acknowledge good reasoning
   - Highlight correct elements

2. What needs improvement
   - Specific gaps
   - Common misconceptions
   - Alternative approaches

3. Learning resources
   - Link to relevant topic
   - Link to worked examples
   - Suggested next scenario

4. Encouragement
   - Progress indicator ("2 of 5 steps correct")
   - Next steps to improve
   - Related scenarios to practice
```

---

## 5. VOICE INTERACTION RULES

### 5.1 Voice Processing

**Rule VO-01: Voice Input Acceptance**

```
Accept voice if:
- Audio duration: 5 seconds - 3 minutes
- Clarity score > 60% (minimum intelligibility)
- Language detected: English or Marathi
- Background noise < 70dB (soft warning at higher levels)

Reject voice if:
- Silent recording (< 2 seconds of actual speech)
- Incomprehensible audio
- Profanity/abuse detected (flag to moderation)
- Code-switching too extreme (>70% code-switch rate: ask for clarification)
```

**Rule VO-02: Voice Command Interpretation**

```
Supported Voice Commands:
- Questions: "What is a transformer?" → Q&A response
- Actions: "Show my dashboard" → Navigate to dashboard
- Revisions: "Give me a revision quiz" → Start quiz
- Navigation: "Go to circuits topic" → Navigate

Response Format:
- Respond in same language as query
- If code-switching detected: Use primary language for response
- Keep response concise: 1-2 minutes max
```

**Rule VO-03: Voice Recording Privacy**

```
Recording Permissions:
- Must get explicit consent before recording
- Show indicator when recording
- Allow users to delete recordings anytime
- Recordings stored: Max 30 days (unless user saves)
- No sharing of voice data without consent
```

---

## 6. NOTIFICATION & ENGAGEMENT RULES

### 6.1 Notification Rules

**Rule NT-01: Notification Frequency**

```
Max Notifications per Day:
- 3 learning reminders
- 2 achievement notifications
- 1 weak area alert
- 1 exam readiness update

Quiet Hours:
- Default: 9 PM - 8 AM (no notifications)
- User can customize quiet hours
- Emergency notifications override quiet hours

Opt-Out Options:
- User can disable notification types
- User can set frequency (daily/weekly)
- User can choose notification channels (push/email/SMS)
```

**Rule NT-02: Notification Content Rules**

```
Reminders must:
- Have clear action ("Start revision for Transformers")
- Show benefit ("15 min session before exam")
- Be personalized (include student name, topic name)
- Include deadline if applicable ("Exam in 5 days")

Avoid:
- Generic messages ("Time to study!")
- Excessive urgency (unless genuine)
- Too frequent notifications (causes annoyance)
- Interrupting active learning sessions
```

### 6.2 Achievement & Gamification

**Rule GA-01: Badge Earning Rules**

```
Badges Earned:
1. First Steps (1st quiz completed)
2. Consistency (7-day study streak)
3. Speed Reader (complete scenario in <10 min)
4. Perfectionist (5 consecutive correct answers)
5. Master (topic mastery >90%)
6. Completionist (all scenarios in subject completed)
7. Mentor (help 5 other students via Q&A)

Badge Requirements:
- Must be earned through genuine effort
- No "participation trophies"
- Clear, achievable milestones
- Visible in public profile (if user allows)
```

**Rule GA-02: Streaks & Milestones**

```
Study Streak:
- Streak counter: Consecutive days with ≥20 minutes study
- Resets if missed (no carry-over)
- Milestone rewards: 7-day, 30-day, 100-day streaks

Milestones Tracked:
- Topics completed
- Scenarios finished
- Exams passed (tracked via partnerships)
- Time invested
```

---

## 7. ADMINISTRATIVE & SAFETY RULES

### 7.1 Content Moderation

**Rule AD-01: User-Generated Content Guidelines**

```
Content NOT Allowed:
- Profanity, slurs, hate speech
- Copyrighted material (textbooks, full chapters)
- Personal information of others
- Spam or promotional content
- Sexually explicit content
- Violence or gore

Consequences:
1st violation: Warning + content removed
2nd violation: Temporary suspension (24 hours)
3rd violation: Account suspended or terminated

Appeals: User can appeal within 7 days with explanation
```

**Rule AD-02: Data Privacy Rules**

```
Student Data Protection:
- End-to-end encrypted
- GDPR compliant (can request deletion)
- COPPA compliant for <13 year olds
  - Parental consent required
  - Limited data collection
  - No advertising targeting

Data Retention:
- Active accounts: Retained indefinitely
- Deleted accounts: 30-day grace period, then purged
- Backups: Kept for 90 days
```

### 7.2 Integrity Rules

**Rule AD-03: Academic Integrity**

```
Not Allowed:
- Cheating via scenario simulations (using external resources)
- Plagiarism in study notes
- Sharing answers across accounts
- Using bots to artificially improve scores

Detection Methods:
- Behavioral analysis (unusual patterns)
- Manual review (flagged by system)
- AI content detection (copy-paste detection)

Consequences:
- Warning for minor violations
- Content invalidation + score reset for moderate
- Account suspension for severe/repeated violations
```

**Rule AD-04: Fair Use of AI**

```
Appropriate Use:
- Learning to understand concepts
- Getting hints for problems
- Checking answers
- Practicing explanations

Inappropriate Use:
- Submitting AI-generated answers as own work
- Using to do homework without learning
- Sharing answers with others
- Exam cheating

Detection:
- Similarity checks (AI response vs student response)
- Learning pattern analysis
- Manual review of flagged submissions
```

---

## 8. BUSINESS LOGIC RULES

### 8.1 Subscription & Freemium Rules (Future)

**Rule BS-01: Feature Tiers** (When monetization enabled)

```
FREE TIER:
- 5 materials upload/month
- 3 scenarios/month
- Basic analytics
- Community Q&A only

PREMIUM TIER ($4.99/month):
- Unlimited materials
- Unlimited scenarios
- Advanced analytics
- Priority AI support
- Offline access
- Ad-free experience

INSTITUTION TIER (Custom):
- Multi-user management
- Bulk features
- Custom branding
- Dedicated support
```

### 8.2 Performance Commitment Rules

**Rule BS-02: Platform SLAs**

```
Uptime Guarantee: 99.5% monthly
- <3.6 hours downtime allowed per month
- Maintenance windows: Weekends 2-4 AM IST

Response Time:
- API: <500ms p95
- Page Load: <2 seconds p95
- OCR: <10 seconds per page

Support:
- Free tier: Community support only (24-48 hour response)
- Premium: Email support (12-hour response)
- Institution: Dedicated support (<4 hour response)
```

---

## 9. VALIDATION RULES

### 9.1 Input Validation

**Rule VA-01: Field Validation**

```
Email: RFC 5322 compliant, verified via email link
Phone: Valid Indian mobile (10 digits starting with 6-9), optional
Password: Min 8 chars, 1 uppercase, 1 number, 1 special char
Name: 2-100 characters, letters/spaces only
Topic ID: UUID format
Score: Integer 0-100

Study Time Input:
- Min: 1 minute
- Max: 600 minutes (10 hours, warn user)
- Precision: 1 minute granularity
```

**Rule VA-02: Rate Limiting**

```
API Rate Limits (per authenticated user):
- General API calls: 100/minute
- File uploads: 10/minute
- Voice queries: 20/minute
- Quiz submissions: 60/minute
- Scenario submissions: 30/minute

Hitting limit: 429 status, retry-after header with wait time

Admin override: Can bypass rate limits for troubleshooting
```

---

## 10. ERROR HANDLING RULES

### 10.1 Error Categories & Actions

**Rule EH-01: Graceful Error Handling**

```
CLIENT ERRORS (4xx):
400: Bad Request → Show validation errors to user
401: Unauthorized → Redirect to login
403: Forbidden → Show "Access Denied" message
404: Not Found → Show helpful "Not Found" page
429: Too Many Requests → Show "Slow down" message with retry time

SERVER ERRORS (5xx):
500: Internal Server → Log error, show generic message
503: Service Unavailable → Show maintenance notice

All errors logged with: timestamp, user_id, endpoint, error details
Admin can review error logs for debugging
```

**Rule EH-02: Recovery Strategies**

```
Network Error: Auto-retry up to 3 times with exponential backoff
Session Expired: Show friendly message, redirect to login
File Upload Failed: Show why (size, format, corruption), allow retry
OCR Failed: Suggest manual transcription, escalate to support

Critical Failures: Notify admin via Sentry alert
```

---

## 12. SUBSCRIPTION & USAGE RULES

### Rule SUB-01: Server-Authoritative Entitlements
All quota checks and feature gating must occur on the backend before executing any expensive compute, OCR, or LLM generation. Frontend state is purely reflective.

### Rule SUB-02: Credit Consumption Weights
- AI Chat: 1 credit
- RAG Document Chat: 1 credit
- 8-Part Summarization: 3 credits
- Question Generation: 3 credits
- YouTube Lecture Ingestion: 4 credits
- Handwritten Note OCR: 2 credits
- Multi-File Comparative Analysis: 5 credits (Pro only)
- Answer Evaluation: 2 credits

### Rule SUB-03: Free Tier Quotas
Free accounts are capped at:
- 100 AI credits / month
- 20 AI requests / day
- 5 document uploads / month (max 10MB per file)
- 50 MB total study storage
- 3 YouTube lecture transcript distillations / month
- 5 OCR scans / month

### Rule SUB-04: Pro Tier Quotas
Pro accounts receive:
- 5,000 AI credits / month
- 300 AI requests / day
- 100 document uploads / month (max 50MB per file)
- 2,000 MB (2 GB) total study storage
- 50 YouTube lecture transcript distillations / month
- 100 OCR scans / month
- Full access to Multi-File Comparison and Deep Analysis

---

## 13. AI TRANSPARENCY & CITATION RULES

### Rule AIP-01: YouTube Video Transparency
The system must never claim that the AI "watched" or "viewed" raw video footage when only subtitles or audio transcripts were processed. All YouTube study outputs must explicitly carry the notice:
*"Analysis generated strictly from the video transcript and metadata. AI did not stream or view raw video frames."*

### Rule AIP-02: Exam Readiness Disclaimer
The Exam Readiness score is an estimated cognitive preparation metric calculated from mastery and spaced repetition retention. It must never be presented as an official exam or board score. Always accompany with:
*"Estimated learning metric — not an official exam score."*

### Rule AIP-03: Grounded Citations
Document chat and study guides must prioritize facts present in the uploaded material. If information cannot be verified in the source text, the system must clearly inform the student: *"This specific information was not found in the uploaded study material."*

---

## 14. SECURITY & PAYMENT RULES

### Rule SEC-01: Secret Isolation
Stripe secret keys (`STRIPE_SECRET_KEY`), webhook secrets (`STRIPE_WEBHOOK_SECRET`), and AI provider keys (`XAI_API_KEY`, `GROQ_API_KEY`, `OPENAI_API_KEY`) must never be placed in client bundles or public repositories.

### Rule SEC-02: Webhook Signature Verification
All inbound Stripe webhooks must verify the `stripe-signature` header against `STRIPE_WEBHOOK_SECRET` using HMAC SHA-256 before any event processing or database record update.

### Rule SEC-03: Idempotent Webhook Processing
Every webhook event ID must be recorded and checked against `billing_events`. Duplicate or out-of-order webhook events must be ignored without reapplying plan changes.

---

## 15. GLOBAL UI & DESIGN RULES

### Rule UI-01: GLOBAL ANVIX UI ICON RULE
**Zero Unicode Emojis Anywhere in the Application UI.**
1. Do NOT use Unicode emoji characters anywhere in the Anvix application UI (no `🚀`, `🔥`, `🧠`, `💡`, `📚`, `✓`, `⚠️`, `🎭`, `🌐`, `✏️`, `💬`, `📊`, etc.).
2. Use professional **vector/SVG icons** exclusively, standardizing on **Lucide React** (`lucide-react`).
3. Apply this consistently across the entire application:
   - Landing page & Hero
   - Navbar (`TopBar.tsx`), Sidebar (`Sidebar.tsx`), Mobile Navigation (`MobileNav.tsx`)
   - Dashboard & Quick Actions
   - AI Study Workspace (`study/page.tsx`), Document Viewer & Summaries
   - Chat (`chat/page.tsx`, `ChatWindow.tsx`, `CitationPill.tsx`)
   - OCR & Notes (`ocr/page.tsx`, `FileDropzone.tsx`, `OcrPreviewPanel.tsx`, `StudyGuideEditor.tsx`)
   - Answer Evaluation (`evaluate/page.tsx`, `AnswerInput.tsx`, `MissingConceptList.tsx`)
   - Memory & Learning Twin (`memory/page.tsx`, `RevisionSchedule.tsx`, `TopicHeatmap.tsx`)
   - Scenarios (`scenario/page.tsx`, `ScenarioChat.tsx`, `ScenarioResult.tsx`)
   - 3D Canvas (`canvas/page.tsx`, `ThreeScene.tsx`, `AnnotationPanel.tsx`, `Whiteboard.tsx`)
   - Pricing, Billing, and Upgrade Modal (`UpgradeModal.tsx`)
   - Empty states, loading states, error states, buttons, badges, chips, dialogs, and tooltips.
4. All icons must be:
   - SVG/vector based
   - Consistent in visual style, stroke width, and size
   - Responsive and accessible
   - Color-mapped to design tokens (`electric-iris`, `deep-verdant`, `saffron-spark`, `ash-gray`, `bone-white`)
   - Semantically meaningful.

---

## 16. GLOSSARY OF RULES

| Rule Code | Rule Type | Category |
|-----------|-----------|----------|
| LT-01 to LT-07 | Learning Twin Logic | Learning Core |
| PS-01 to PS-05 | Performance Scoring | Analytics |
| OC-01 to OC-06 | OCR & Content | Content Processing |
| SC-01 to SC-05 | Scenario Rules | Simulations |
| VO-01 to VO-03 | Voice Rules | Voice Interaction |
| NT-01 to NT-02 | Notification Rules | Engagement |
| GA-01 to GA-02 | Gamification Rules | Engagement |
| AD-01 to AD-04 | Admin & Safety | Moderation |
| BS-01 to BS-02 | Business Logic | Operations |
| VA-01 to VA-02 | Validation Rules | Data Integrity |
| EH-01 to EH-02 | Error Handling | Reliability |
| SUB-01 to SUB-04 | Subscription & Usage | Billing & Quotas |
| AIP-01 to AIP-03 | AI Transparency | Sourced Retrieval |
| SEC-01 to SEC-03 | Security & Payments | Infrastructure |
| UI-01 | Global UI Icon Rule | UI & Iconography |

---

**Rules Version History:**
- v1.0 - Initial rules documentation based on MVP features
- v2.0 - Complete Subscription, Entitlement, AI Transparency, and Payment Security Rules

**Last Reviewed:** September 25, 2026  
**Next Review:** December 25, 2026
