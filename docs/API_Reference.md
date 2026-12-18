# Anvix API Reference

| Endpoint | Method | Description | Auth |
|---|---|---|---|
| /api/chat | POST | Grounded chatbot message | JWT |
| /api/ocr/upload | POST | Upload image/PDF for OCR (max 10 MB, 5 pages) | JWT |
| /api/memory/status | GET | Read retention scores | JWT |
| /api/memory/update | POST | Update retention after review | JWT |
| /api/scenario/start | POST | Start a scenario | JWT |
| /api/scenario/evaluate | POST | Score scenario response | JWT |
| /api/answer/evaluate | POST | Score written answer | JWT |
| /api/revision/schedule | GET | Today's revision schedule | JWT |
| /api/user/profile | GET | Profile + Exam Readiness | JWT |
| /api/docs/upload | POST | Upload textbook to knowledge base | JWT |
| /api/billing/checkout | POST | Create hosted checkout session | JWT |
| /api/billing/subscription | GET | Plan, status, renewal, entitlements | JWT |
| /api/billing/portal | POST | Billing portal session | JWT |
| /api/billing/webhook | POST | Provider events (signature mandatory, no JWT) | — |

## Targets (SRD B7)
RAG < 3s P95 · OCR < 10s/page · 3D load < 3s · 500 req/s · bundle < 500 KB · Recall@5 > 0.90
