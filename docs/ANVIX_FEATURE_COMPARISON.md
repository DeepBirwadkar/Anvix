# ANVIX – Comparative Feature Matrix

| Criteria | ChatTutor | HeyTutor | EchoAI | ai-math-tutor | OpenTutor | StudyOnce | ExplainIt | Tera | Clark AI |
|---|---|---|---|---|---|---|---|---|---|
| AI chat | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| Interactive whiteboard | Yes | Yes | Yes | Yes | No | No | No | No | No |
| PDF upload | No | No | No | No | Yes | Yes | Yes | Yes | Yes |
| Document Q&A | No | No | No | No | Yes | Yes | Yes | Yes | Yes |
| RAG | No | No | No | No | Yes | Yes | Yes | Yes | Yes |
| Summarization | No | No | No | No | Yes | Yes | Yes | Yes | Yes |
| Quiz generation | No | No | No | No | Yes | Yes | Yes | No | Yes |
| Step-by-step explanations| Yes | Yes | Yes | Yes | Yes | No | No | No | No |
| Math support | Yes | Yes | Yes | Yes | Partial| No | No | No | No |
| Voice support | No | Yes | No | No | No | Yes | Yes | No | No |
| Learning progress tracking| No | No | No | Yes | Yes | No | No | No | No |
| Authentication | Partial| Yes | Yes | Yes | Yes | Partial| Yes | Yes | Yes |
| Database | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| Responsive UI | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| Open-source license | AGPL-3.0| Unverified| MIT | Unverified| MIT | Unverified| Unverified| Unverified| Unverified|

*Note: Agathon and StudySync were excluded due to missing/inaccessible code.*

### Feature Gap Analysis

| Feature | ANVIX Current Status | Relevant Reference | Student Benefit | Complexity | Priority |
|---|---|---|---|---|---|
| AI whiteboard | UI only (`Whiteboard.tsx`) | HeyTutor, ai-math | Visualizing concepts interactively. | High | Medium |
| Step-by-step tutor | Partially implemented | EchoAI, ai-math | Reduces cognitive overload. | Medium | High |
| PDF-based AI chat | Implemented (In-memory) | OpenTutor | Core study capability. | Low | Done |
| RAG document retrieval | Partially implemented | OpenTutor | Accurate, grounded answers. | Medium | High |
| AI quiz generation | Backend only (`generate_questions`) | Clark AI, ExplainIt | Active recall testing. | Low | High |
| Personalized explanations | Partially implemented | ai-math-tutor | Adaptive learning. | High | Phase 4 |
| Voice-based tutoring | Implemented (ADA) | StudyOnce | Hands-free learning. | Medium | Done |
