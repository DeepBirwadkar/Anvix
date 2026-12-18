import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any

from app.engines import learning_twin
from app.services import revision_scheduler
from app.services.json_store import get_cache_path, load_json, save_json_atomic
from app.middleware.auth import get_current_user, normalize_user_id, is_same_user

router = APIRouter(prefix="/memory")


def _memories_file() -> str:
    return get_cache_path("memories.json")


def _load_persisted_memories() -> Dict[str, Dict[str, Any]]:
    data = load_json(_memories_file(), dict)
    return data if isinstance(data, dict) else {}


def _save_persisted_memories(memories: Dict[str, Dict[str, Any]]) -> None:
    save_json_atomic(_memories_file(), memories)


_memories: Dict[str, Dict[str, Any]] = _load_persisted_memories()


def _resolve_auth_user_id(current_user: Dict[str, Any]) -> str:
    return normalize_user_id(current_user.get("id")) or current_user["id"]


class LearningSignalRequest(BaseModel):
    user_id: Optional[str] = None
    topic: str
    activity_type: str = "study"
    score: Optional[float] = Field(default=85.0, ge=0.0, le=100.0)


@router.get("/")
def memory_root():
    return {"message": "Memory route working!"}


@router.get("/overview")
def get_learner_overview(current_user: Dict[str, Any] = Depends(get_current_user)):
    """
    Returns unified cognitive twin overview for Dashboard:
    progress, exam readiness (with disclaimer), today's revision, and recent study.
    """
    target_id = _resolve_auth_user_id(current_user)
    return learning_twin.get_learner_overview(target_id)


@router.get("/revision-schedule")
def get_revision_schedule(current_user: Dict[str, Any] = Depends(get_current_user)):
    """
    Returns structured SuperMemo SM-2 and Ebbinghaus revision schedule.
    Categorizes topics into overdue, due today, due this week, and mastered.
    """
    target_id = _resolve_auth_user_id(current_user)
    return revision_scheduler.generate_revision_schedule(target_id)


@router.post("/signal")
def record_learning_signal(
    req: LearningSignalRequest,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """Records student activity signal into Learning Twin."""
    target_id = _resolve_auth_user_id(current_user)
    effective_score = 80.0 if req.score is None else float(req.score)
    return learning_twin.record_learning_signal(
        user_id=target_id,
        topic=req.topic,
        activity_type=req.activity_type,
        score=effective_score
    )


class MemoryCreateRequest(BaseModel):
    user_id: Optional[str] = None
    topic: str
    content: str
    tags: Optional[List[str]] = []


@router.post("/add")
def add_memory(
    req: MemoryCreateRequest,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    target_id = _resolve_auth_user_id(current_user)
    memory_id = str(uuid.uuid4())
    now_iso = datetime.now(timezone.utc).isoformat()
    item = {
        "id": memory_id,
        "user_id": target_id,
        "topic": req.topic,
        "content": req.content,
        "tags": req.tags or [],
        "created_at": now_iso,
        "createdAt": now_iso,
    }
    _memories[memory_id] = item
    _save_persisted_memories(_memories)
    return item


@router.get("/list")
def list_memories(
    search: Optional[str] = None,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    target_id = _resolve_auth_user_id(current_user)
    items = []
    for i in _memories.values():
        if is_same_user(i.get("user_id"), target_id):
            # Backfill createdAt for older cached entries so frontend never renders Invalid Date
            if "createdAt" not in i:
                i["createdAt"] = i.get("created_at") or datetime.now(timezone.utc).isoformat()
            items.append(i)
    if search:
        s = search.lower()
        items = [
            i for i in items
            if s in i["topic"].lower()
            or s in i["content"].lower()
            or any(s in t.lower() for t in i.get("tags", []))
        ]
    return {"memories": items, "count": len(items)}


@router.get("/{memory_id}")
def get_memory(
    memory_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    target_id = _resolve_auth_user_id(current_user)
    item = _memories.get(memory_id)
    if not item or not is_same_user(item.get("user_id"), target_id):
        raise HTTPException(status_code=404, detail="Memory not found")
    return item


@router.delete("/{memory_id}")
def delete_memory(
    memory_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    target_id = _resolve_auth_user_id(current_user)
    item = _memories.get(memory_id)
    if not item or not is_same_user(item.get("user_id"), target_id):
        raise HTTPException(status_code=404, detail="Memory not found")
    _memories.pop(memory_id, None)
    _save_persisted_memories(_memories)
    return {"status": "deleted", "id": memory_id}


@router.delete("/")
def clear_user_memories(current_user: Dict[str, Any] = Depends(get_current_user)):
    target_id = _resolve_auth_user_id(current_user)
    keys_to_delete = [k for k, v in _memories.items() if is_same_user(v.get("user_id"), target_id)]
    for k in keys_to_delete:
        _memories.pop(k, None)
    _save_persisted_memories(_memories)
    return {"status": "cleared", "deleted_count": len(keys_to_delete)}
