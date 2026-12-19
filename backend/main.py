import os
import logging
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.api import chat, ocr, memory, scenario, evaluate, docs, user, billing, whiteboard
from app.middleware.logger import LoggingMiddleware
from app.middleware.rate_limiter import RateLimitMiddleware
from app.middleware.auth import AuthMiddleware

logger = logging.getLogger("anvix.main")

app = FastAPI(title="Anvix API", version="0.1.0")

_allowed_origins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "https://anvix.vercel.app",
    "https://anvix-twin.vercel.app",
    "https://anvix-seven.vercel.app",
]
for _env_origin in (os.getenv("FRONTEND_URL"), os.getenv("APP_URL")):
    if _env_origin and _env_origin.strip() not in _allowed_origins:
        _allowed_origins.append(_env_origin.strip().rstrip("/"))

# Inner custom middlewares first
app.add_middleware(AuthMiddleware)
app.add_middleware(LoggingMiddleware)
app.add_middleware(RateLimitMiddleware)

# CORS MUST be added LAST so Starlette places it outermost (index 0) to wrap 429/auth/error responses
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def _unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled exception on %s %s: %s", request.method, request.url.path, exc)
    headers = {}
    origin = (request.headers.get("origin") or "").rstrip("/")
    if origin and origin in _allowed_origins:
        headers["Access-Control-Allow-Origin"] = origin
        headers["Access-Control-Allow-Credentials"] = "true"
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error. Please try again."},
        headers=headers,
    )

# Routers
for router in (chat.router, ocr.router, memory.router, scenario.router,
               evaluate.router, docs.router, user.router, billing.router, user.auth_router, whiteboard.router):
    app.include_router(router, prefix="/api")


@app.get("/health")
def health():
    return {"status": "ok", "version": "0.1.0", "service": "Anvix Next-Gen Adaptive AI Platform"}
