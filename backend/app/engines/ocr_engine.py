"""
OCR & Document Text Extractor Engine.
Primary: pytesseract + Pillow (local, free, no API needed).
Fallback: Groq Vision API for handwritten/complex images.
Post-processing: Groq LLM structures extracted text into a clean study guide.
"""
import io
import os
import re
import base64
from typing import Dict, Any

# ── Soft imports (graceful if not installed) ──────────────────────────────────
try:
    from PIL import Image
    import pytesseract
    TESSERACT_AVAILABLE = True
except ImportError:
    TESSERACT_AVAILABLE = False

# ── Groq Vision (for handwritten notes) ──────────────────────────────────────
try:
    import httpx
    HTTPX_AVAILABLE = True
except ImportError:
    HTTPX_AVAILABLE = False

def _get_groq_key() -> str:
    """Dynamically resolve Groq key from ai_gateway, settings, or environment."""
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

STUDY_GUIDE_SYSTEM = """You are an expert academic study guide creator.
Given raw extracted text from a student's document or notes, structure it into a clear study guide in Markdown.
Format:
# [Document Title] — Study Guide

## Key Concepts
- Bullet point each major concept

## Definitions
- **Term**: Definition

## Important Points
- Numbered important takeaways

## Practice Questions
1. Question based on the content

Keep it concise and educational. Use only information from the provided text — do not invent content."""


def _extract_with_tesseract(file_bytes: bytes) -> str:
    """Extract text using local Tesseract OCR."""
    try:
        image = Image.open(io.BytesIO(file_bytes)).convert("RGB")
        text = pytesseract.image_to_string(image, lang="eng", config="--psm 6")
        return text.strip()
    except Exception as e:
        raise RuntimeError(f"Tesseract error: {e}")


def _extract_with_groq_vision(file_bytes: bytes, filename: str) -> str:
    """Extract text using Groq Vision API (good for handwritten notes)."""
    api_key = _get_groq_key()
    if not api_key or not HTTPX_AVAILABLE:
        raise RuntimeError("Groq Vision not available")

    b64 = base64.b64encode(file_bytes).decode("utf-8")
    # Detect MIME type
    ext = filename.rsplit(".", 1)[-1].lower()
    mime = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp"}.get(ext, "image/jpeg")

    last_err = None
    with httpx.Client(timeout=30) as client:
        for model in GROQ_VISION_MODELS:
            payload = {
                "model": model,
                "messages": [
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": "Extract all text from this image exactly as written. Include all handwriting, formulas, and diagrams described in text. Return only the extracted text."},
                            {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{b64}"}}
                        ]
                    }
                ],
                "max_tokens": 2000,
            }
            try:
                r = client.post(
                    f"{GROQ_BASE}/chat/completions",
                    headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                    json=payload,
                )
                if r.status_code == 200:
                    return r.json()["choices"][0]["message"]["content"].strip()
                last_err = f"{r.status_code}: {r.text}"
            except Exception as exc:
                last_err = str(exc)

    raise RuntimeError(f"Groq Vision failed: {last_err}")


def _structure_with_llm(raw_text: str, doc_title: str) -> str:
    """Use Groq LLM to structure raw OCR text into a study guide."""
    api_key = _get_groq_key()
    if not api_key or not HTTPX_AVAILABLE:
        # Simple fallback formatting
        return f"# {doc_title} — Extracted Text\n\n{raw_text}"

    try:
        payload = {
            "model": "llama-3.1-8b-instant",
            "messages": [
                {"role": "system", "content": STUDY_GUIDE_SYSTEM},
                {"role": "user", "content": f"Document: {doc_title}\n\nExtracted text:\n{raw_text[:3000]}"}
            ],
            "temperature": 0.4,
            "max_tokens": 1200,
        }
        with httpx.Client(timeout=25) as client:
            r = client.post(
                f"{GROQ_BASE}/chat/completions",
                headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                json=payload,
            )
        r.raise_for_status()
        return r.json()["choices"][0]["message"]["content"].strip()
    except Exception as e:
        print(f"[ocr_engine] LLM structuring failed: {e}")
        return f"# {doc_title}\n\n{raw_text}"


def extract(file_bytes: bytes, filename: str = "document", lang: str = "eng") -> Dict[str, Any]:
    """
    Full OCR pipeline:
    1. Try pytesseract (local, fast)
    2. If that fails or image looks complex → try Groq Vision
    3. Structure result with Groq LLM into study guide Markdown
    """
    size_kb = round(len(file_bytes) / 1024, 1)
    doc_title = re.sub(r"[_\-]", " ", filename.rsplit(".", 1)[0]).title()
    method_used = "unknown"
    raw_text = ""
    error_detail = ""

    # ── Step 1: Handle PDFs — convert first page to image ──────────────────
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext == "pdf":
        try:
            import pypdf
            reader = pypdf.PdfReader(io.BytesIO(file_bytes))
            pages_text = []
            for page in reader.pages[:5]:  # limit to 5 pages
                pages_text.append(page.extract_text() or "")
            raw_text = "\n\n---\n\n".join(t for t in pages_text if t.strip())
            method_used = "pypdf-text"
        except Exception as e:
            error_detail = f"PDF extraction: {e}"

    # ── Step 2: Image — try Tesseract ──────────────────────────────────────
    if not raw_text and TESSERACT_AVAILABLE and ext != "pdf":
        try:
            raw_text = _extract_with_tesseract(file_bytes)
            method_used = "tesseract"
        except Exception as e:
            error_detail = f"Tesseract: {e}"

    # ── Step 3: Fallback — Groq Vision ────────────────────────────────────
    groq_key = _get_groq_key()
    if not raw_text and groq_key and ext != "pdf":
        try:
            raw_text = _extract_with_groq_vision(file_bytes, filename)
            method_used = "groq-vision"
        except Exception as e:
            error_detail += f" | Groq Vision: {e}"

    # ── Step 4: If we have text, structure it with LLM ────────────────────
    if raw_text:
        structured = _structure_with_llm(raw_text, doc_title)
    else:
        structured = (
            f"# {doc_title}\n\n"
            f"Could not extract text from this document.\n\n"
            f"**Error:** {error_detail or 'Unknown error'}\n\n"
            f"**Tips:**\n"
            f"- For PDFs: ensure the PDF contains selectable text (not a scanned image)\n"
            f"- For images: ensure good lighting and clear handwriting\n"
            f"- Supported formats: PNG, JPG, JPEG, WEBP, PDF"
        )
        method_used = "failed"

    return {
        "filename": filename,
        "size_kb": size_kb,
        "extracted_text": structured,
        "raw_text": raw_text,
        "word_count": len(structured.split()),
        "language": lang,
        "method": method_used,
        "ai_enhanced": bool(groq_key and raw_text),
    }
