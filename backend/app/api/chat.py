import json
import uuid
import logging
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException, Query, UploadFile, File, Depends
from pydantic import BaseModel
from typing import Optional, List, Dict, Any

from app.services import ai_gateway, usage_service
from app.services.json_store import get_cache_path, load_json, save_json_atomic
from app.engines import rag_engine, voice_engine
from app.database import supabase
from app.middleware.auth import get_current_user, normalize_user_id, is_same_user

logger = logging.getLogger("anvix.chat")

router = APIRouter(prefix="/chat", tags=["AI Chat & ADA Assistant"])


def _chat_store_file() -> str:
    return get_cache_path("chat_history.json")


def _load_persisted_chat() -> Dict[str, Dict[str, Any]]:
    data = load_json(_chat_store_file(), dict)
    return data if isinstance(data, dict) else {}


def _save_persisted_chat():
    save_json_atomic(_chat_store_file(), _chat_sessions)


_chat_sessions: Dict[str, Dict[str, Any]] = _load_persisted_chat()


def _resolve_auth_user_id(current_user: Dict[str, Any]) -> str:
    return normalize_user_id(current_user.get("id")) or current_user["id"]


# ── System prompt - defines Anvix's AI persona ───────────────────────────────
SYSTEM_PROMPT = """You are Anvix, a personalized AI Learning Twin for students.
Your role:
- Answer academic questions accurately and clearly
- Explain concepts step-by-step at the student's level
- Use examples, analogies, and structured explanations
- When relevant, reference the student's uploaded study material
- Always be encouraging and supportive
- If asked something unrelated to learning/studying, gently steer back to academics
- Keep answers concise but thorough - prefer bullet points and numbered steps
- Use the provided context (if any) to ground your answer in the student's own materials

Important: Never make up facts. If unsure, say so and suggest the student verify in their textbook."""


class MessageRequest(BaseModel):
    user_id: Optional[str] = None
    message: str
    session_id: Optional[str] = None
    use_rag: Optional[bool] = True
    provider: Optional[str] = "auto"
    mode: Optional[str] = "study"


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    user_id: Optional[str] = None
    messages: List[ChatMessage]
    session_id: Optional[str] = None
    provider: Optional[str] = "auto"
    mode: Optional[str] = "study"


@router.get("/")
def chat_root():
    return {
        "message": "Chat route working!",
        "ai_provider": ai_gateway.provider_name(),
        "ai_available": ai_gateway.is_available(),
    }


@router.get("/providers")
def list_providers():
    """Return only genuinely configured AI providers."""
    return {"providers": ai_gateway.get_configured_providers()}


@router.get("/ai-status")
def get_ai_router_status(verify: bool = False):
    """
    Returns live Dual-AI Router status, primary/fallback defaults, task routing rules,
    per-provider and per-model RPM/TPM/daily quota telemetry, and optional live Gemini model verification
    (never exposes API keys).
    """
    from app.services.ai.config import (
        SUPPLIED_ACCOUNT_QUOTA_PROFILES,
        get_default_gemini_model,
        get_default_groq_model,
        get_fallback_provider,
        get_primary_provider,
        get_secondary_gemini_model,
        get_task_routing_table,
    )
    from app.services.ai.providers.gemini import verify_available_models
    from app.services.ai.usage import get_quota_snapshot

    out = {
        "primary_provider": get_primary_provider(),
        "fallback_provider": get_fallback_provider(),
        "recommended_models": {
            "gemini_primary": get_default_gemini_model(),
            "gemini_secondary": get_secondary_gemini_model(),
            "groq_capable": get_default_groq_model("capable"),
            "groq_fast": get_default_groq_model("fast"),
        },
        "providers": ai_gateway.get_configured_providers(),
        "task_routing": get_task_routing_table(),
        "supplied_quota_profiles": SUPPLIED_ACCOUNT_QUOTA_PROFILES,
        "quota": get_quota_snapshot(),
    }
    if verify:
        out["gemini_model_verification"] = verify_available_models(ai_gateway.get_gemini_key())
    return out


def _restore_session_from_supabase(session_id: Optional[str], target_id: str) -> Optional[Dict[str, Any]]:
    if not supabase:
        return None
    try:
        query = supabase.table("conversations").select("*").eq("user_id", target_id)
        if session_id:
            query = query.eq("id", session_id)
        else:
            query = query.order("updated_at", desc=True)
        res_conv = query.limit(1).execute()
        if res_conv and res_conv.data:
            conv = res_conv.data[0]
            conv_id = conv["id"]
            res_msgs = (
                supabase.table("chat_messages")
                .select("*")
                .eq("conversation_id", conv_id)
                .order("created_at", desc=False)
                .execute()
            )
            msgs = [
                {
                    "id": m["id"],
                    "role": m["role"],
                    "content": m["content"],
                    "timestamp": m.get("created_at", ""),
                    "citations": m.get("citations", []),
                }
                for m in (res_msgs.data or [])
            ]
            sess_record = {
                "id": conv_id,
                "user_id": target_id,
                "title": conv.get("title", "Study Chat"),
                "mode": conv.get("mode", "study"),
                "provider": conv.get("provider", "auto"),
                "created_at": conv.get("created_at", ""),
                "updated_at": conv.get("updated_at", ""),
                "messages": msgs,
            }
            _chat_sessions[conv_id] = sess_record
            _save_persisted_chat()
            return sess_record
    except Exception as e:
        logger.warning(f"[chat] Supabase history restore notice: {e}")
    return None


@router.get("/history")
def get_chat_history(
    session_id: Optional[str] = Query(None),
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Retrieves full chat message history for the authenticated user and session.
    """
    target_id = _resolve_auth_user_id(current_user)

    if session_id:
        if session_id in _chat_sessions:
            sess = _chat_sessions[session_id]
            if not is_same_user(sess.get("user_id"), target_id):
                raise HTTPException(status_code=403, detail="Unauthorized to access this conversation")
            return {
                "session_id": session_id,
                "title": sess.get("title", "Study Chat"),
                "messages": sess.get("messages", []),
            }
        restored = _restore_session_from_supabase(session_id, target_id)
        if restored:
            return {
                "session_id": restored["id"],
                "title": restored.get("title", "Study Chat"),
                "messages": restored.get("messages", []),
            }
        return {"session_id": session_id, "title": "New Chat", "messages": []}

    user_sessions = [
        s for s in _chat_sessions.values()
        if is_same_user(s.get("user_id"), target_id)
    ]
    if user_sessions:
        latest = sorted(user_sessions, key=lambda s: s.get("updated_at", ""), reverse=True)[0]
        return {
            "session_id": latest["id"],
            "title": latest.get("title", "Study Chat"),
            "messages": latest.get("messages", []),
        }

    restored = _restore_session_from_supabase(None, target_id)
    if restored:
        return {
            "session_id": restored["id"],
            "title": restored.get("title", "Study Chat"),
            "messages": restored.get("messages", []),
        }

    if supabase:
        try:
            chat_files = supabase.storage.from_("documents").list(f"chat/{target_id}")
            if chat_files:
                latest_file = sorted(chat_files, key=lambda x: x.get("created_at", ""), reverse=True)[0]
                file_name = latest_file["name"]
                content_bytes = supabase.storage.from_("documents").download(f"chat/{target_id}/{file_name}")
                loaded_sess = json.loads(content_bytes.decode("utf-8"))
                s_id = loaded_sess.get("id") or file_name.replace(".json", "")
                _chat_sessions[s_id] = loaded_sess
                _save_persisted_chat()
                return {
                    "session_id": s_id,
                    "title": loaded_sess.get("title", "Restored Chat"),
                    "messages": loaded_sess.get("messages", []),
                }
        except Exception:
            pass

    return {"session_id": None, "title": "New Chat", "messages": []}


@router.get("/sessions")
def list_sessions(current_user: Dict[str, Any] = Depends(get_current_user)):
    """Lists saved conversation sessions for the authenticated user."""
    target_id = _resolve_auth_user_id(current_user)
    sessions_map: Dict[str, Dict[str, Any]] = {}

    if supabase:
        try:
            res = (
                supabase.table("conversations")
                .select("id, title, mode, created_at, updated_at")
                .eq("user_id", target_id)
                .order("updated_at", desc=True)
                .limit(50)
                .execute()
            )
            for row in (res.data or []):
                sessions_map[row["id"]] = {
                    "id": row["id"],
                    "title": row.get("title", "Study Chat"),
                    "mode": row.get("mode", "study"),
                    "created_at": row.get("created_at", ""),
                    "updated_at": row.get("updated_at", ""),
                    "message_count": 0,
                    "preview": "",
                }
        except Exception:
            pass

    for s in _chat_sessions.values():
        if is_same_user(s.get("user_id"), target_id):
            sessions_map[s["id"]] = {
                "id": s["id"],
                "title": s.get("title", "Study Chat"),
                "mode": s.get("mode", "study"),
                "created_at": s.get("created_at", ""),
                "updated_at": s.get("updated_at", ""),
                "message_count": len(s.get("messages", [])),
                "preview": s.get("messages", [{}])[-1].get("content", "")[:100] if s.get("messages") else "",
            }

    return {
        "sessions": sorted(sessions_map.values(), key=lambda x: x.get("updated_at", ""), reverse=True)
    }


@router.delete("/sessions/{session_id}")
def delete_session(
    session_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """Deletes a chat session owned by the authenticated user."""
    target_id = _resolve_auth_user_id(current_user)
    sess = _chat_sessions.get(session_id)
    if sess and not is_same_user(sess.get("user_id"), target_id):
        raise HTTPException(status_code=403, detail="Unauthorized to delete this conversation")

    if not sess and supabase:
        try:
            conv_check = supabase.table("conversations").select("id, user_id").eq("id", session_id).maybe_single().execute()
            if conv_check and conv_check.data and not is_same_user(conv_check.data.get("user_id"), target_id):
                raise HTTPException(status_code=403, detail="Unauthorized to delete this conversation")
        except HTTPException:
            raise
        except Exception:
            pass

    _chat_sessions.pop(session_id, None)
    _save_persisted_chat()

    if supabase:
        try:
            supabase.table("chat_messages").delete().eq("conversation_id", session_id).eq("user_id", target_id).execute()
            supabase.table("conversations").delete().eq("id", session_id).eq("user_id", target_id).execute()
        except Exception:
            pass
        try:
            supabase.storage.from_("documents").remove([f"chat/{target_id}/{session_id}.json"])
        except Exception:
            pass

    return {"status": "deleted", "id": session_id}


@router.post("/message")
def send_message(
    req: MessageRequest,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Single-message chat endpoint used by the frontend.
    Enforces server-side AI usage limits, grounds response via RAG,
    and reliably persists prompts and responses across sessions and refreshes.
    """
    user_id = _resolve_auth_user_id(current_user)
    provider = req.provider or "auto"

    session_id = req.session_id or str(uuid.uuid4())
    now_iso = datetime.now(timezone.utc).isoformat()
    now_str = datetime.now().strftime("%I:%M %p")

    if session_id in _chat_sessions:
        session_record = _chat_sessions[session_id]
        if not is_same_user(session_record.get("user_id"), user_id):
            raise HTTPException(status_code=403, detail="Unauthorized to access this conversation")
    else:
        clean_title = req.message.strip().split("\n")[0][:45]
        session_record = {
            "id": session_id,
            "user_id": user_id,
            "title": clean_title or "Study Chat",
            "mode": req.mode or "study",
            "provider": provider,
            "created_at": now_iso,
            "updated_at": now_iso,
            "messages": [],
        }
        _chat_sessions[session_id] = session_record

    usage_service.check_and_deduct(
        user_id=user_id,
        feature="chat",
        provider=provider
    )

    user_msg_id = str(uuid.uuid4())
    user_msg = {
        "id": user_msg_id,
        "role": "user",
        "content": req.message,
        "timestamp": now_str,
    }
    session_record["messages"].append(user_msg)
    session_record["updated_at"] = now_iso

    context_block = ""
    citation_list = []
    if req.use_rag:
        docs = rag_engine.retrieve(req.message, user_id=user_id, top_k=2)
        if docs:
            citations_str = "\n".join(
                f"[{d.get('doc_title', 'Document')} - p.{d.get('page', 1)}]: {d.get('text', '')[:300]}"
                for d in docs
            )
            context_block = f"\n\n---\nRELEVANT STUDY MATERIAL (use this to ground your answer):\n{citations_str}\n---"
            citation_list = [
                {
                    "title": d.get("doc_title", "Document"),
                    "page": d.get("page", 1),
                    "snippet": d.get("text", "")[:180],
                }
                for d in docs
            ]

    recent_history = session_record["messages"][-12:]
    llm_messages = [{"role": m["role"], "content": m["content"]} for m in recent_history]

    if context_block and llm_messages:
        llm_messages[-1]["content"] += context_block

    sys_prompt = ai_gateway.MODE_SYSTEM_PROMPTS.get(req.mode or "study", SYSTEM_PROMPT)

    try:
        reply = ai_gateway.chat_completion(
            messages=llm_messages,
            system_prompt=sys_prompt,
            provider=provider,
            temperature=0.65,
            max_tokens=850,
            task_type="fast_qa",
        )
    except Exception as e:
        from app.services.ai.errors import AIErrorCode, AIProviderError
        if isinstance(e, AIProviderError):
            status_map = {
                AIErrorCode.RATE_LIMITED: 429,
                AIErrorCode.QUOTA_EXHAUSTED: 429,
                AIErrorCode.API_TIMEOUT: 504,
                AIErrorCode.API_KEY_MISSING: 503,
                AIErrorCode.INVALID_API_KEY: 400,
            }
            raise HTTPException(
                status_code=status_map.get(e.code, 502),
                detail={
                    "error": e.code,
                    "message": e.message,
                    "provider": e.provider,
                    "model": e.model,
                    "retryable": e.retryable,
                },
            )
        reply = f"Notice: AI provider not configured. Details: {e}"

    ai_msg_id = str(uuid.uuid4())
    ai_msg = {
        "id": ai_msg_id,
        "role": "assistant",
        "content": reply,
        "timestamp": datetime.now().strftime("%I:%M %p"),
        "citations": citation_list,
    }
    session_record["messages"].append(ai_msg)
    session_record["updated_at"] = datetime.now(timezone.utc).isoformat()
    _save_persisted_chat()

    if supabase:
        try:
            supabase.table("conversations").upsert({
                "id": session_id,
                "user_id": user_id,
                "title": session_record["title"],
                "mode": session_record.get("mode", "study"),
                "provider": provider,
                "updated_at": session_record["updated_at"],
            }).execute()

            supabase.table("chat_messages").insert([
                {
                    "id": user_msg_id,
                    "conversation_id": session_id,
                    "user_id": user_id,
                    "role": "user",
                    "content": req.message,
                    "citations": [],
                    "provider": provider,
                },
                {
                    "id": ai_msg_id,
                    "conversation_id": session_id,
                    "user_id": user_id,
                    "role": "assistant",
                    "content": reply,
                    "citations": citation_list,
                    "provider": provider,
                }
            ]).execute()
        except Exception as e:
            logger.warning(f"[chat] Supabase table insert notice: {e}")

        try:
            backup_bytes = json.dumps(session_record, indent=2, default=str).encode("utf-8")
            supabase.storage.from_("documents").upload(
                path=f"chat/{user_id}/{session_id}.json",
                file=backup_bytes,
                file_options={"content-type": "application/json", "upsert": "true"}
            )
        except Exception as e:
            logger.warning(f"[chat] Supabase storage chat backup notice: {e}")

    return {
        "reply": reply,
        "session_id": session_id,
        "provider": provider,
        "citations": citation_list,
        "user_message_id": user_msg_id,
        "assistant_message_id": ai_msg_id,
        "ai_meta": ai_gateway.get_last_ai_meta(),
    }


@router.post("/")
def chat(
    req: ChatRequest,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """Multi-turn chat endpoint with plan usage verification, role sanitization, and persistence."""
    user_id = _resolve_auth_user_id(current_user)
    provider = req.provider or "auto"
    session_id = req.session_id or str(uuid.uuid4())
    now_iso = datetime.now(timezone.utc).isoformat()
    now_str = datetime.now().strftime("%I:%M %p")

    if session_id in _chat_sessions:
        session_record = _chat_sessions[session_id]
        if not is_same_user(session_record.get("user_id"), user_id):
            raise HTTPException(status_code=403, detail="Unauthorized to access this conversation")
    else:
        session_record = {
            "id": session_id,
            "user_id": user_id,
            "title": "Study Chat",
            "mode": req.mode or "study",
            "provider": provider,
            "created_at": now_iso,
            "updated_at": now_iso,
            "messages": [],
        }
        _chat_sessions[session_id] = session_record

    usage_service.check_and_deduct(
        user_id=user_id,
        feature="chat",
        provider=provider
    )

    # Restrict client-supplied roles to prevent system-prompt injection
    sanitized_messages = []
    for m in req.messages[-12:]:
        safe_role = "assistant" if m.role == "assistant" else "user"
        sanitized_messages.append({"role": safe_role, "content": m.content})
        session_record["messages"].append({
            "id": str(uuid.uuid4()),
            "role": safe_role,
            "content": m.content,
            "timestamp": now_str,
        })

    sys_prompt = ai_gateway.MODE_SYSTEM_PROMPTS.get(req.mode or "study", SYSTEM_PROMPT)

    try:
        reply = ai_gateway.chat_completion(
            messages=sanitized_messages,
            system_prompt=sys_prompt,
            provider=provider,
            temperature=0.65,
            max_tokens=850,
            task_type="fast_qa",
        )
    except Exception as e:
        from app.services.ai.errors import AIErrorCode, AIProviderError
        if isinstance(e, AIProviderError):
            status_map = {
                AIErrorCode.RATE_LIMITED: 429,
                AIErrorCode.QUOTA_EXHAUSTED: 429,
                AIErrorCode.API_TIMEOUT: 504,
                AIErrorCode.API_KEY_MISSING: 503,
                AIErrorCode.INVALID_API_KEY: 400,
            }
            raise HTTPException(
                status_code=status_map.get(e.code, 502),
                detail={"error": e.code, "message": e.message, "provider": e.provider, "retryable": e.retryable},
            )
        reply = f"Notice: AI provider not configured: {e}"

    ai_msg_id = str(uuid.uuid4())
    session_record["messages"].append({
        "id": ai_msg_id,
        "role": "assistant",
        "content": reply,
        "timestamp": datetime.now().strftime("%I:%M %p"),
    })
    session_record["updated_at"] = datetime.now(timezone.utc).isoformat()
    _save_persisted_chat()

    return {"reply": reply, "session_id": session_id, "provider": provider, "citations": [], "ai_meta": ai_gateway.get_last_ai_meta()}


@router.post("/voice")
async def voice_to_text(
    file: UploadFile = File(...),
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """Transcribes recorded student voice audio using Whisper API."""
    audio_bytes = await file.read()
    res = voice_engine.transcribe_audio(audio_bytes, filename=file.filename or "voice.webm")
    if not res.get("success"):
        raise HTTPException(status_code=400, detail=res.get("error", "Voice transcription failed"))
    return {"text": res.get("text", ""), "provider": res.get("provider", "Whisper")}


# ── ADA Voice Assistant Endpoint ─────────────────────────────────────────────
class AdaVoiceRequest(BaseModel):
    user_id: Optional[str] = None
    message: str
    session_id: Optional[str] = None
    document_id: Optional[str] = None
    material_title: Optional[str] = None
    material_content: Optional[str] = None
    language: Optional[str] = "en"
    provider: Optional[str] = "auto"

ADA_SYSTEM_PROMPT = """You are ADA (Adaptive Digital Assistant), the official real-time intelligent voice assistant for Anvix — Next-Gen Adaptive AI Learning Twin Platform.
Your voice persona:
- Concise, clear, natural, spoken-friendly responses. Keep answers between 2 to 4 sentences when possible so speech is punchy and pleasant to listen to.
- If asked a complex study concept, explain it simply using intuitive metaphors.
- When study material is provided, ground your answer directly in that material.
- If the user asks you to navigate somewhere (e.g. "take me to dashboard", "open study workspace", "show my memory"), acknowledge warmly in voice.
- Support English, Marathi, and Hindi queries naturally. Respond in the same language the student spoke to you.
- Never use markdown headers, large bullet lists, or emojis in spoken voice replies because they sound awkward when read aloud by text-to-speech. Use smooth conversational phrasing."""

def detect_voice_command(text: str) -> Optional[dict]:
    t = text.lower().strip()
    if any(k in t for k in ["open dashboard", "go to dashboard", "open my dashboard", "take me to dashboard", "open home"]):
        return {"type": "navigate", "target": "/home", "description": "Navigating to Dashboard"}
    if any(k in t for k in ["open study", "go to study", "study workspace", "open workspace", "take me to study"]):
        return {"type": "navigate", "target": "/study", "description": "Opening AI Study Workspace"}
    if any(k in t for k in ["learning twin", "open memory", "my memory", "go to memory", "retention"]):
        return {"type": "navigate", "target": "/memory", "description": "Opening Learning Twin"}
    if any(k in t for k in ["open scenarios", "go to scenarios", "scenario simulator", "simulations"]):
        return {"type": "navigate", "target": "/scenario", "description": "Opening Scenario Simulator"}
    if any(k in t for k in ["open ocr", "scan notes", "notes ocr", "open notes"]):
        return {"type": "navigate", "target": "/ocr", "description": "Opening OCR & Notes"}
    if any(k in t for k in ["pricing", "upgrade to pro", "subscription plan", "pro plan"]):
        return {"type": "navigate", "target": "/pricing", "description": "Opening Pricing Plans"}
    if any(k in t for k in ["billing", "my billing", "customer portal", "manage plan"]):
        return {"type": "navigate", "target": "/billing", "description": "Opening Billing & Subscription"}
    
    if any(k in t for k in ["summarize", "summarise", "summary of this", "summarize document"]):
        return {"type": "summarize", "description": "Generating document summary"}
    if any(k in t for k in ["exam questions", "practice questions", "generate questions", "important questions"]):
        return {"type": "exam_questions", "description": "Generating exam practice questions"}
    if any(k in t for k in ["explain simply", "explain like i am five", "simple explanation"]):
        return {"type": "explain_simply", "description": "Explaining concept simply"}
    if any(k in t for k in ["study notes", "create notes", "make notes"]):
        return {"type": "study_notes", "description": "Creating study notes"}
    if any(k in t for k in ["stop speaking", "shut up", "be quiet", "stop talking", "hush"]):
        return {"type": "stop", "description": "Stopping speech output"}
    if any(k in t for k in ["clear conversation", "clear chat", "reset chat", "start over"]):
        return {"type": "clear", "description": "Clearing conversation"}
    return None

@router.post("/ada")
def ada_voice_chat(
    req: AdaVoiceRequest,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Dedicated ADA Voice Assistant endpoint with conversation persistence.
    """
    user_id = _resolve_auth_user_id(current_user)
    provider = req.provider or "auto"

    session_id = req.session_id or f"ada-{uuid.uuid4()}"
    now_iso = datetime.now(timezone.utc).isoformat()
    now_str = datetime.now().strftime("%I:%M %p")

    if session_id in _chat_sessions:
        session_record = _chat_sessions[session_id]
        if not is_same_user(session_record.get("user_id"), user_id):
            raise HTTPException(status_code=403, detail="Unauthorized to access this voice session")
    else:
        session_record = {
            "id": session_id,
            "user_id": user_id,
            "title": "ADA Voice Session",
            "mode": "voice",
            "provider": provider,
            "created_at": now_iso,
            "updated_at": now_iso,
            "messages": [],
        }
        _chat_sessions[session_id] = session_record

    usage_service.check_and_deduct(
        user_id=user_id,
        feature="chat",
        provider=provider
    )

    session_record["messages"].append({
        "id": str(uuid.uuid4()),
        "role": "user",
        "content": req.message,
        "timestamp": now_str,
    })

    command = detect_voice_command(req.message)

    doc_context = ""
    if req.material_content:
        doc_context = f"\n\n[Current Study Material: {req.material_title or 'Selected Document'}]\n{req.material_content[:1500]}"
    elif req.document_id:
        docs = rag_engine.retrieve(req.message, user_id=user_id, doc_id=req.document_id, top_k=2)
        if docs:
            citations = "\n".join(f"[{d.get('doc_title', 'Material')} - p.{d.get('page', 1)}]: {d.get('text', '')[:200]}" for d in docs)
            doc_context = f"\n\n[Referenced Study Material]\n{citations}"

    recent_history = session_record["messages"][-6:]
    llm_messages = [{"role": m["role"], "content": m["content"]} for m in recent_history]
    if doc_context and llm_messages:
        llm_messages[-1]["content"] += doc_context

    lang_hint = ""
    if req.language == "mr":
        lang_hint = "\nPlease respond in Marathi (मराठी) with clear, student-friendly academic phrasing."
    elif req.language == "hi":
        lang_hint = "\nPlease respond in Hindi (हिंदी) with clear, student-friendly academic phrasing."

    full_system = ADA_SYSTEM_PROMPT + lang_hint

    try:
        reply = ai_gateway.chat_completion(
            messages=llm_messages,
            system_prompt=full_system,
            provider=provider,
            temperature=0.6,
            max_tokens=300,
        )
    except Exception as e:
        if command and command.get("type") == "navigate":
            reply = f"Sure, taking you to {command.get('description', 'your page')}."
        else:
            reply = f"I am currently having trouble reaching the AI brain, but I understood your request: {req.message}"

    session_record["messages"].append({
        "id": str(uuid.uuid4()),
        "role": "assistant",
        "content": reply,
        "timestamp": datetime.now().strftime("%I:%M %p"),
    })
    session_record["updated_at"] = datetime.now(timezone.utc).isoformat()
    _save_persisted_chat()

    return {
        "reply": reply,
        "command": command,
        "session_id": session_id,
        "language": req.language or "en",
        "has_context": bool(doc_context)
    }
