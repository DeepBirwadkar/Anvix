import re
import uuid
import logging
from datetime import datetime, timezone
from typing import Optional, Dict, Any
from fastapi import APIRouter, UploadFile, File, HTTPException, Depends

from app.engines import ocr_engine
from app.services import usage_service
from app.services.json_store import get_cache_path, load_json, save_json_atomic
from app.database import supabase
from app.middleware.auth import get_current_user, normalize_user_id, is_same_user

logger = logging.getLogger("anvix.ocr")

router = APIRouter(prefix="/ocr", tags=["OCR & Handwritten Notes"])


def _ocr_store_file() -> str:
    return get_cache_path("ocr_scans.json")


def _load_persisted_scans() -> Dict[str, Dict[str, Any]]:
    data = load_json(_ocr_store_file(), dict)
    return data if isinstance(data, dict) else {}


def _save_persisted_scans():
    save_json_atomic(_ocr_store_file(), _scans)


_scans: Dict[str, Dict[str, Any]] = _load_persisted_scans()


def _resolve_auth_user_id(current_user: Dict[str, Any]) -> str:
    return normalize_user_id(current_user.get("id")) or current_user["id"]


@router.get("/")
def ocr_root():
    return {"message": "OCR & Notes API online and persistent."}


@router.post("/scan")
async def scan_document(
    file: UploadFile = File(...),
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Accept an uploaded document or handwritten note image and extract structured text.
    Persists scan in Supabase Storage and database table 'ocr_notes'.
    """
    effective_user_id = _resolve_auth_user_id(current_user)
    ext = file.filename.rsplit(".", 1)[-1].lower() if file.filename and "." in file.filename else ""
    if ext not in ("png", "jpg", "jpeg", "webp", "pdf"):
        raise HTTPException(
            status_code=415,
            detail=f"Unsupported file type '{ext}'. Upload PNG, JPG, JPEG, WEBP or PDF."
        )

    contents = await file.read()
    if len(contents) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    usage_service.check_and_deduct(
        user_id=effective_user_id,
        feature="ocr"
    )

    size_kb = round(len(contents) / 1024, 1)

    try:
        res = ocr_engine.extract(contents, filename=file.filename or "scan.png")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"OCR Processing failed: {str(e)}")

    scan_id = str(uuid.uuid4())
    safe_filename = re.sub(r"[^\w\.\-]", "_", file.filename or "scan.png")
    storage_path = f"ocr/{effective_user_id}/{scan_id}/{safe_filename}"
    now_iso = datetime.now(timezone.utc).isoformat()

    if supabase:
        try:
            mime = file.content_type or f"image/{ext}" if ext != "pdf" else "application/pdf"
            supabase.storage.from_("documents").upload(
                path=storage_path,
                file=contents,
                file_options={"content-type": mime, "upsert": "true"}
            )
        except Exception as e:
            logger.warning(f"[ocr] Supabase Storage upload notice: {e}")

        try:
            supabase.table("ocr_notes").insert({
                "id": scan_id,
                "user_id": effective_user_id,
                "raw_ocr": res.get("raw_text", ""),
                "structured_guide": res.get("extracted_text", ""),
                "created_at": now_iso
            }).execute()
        except Exception as e:
            logger.warning(f"[ocr] Supabase ocr_notes insert notice: {e}")

    scan_record = {
        "id": scan_id,
        "user_id": effective_user_id,
        "filename": file.filename,
        "content_type": file.content_type,
        "size_kb": size_kb,
        "text": res.get("extracted_text", ""),
        "raw_text": res.get("raw_text", ""),
        "method": res.get("method", "native"),
        "ai_enhanced": res.get("ai_enhanced", False),
        "storage_path": storage_path,
        "created_at": now_iso,
    }
    _scans[scan_id] = scan_record
    _save_persisted_scans()

    try:
        from app.engines import learning_twin
        clean_name = (file.filename or "Handwritten Notes").rsplit(".", 1)[0].title()
        learning_twin.record_learning_signal(
            user_id=effective_user_id,
            topic=clean_name,
            activity_type="ocr",
            score=80.0
        )
    except Exception:
        pass

    return {
        "id": scan_id,
        "filename": file.filename,
        "extracted_text": res.get("extracted_text", ""),
        "text": res.get("extracted_text", ""),
        "method": res.get("method", "native"),
        "ai_enhanced": res.get("ai_enhanced", False),
        "size_kb": size_kb,
        "created_at": now_iso,
    }


@router.get("/scans")
def list_scans(current_user: Dict[str, Any] = Depends(get_current_user)):
    """Lists saved OCR scans for the authenticated user."""
    target_id = _resolve_auth_user_id(current_user)
    scans_map: Dict[str, Dict[str, Any]] = {}

    if supabase:
        try:
            res = (
                supabase.table("ocr_notes")
                .select("*")
                .eq("user_id", target_id)
                .order("created_at", desc=True)
                .execute()
            )
            if res and res.data:
                for r in res.data:
                    scans_map[r["id"]] = {
                        "id": r["id"],
                        "user_id": r["user_id"],
                        "filename": "Scanned Note",
                        "size_kb": 50,
                        "text": r.get("structured_guide", ""),
                        "raw_text": r.get("raw_ocr", ""),
                        "created_at": r.get("created_at"),
                    }
        except Exception as e:
            logger.warning(f"[ocr] Error querying Supabase scans: {e}")

    for s_id, s in _scans.items():
        if is_same_user(s.get("user_id"), target_id):
            if s_id not in scans_map:
                scans_map[s_id] = s

    scans_list = sorted(scans_map.values(), key=lambda x: x.get("created_at", ""), reverse=True)
    return {"scans": scans_list}


@router.get("/scans/{scan_id}")
def get_scan(
    scan_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    target_id = _resolve_auth_user_id(current_user)
    scan = _scans.get(scan_id)
    if not scan and supabase:
        try:
            res = supabase.table("ocr_notes").select("*").eq("id", scan_id).maybe_single().execute()
            if res and res.data:
                r = res.data
                scan = {
                    "id": r["id"],
                    "user_id": r["user_id"],
                    "filename": "Scanned Note",
                    "text": r.get("structured_guide", ""),
                    "raw_text": r.get("raw_ocr", ""),
                    "created_at": r.get("created_at"),
                }
        except Exception:
            pass

    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")
    if not is_same_user(scan.get("user_id"), target_id):
        raise HTTPException(status_code=403, detail="Unauthorized to view this scan")
    return scan


@router.delete("/scans/{scan_id}")
def delete_scan(
    scan_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    target_id = _resolve_auth_user_id(current_user)
    scan = _scans.get(scan_id)
    if not scan and supabase:
        try:
            res = supabase.table("ocr_notes").select("id, user_id").eq("id", scan_id).maybe_single().execute()
            if res and res.data:
                scan = res.data
        except Exception:
            pass

    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")
    if not is_same_user(scan.get("user_id"), target_id):
        raise HTTPException(status_code=403, detail="Unauthorized to delete this scan")

    _scans.pop(scan_id, None)
    _save_persisted_scans()

    if supabase:
        try:
            supabase.table("ocr_notes").delete().eq("id", scan_id).eq("user_id", target_id).execute()
        except Exception:
            pass
        if scan.get("storage_path"):
            try:
                supabase.storage.from_("documents").remove([scan["storage_path"]])
            except Exception:
                pass

    return {"status": "deleted", "id": scan_id}
