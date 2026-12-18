from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api import chat, ocr, memory, scenario, evaluate, docs, user, billing, whiteboard
from app.middleware.logger import LoggingMiddleware
from app.middleware.rate_limiter import RateLimitMiddleware
from app.middleware.auth import AuthMiddleware

app = FastAPI(title="Anvix API", version="0.1.0")

# CORS - must be first middleware so OPTIONS preflight is handled
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://anvix.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Custom middleware
app.add_middleware(AuthMiddleware)
app.add_middleware(LoggingMiddleware)
app.add_middleware(RateLimitMiddleware)

# Routers
for router in (chat.router, ocr.router, memory.router, scenario.router,
               evaluate.router, docs.router, user.router, billing.router, user.auth_router, whiteboard.router):
    app.include_router(router, prefix="/api")


@app.get("/health")
def health():
    return {"status": "ok", "version": "0.1.0", "service": "Anvix Next-Gen Adaptive AI Platform"}
