# Traceability Matrix

| Feature | FRs / US | Backend | Frontend |
|---|---|---|---|
| Personalized revision | FR-TWIN-01..05 | engines/learning_twin.py | components/memory/ |
| Textbook-grounded AI | FR-RAG-01..05, US-10 | engines/rag_engine.py, /api/chat | components/chat/ |
| Handwritten notes | FR-OCR-01..05, US-01 | engines/ocr_engine.py | components/ocr/ |
| Practical learning | FR-SCN-01..04, US-04 | engines/scenario_engine.py | components/scenario/ |
| Visual learning | FR-3D-01..04, US-05 | — | components/canvas3d/ |
| Logic feedback | FR-EVAL-01..04, US-07 | engines/answer_evaluator.py | components/evaluate/ |
| Subscriptions | FR-SUB-01..08 | api/billing.py, services/billing.py | lib/billing.ts |
