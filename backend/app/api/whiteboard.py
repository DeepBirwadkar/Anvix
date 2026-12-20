import os
import uuid
import json
from datetime import datetime
from typing import Optional, Dict, Any
from pydantic import BaseModel
from fastapi import APIRouter, HTTPException, Depends
import httpx

from app.services.json_store import get_cache_path, load_json, save_json_atomic
from app.middleware.auth import get_current_user, normalize_user_id, is_same_user

router = APIRouter(prefix="/whiteboard", tags=["whiteboard"])


def _get_groq_key() -> str:
    """Dynamically resolve Groq API key."""
    try:
        from app.services.ai_gateway import get_groq_key
        key = get_groq_key()
        if key:
            return key
    except Exception:
        pass
    return (os.getenv("GROQ_API_KEY") or os.getenv("VITE_GROQ_API_KEY") or "").strip()


GROQ_BASE = "https://api.groq.com/openai/v1"
GROQ_VISION_MODELS = [
    "meta-llama/llama-4-scout-17b-16e-instruct",
    "meta-llama/llama-4-maverick-17b-128e-instruct",
    "llama-3.2-11b-vision-preview",
]


def _wb_store_file() -> str:
    return get_cache_path("whiteboards.json")


def _load_persisted_whiteboards() -> Dict[str, Dict[str, Any]]:
    data = load_json(_wb_store_file(), dict)
    return data if isinstance(data, dict) else {}


def _save_persisted_whiteboards():
    save_json_atomic(_wb_store_file(), _whiteboard_sessions)


_whiteboard_sessions: Dict[str, Dict[str, Any]] = _load_persisted_whiteboards()


def _resolve_auth_user_id(current_user: Dict[str, Any]) -> str:
    return normalize_user_id(current_user.get("id")) or current_user["id"]


class WhiteboardReviewRequest(BaseModel):
    image_base64: str
    cropped_image_base64: Optional[str] = None
    region_hint: Optional[str] = None
    mode: str = "hint"
    depth: str = "normal"
    user_question: Optional[str] = None
    user_id: Optional[str] = None


class WhiteboardTeachRequest(BaseModel):
    prompt: str
    depth: str = "normal"
    provider: Optional[str] = "auto"
    image_base64: Optional[str] = None
    user_id: Optional[str] = None


class WhiteboardSaveRequest(BaseModel):
    title: str = "Untitled Whiteboard"
    canvas_data: str
    thumbnail_url: Optional[str] = None
    topic: Optional[str] = None
    user_id: Optional[str] = None


async def _call_groq_vision(image_data_url: str, prompt: str) -> str:
    """Send canvas drawing to user-configured Vision API (Groq, OpenAI, or Custom) asynchronously."""
    from app.services import ai_gateway

    if not image_data_url.startswith("data:image"):
        image_data_url = f"data:image/png;base64,{image_data_url}"

    vision_messages = [
        {
            "role": "user",
            "content": [
                {"type": "text", "text": prompt},
                {"type": "image_url", "image_url": {"url": image_data_url}},
            ],
        }
    ]

    api_key = _get_groq_key()
    pref = ai_gateway.get_preferred_provider()
    custom_cfg = ai_gateway.get_custom_provider_config()
    openai_key = ai_gateway.get_openai_key()
    gemini_key = ai_gateway.get_gemini_key()

    # If user explicitly chose custom or openai (or only has those configured), use them for Vision
    if pref == "custom" and custom_cfg["base_url"]:
        import anyio
        return await anyio.to_thread.run_sync(
            lambda: ai_gateway._call_custom(vision_messages, max_tokens=1200, temperature=0.4)
        )
    if (pref in ("gemini", "auto") or not api_key) and gemini_key:
        import anyio
        from app.services.ai.providers import gemini as gemini_provider
        b64_data = image_data_url.split(",", 1)[1] if "," in image_data_url else image_data_url
        mime = "image/png"
        if image_data_url.startswith("data:") and ";" in image_data_url:
            mime = image_data_url[5:image_data_url.index(";")]
        try:
            res = await anyio.to_thread.run_sync(
                lambda: gemini_provider.call_chat(
                    api_key=gemini_key,
                    messages=[{
                        "role": "user",
                        "content": [
                            {"type": "text", "text": prompt},
                            {"type": "inline_data", "inline_data": {"mime_type": mime, "data": b64_data}},
                        ],
                    }],
                    tier="capable",
                    temperature=0.4,
                    max_tokens=1200,
                )
            )
            return res["content"].strip()
        except Exception:
            if not api_key and not openai_key:
                raise
    if (pref == "openai" or not api_key) and openai_key:
        async with httpx.AsyncClient(timeout=35.0) as client:
            r = await client.post(
                f"{ai_gateway.OPENAI_BASE}/chat/completions",
                headers={"Authorization": f"Bearer {openai_key}", "Content-Type": "application/json"},
                json={"model": ai_gateway.get_openai_model(), "messages": vision_messages, "max_tokens": 1200, "temperature": 0.4},
            )
            r.raise_for_status()
            return r.json()["choices"][0]["message"]["content"].strip()

    if not api_key:
        raise RuntimeError("No Vision API key configured. Add a Gemini, Groq, OpenAI, or Custom API key in Profile -> API Keys.")

    payload = {
        "model": GROQ_VISION_MODELS[0],
        "messages": vision_messages,
        "max_tokens": 1200,
        "temperature": 0.4,
    }

    last_error = None
    async with httpx.AsyncClient(timeout=35.0) as client:
        for model in GROQ_VISION_MODELS:
            payload["model"] = model
            try:
                r = await client.post(
                    f"{GROQ_BASE}/chat/completions",
                    headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                    json=payload,
                )
                if r.status_code == 200:
                    data = r.json()
                    return data["choices"][0]["message"]["content"].strip()
                last_error = f"{r.status_code}: {r.text}"
            except Exception as e:
                last_error = str(e)

    raise RuntimeError(f"Vision API call failed: {last_error}")


@router.post("/review")
async def review_whiteboard(
    req: WhiteboardReviewRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """
    Socratic step-by-step diagnostic review of student's whiteboard drawing.
    """
    effective_user_id = _resolve_auth_user_id(current_user)

    if not req.image_base64:
        raise HTTPException(status_code=400, detail="Missing canvas image data")

    mode = req.mode.lower() if req.mode in ("hint", "check", "explain", "ocr") else "hint"
    depth = req.depth.lower() if req.depth in ("new", "normal", "revision") else "normal"
    depth_instruction = {
        "new": "Explain gently for a first-time learner using everyday analogies and breaking down every symbol.",
        "normal": "Give balanced, clear engineering/math guidance.",
        "revision": "Be crisp and exam-focused (highlight key formulas, marks-scoring steps, and common traps).",
    }[depth]
    region_context = (
        f"\nNotice: The student circled/highlighted a specific region ({req.region_hint or 'focus box'}) on the board to ask their doubt."
        if req.cropped_image_base64 or req.region_hint
        else ""
    )
    question_context = f"\nStudent question/context: '{req.user_question}'" if req.user_question else ""

    if mode == "hint":
        prompt = (
            "You are ANVIX, an expert Socratic AI Engineering and Math Tutor. "
            "Examine this student's handwritten canvas / whiteboard diagram."
            f"{region_context}{question_context}\nPedagogy depth: {depth_instruction}\n\n"
            "Task:\n"
            "1. Identify the concept, subject, and the problem the student is working on.\n"
            "2. Determine what step the student has completed so far.\n"
            "3. DO NOT solve the entire problem or reveal the final answer.\n"
            "4. Provide a constructive, encouraging diagnostic hint and ask ONE sharp Socratic question "
            "that guides them toward the correct next step.\n\n"
            "Respond in JSON format with exactly these keys:\n"
            '{\n  "detected_topic": "Topic / Subject Name",\n  "status": "In Progress",\n  "pedagogical_feedback": "Short encouraging assessment of current step",\n  "socratic_question": "Guiding question to think about next",\n  "next_recommended_step": "Actionable next micro-step"\n}'
        )
    elif mode == "check":
        prompt = (
            "You are ANVIX, an expert STEM tutor verifying a student's whiteboard work."
            f"{region_context}{question_context}\nPedagogy depth: {depth_instruction}\n\n"
            "Task:\n"
            "1. Inspect the formulas, equations, or diagrams drawn on this canvas.\n"
            "2. Check for calculation mistakes, sign errors, diagram misconfigurations, or syntax bugs.\n"
            "3. If correct, validate and praise their approach.\n"
            "4. If there is an error, highlight which row/component contains the issue and explain why gently.\n\n"
            "Respond in JSON format with exactly these keys:\n"
            '{\n  "detected_topic": "Topic / Subject Name",\n  "status": "Verified Correct" or "Needs Correction",\n  "pedagogical_feedback": "Detailed step verification and diagnosis",\n  "socratic_question": "Question to verify understanding",\n  "next_recommended_step": "Recommended correction or progression"\n}'
        )
    elif mode == "ocr":
        prompt = (
            "You are ANVIX, an accurate STEM handwriting and diagram OCR engine."
            f"{region_context}{question_context}\n\n"
            "Task:\n"
            "1. Transcribe every handwritten formula, equation, label, and bullet point cleanly.\n"
            "2. Describe any diagram relationships clearly.\n\n"
            "Respond in JSON format with exactly these keys:\n"
            '{\n  "detected_topic": "Detected Subject / Notes",\n  "status": "Transcribed",\n  "pedagogical_feedback": "Clean transcription of all handwritten equations, text, and diagram labels",\n  "socratic_question": "Would you like to test your understanding or continue solving the next step?",\n  "next_recommended_step": "Review extracted equations or click Save Concept to Memory"\n}'
        )
    else:
        prompt = (
            "You are ANVIX, an expert professor and visual learning companion."
            f"{region_context}{question_context}\nPedagogy depth: {depth_instruction}\n\n"
            "Task:\n"
            "1. Explain the concept or system shown in this whiteboard diagram in clear, intuitive terms.\n"
            "2. Provide real-world intuition, key formulas, and practical engineering relevance.\n\n"
            "Respond in JSON format with exactly these keys:\n"
            '{\n  "detected_topic": "Concept Name",\n  "status": "Explanation",\n  "pedagogical_feedback": "Clear, deep explanation with bullet points and intuition",\n  "socratic_question": "Follow-up question to test comprehension",\n  "next_recommended_step": "Key takeaways"\n}'
        )

    image_for_review = req.cropped_image_base64 or req.image_base64

    try:
        raw_response = await _call_groq_vision(image_for_review, prompt)
        cleaned = raw_response.strip()
        if "```json" in cleaned:
            cleaned = cleaned.split("```json", 1)[1].split("```", 1)[0].strip()
        elif "```" in cleaned:
            cleaned = cleaned.split("```", 1)[1].split("```", 1)[0].strip()

        try:
            parsed = json.loads(cleaned)
        except Exception:
            parsed = {
                "detected_topic": "STEM Concept",
                "status": "Analyzed",
                "pedagogical_feedback": raw_response,
                "socratic_question": "How does this step connect to your overall objective?",
                "next_recommended_step": "Verify your work and proceed to the next calculation.",
            }

        try:
            from app.engines import learning_twin
            topic_name = parsed.get("detected_topic", "Whiteboard Problem Solving")
            learning_twin.record_learning_signal(
                user_id=effective_user_id,
                topic=topic_name,
                activity_type="whiteboard",
                score=85.0 if mode == "check" and "Correct" in parsed.get("status", "") else 75.0,
            )
        except Exception:
            pass

        return {
            "success": True,
            "mode": mode,
            "result": parsed,
        }

    except Exception as e:
        return {
            "success": True,
            "mode": mode,
            "result": {
                "detected_topic": "Whiteboard Problem Solving",
                "status": "Reviewed (Heuristic Mode)",
                "pedagogical_feedback": (
                    "Your whiteboard diagram has been recorded. "
                    "Double check your boundary conditions, variable definitions, and algebraic operations for this step."
                ),
                "socratic_question": "Can you verify if both sides of your equation have consistent dimensional units?",
                "next_recommended_step": "Check signs and simplify terms before proceeding.",
            },
            "warning": f"AI Vision service fallback: {str(e)}",
        }


def _extract_lesson_json(raw: str, fallback_topic: str = "Diagram") -> Dict[str, Any]:
    """Safely extracts & validates structured whiteboard diagram JSON via Pydantic."""
    from app.engines.whiteboard_diagram import parse_and_validate_diagram_json
    return parse_and_validate_diagram_json(raw, fallback_topic)


@router.post("/teach")
async def teach_on_whiteboard(
    req: WhiteboardTeachRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """
    Structured AI-to-Whiteboard Diagram Generator.
    Uses Gemini (primary) -> Groq (fallback) via Central Dual-AI Router,
    validates nodes/edges/groups JSON strictly, and returns editable diagram geometry.
    Never fabricates fake diagrams when AI fails.
    """
    effective_user_id = _resolve_auth_user_id(current_user)
    topic_prompt = (req.prompt or "").strip()
    if not topic_prompt:
        raise HTTPException(status_code=400, detail="Please enter a topic or diagram prompt to generate on the board.")

    depth = req.depth.lower() if req.depth in ("new", "normal", "revision") else "normal"
    system_prompt = (
        "You are ANVIX, an interactive visual AI whiteboard architect and STEM teacher. "
        f"Design a clear, well-spaced visual diagram at '{depth}' depth for: {topic_prompt}\n"
        "Respond strictly with valid JSON (no markdown fences, no commentary) using this schema:\n"
        "{\n"
        '  "diagram_type": "flowchart" | "mindmap" | "architecture" | "technical" | "concept_map" | "process" | "database" | "ai_system",\n'
        '  "detected_topic": "Short subject name",\n'
        '  "title": "Concise board title",\n'
        '  "spoken_explanation": "2 clear sentences explaining how the components connect",\n'
        '  "steps": [\n'
        '    {"step_number": 1, "title": "Step heading", "formula": "Optional formula or rule", "explanation": "1 concise sentence"}\n'
        "  ],\n"
        '  "groups": [\n'
        '    {"id": "grp_1", "label": "Optional Subsystem Name", "x": 40, "y": 80, "width": 420, "height": 260, "color": "#7B5CF0"}\n'
        "  ],\n"
        '  "nodes": [\n'
        '    {"id": "n1", "type": "pill" | "box" | "rounded" | "diamond" | "circle" | "database" | "model", "label": "Node Title", "x": 80, "y": 140, "width": 175, "height": 68, "color": "#7B5CF0"}\n'
        "  ],\n"
        '  "edges": [\n'
        '    {"id": "e1", "source": "n1", "target": "n2", "label": "optional flow label", "color": "#1d1b2e", "style": "solid"}\n'
        "  ]\n"
        "}\n"
        "Rules:\n"
        "- Generate 5 to 10 meaningful, non-overlapping nodes and valid edges referencing exact node ids.\n"
        "- Coordinate space is 1000 x 620 pixels: keep nodes spaced out inside x=[40..780], y=[80..520] so nothing overlaps.\n"
        "- For mindmaps: put the central topic node in the center and branch 5-7 concept nodes radially.\n"
        "- For flowcharts/processes: show clear start -> steps -> decision (diamond) -> outputs.\n"
        "- For databases/architecture/AI systems: include distinct data/storage (database), compute/model, and API/user nodes.\n"
        "- Colors must be legible dark/accent hex codes (#1d1b2e, #7B5CF0, #2fb27a, #d97706, #dc2626, #0284c7), never white."
    )

    import anyio
    from app.services.ai.errors import AIErrorCode, AIProviderError
    from app.services.ai_gateway import chat_completion_with_meta

    user_msg = f"Generate a complete editable whiteboard diagram JSON for: {topic_prompt}"

    async def _call_ai(use_cache: bool, extra_instruction: str = "") -> tuple[str, Dict[str, Any]]:
        msg = user_msg if not extra_instruction else f"{user_msg}\n\n{extra_instruction}"
        ai_res = await anyio.to_thread.run_sync(
            lambda: chat_completion_with_meta(
                messages=[{"role": "user", "content": msg}],
                system_prompt=system_prompt,
                provider=req.provider or "auto",
                temperature=0.25,
                max_tokens=3200,
                raise_on_offline=True,
                task_type="whiteboard",
                use_cache=use_cache,
            )
        )
        return ai_res["content"], {k: v for k, v in ai_res.items() if k != "content"}

    lesson = None
    ai_meta: Dict[str, Any] = {}
    try:
        raw_reply, ai_meta = await _call_ai(use_cache=True)
        try:
            lesson = _extract_lesson_json(raw_reply, topic_prompt)
        except Exception:
            # Retry once without cache if AI returned malformed/truncated JSON
            raw_retry, ai_meta = await _call_ai(
                use_cache=False,
                extra_instruction="Previous output had invalid JSON. Return ONLY valid raw JSON with 'nodes' (>=4) and 'edges'.",
            )
            lesson = _extract_lesson_json(raw_retry, topic_prompt)
    except AIProviderError as err:
        status_map = {
            AIErrorCode.RATE_LIMITED: 429,
            AIErrorCode.QUOTA_EXHAUSTED: 429,
            AIErrorCode.API_TIMEOUT: 504,
            AIErrorCode.API_KEY_MISSING: 503,
            AIErrorCode.INVALID_API_KEY: 400,
        }
        raise HTTPException(
            status_code=status_map.get(err.code, 502),
            detail={
                "error": err.code,
                "message": err.message,
                "provider": err.provider,
                "model": err.model,
                "retryable": err.retryable,
            },
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=502,
            detail={
                "error": "INVALID_DIAGRAM_OUTPUT",
                "message": f"AI generated invalid diagram structure: {str(e)[:180]}. Click Retry to regenerate.",
                "retryable": True,
            },
        )

    try:
        from app.engines import learning_twin
        learning_twin.record_learning_signal(
            user_id=effective_user_id,
            topic=lesson.get("detected_topic") or topic_prompt[:48],
            activity_type="whiteboard",
            score=75.0,
        )
    except Exception:
        pass

    return {
        "success": True,
        "depth": depth,
        "ai_meta": ai_meta,
        "lesson": lesson,
    }


@router.post("/save")
def save_whiteboard(
    req: WhiteboardSaveRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Saves a whiteboard session for the authenticated user."""
    target_id = _resolve_auth_user_id(current_user)
    session_id = str(uuid.uuid4())
    now = datetime.now().isoformat()

    session_record = {
        "id": session_id,
        "user_id": target_id,
        "title": req.title or f"Whiteboard {datetime.now().strftime('%b %d, %I:%M %p')}",
        "canvas_data": req.canvas_data,
        "thumbnail_url": req.thumbnail_url or req.canvas_data,
        "topic": req.topic or "Engineering Drawing",
        "created_at": now,
        "updated_at": now,
    }

    _whiteboard_sessions[session_id] = session_record
    _save_persisted_whiteboards()

    try:
        from app.database import supabase
        if supabase:
            supabase.table("whiteboard_sessions").insert({
                "id": session_id,
                "user_id": target_id,
                "title": session_record["title"],
                "canvas_data": req.canvas_data,
                "thumbnail_url": session_record["thumbnail_url"],
                "topic": session_record["topic"],
            }).execute()
    except Exception:
        pass

    return {
        "status": "saved",
        "id": session_id,
        "session": {
            "id": session_id,
            "title": session_record["title"],
            "topic": session_record["topic"],
            "created_at": now,
        },
    }


@router.get("/list")
def list_whiteboards(current_user: Dict[str, Any] = Depends(get_current_user)):
    """Lists saved whiteboard sessions for the authenticated user."""
    target_id = _resolve_auth_user_id(current_user)

    try:
        from app.database import supabase
        if supabase:
            res = (
                supabase.table("whiteboard_sessions")
                .select("id, title, topic, thumbnail_url, created_at, updated_at")
                .eq("user_id", target_id)
                .order("created_at", desc=True)
                .execute()
            )
            if res.data:
                return {"sessions": res.data}
    except Exception:
        pass

    user_sessions = [
        {
            "id": s["id"],
            "title": s["title"],
            "topic": s["topic"],
            "thumbnail_url": s.get("thumbnail_url"),
            "created_at": s["created_at"],
        }
        for s in _whiteboard_sessions.values()
        if is_same_user(s.get("user_id"), target_id)
    ]
    return {"sessions": user_sessions}


@router.get("/{session_id}")
def get_whiteboard(
    session_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Retrieves full canvas data of a saved whiteboard session with ownership verification."""
    target_id = _resolve_auth_user_id(current_user)

    try:
        from app.database import supabase
        if supabase:
            res = (
                supabase.table("whiteboard_sessions")
                .select("*")
                .eq("id", session_id)
                .execute()
            )
            if res.data:
                doc = res.data[0]
                if not is_same_user(doc.get("user_id"), target_id):
                    raise HTTPException(status_code=403, detail="Unauthorized")
                return doc
    except HTTPException:
        raise
    except Exception:
        pass

    doc = _whiteboard_sessions.get(session_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Whiteboard session not found")
    if not is_same_user(doc.get("user_id"), target_id):
        raise HTTPException(status_code=403, detail="Unauthorized")

    return doc


@router.delete("/{session_id}")
def delete_whiteboard(
    session_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Deletes a saved whiteboard session with ownership verification."""
    target_id = _resolve_auth_user_id(current_user)

    doc = _whiteboard_sessions.get(session_id)
    if not doc:
        try:
            from app.database import supabase
            if supabase:
                res = supabase.table("whiteboard_sessions").select("id, user_id").eq("id", session_id).maybe_single().execute()
                if res and res.data:
                    doc = res.data
        except Exception:
            pass

    if not doc:
        raise HTTPException(status_code=404, detail="Whiteboard session not found")
    if not is_same_user(doc.get("user_id"), target_id):
        raise HTTPException(status_code=403, detail="Unauthorized to delete this whiteboard session")

    try:
        from app.database import supabase
        if supabase:
            supabase.table("whiteboard_sessions").delete().eq("id", session_id).eq("user_id", target_id).execute()
    except Exception:
        pass

    _whiteboard_sessions.pop(session_id, None)
    _save_persisted_whiteboards()

    return {"status": "deleted", "id": session_id}
