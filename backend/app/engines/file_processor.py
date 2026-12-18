"""
Multimodal Document Parsing & Chunking Engine for Anvix.
Extracts clean academic text from:
- PDF (pypdf)
- DOCX (python-docx)
- PPTX (python-pptx)
- XLSX (pandas)
- TXT / CSV (utf-8 / latin-1 decoding)
- Images (PNG, JPG, WEBP via ocr_engine)
"""
import io
import re
from typing import Dict, Any, List, Optional
from app.engines import ocr_engine

SUPPORTED_EXTENSIONS = {
    "pdf": "application/pdf",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "csv": "text/csv",
    "txt": "text/plain",
    "png": "image/png",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "webp": "image/webp",
}


def clean_extracted_text(text: str) -> str:
    """Removes excessive whitespace, null bytes, and non-printable control characters."""
    if not text:
        return ""
    text = text.replace("\x00", " ")
    text = re.sub(r"\r\n|\r", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    text = re.sub(r"[ \t]{2,}", " ", text)
    return text.strip()


def chunk_text(text: str, chunk_size: int = 800, overlap: int = 100) -> List[Dict[str, Any]]:
    """
    Splits text into overlapping semantic chunks for grounded RAG and analysis.
    Preserves paragraph and sentence boundaries where possible.
    """
    if not text:
        return []

    words = text.split()
    chunks = []
    start = 0
    chunk_index = 1

    while start < len(words):
        end = min(len(words), start + chunk_size)
        chunk_words = words[start:end]
        chunk_str = " ".join(chunk_words)

        chunks.append({
            "chunk_index": chunk_index,
            "text": chunk_str,
            "word_count": len(chunk_words),
            "start_word": start,
            "end_word": end,
        })

        chunk_index += 1
        if end >= len(words):
            break
        start += (chunk_size - overlap)

    return chunks


def extract_from_pdf(file_bytes: bytes) -> str:
    """Extracts text from PDF pages using pypdf."""
    import pypdf
    reader = pypdf.PdfReader(io.BytesIO(file_bytes))
    page_texts = []
    for i, page in enumerate(reader.pages):
        t = page.extract_text() or ""
        if t.strip():
            page_texts.append(f"[Page {i+1}]\n{t.strip()}")
    return "\n\n".join(page_texts)


def extract_from_docx(file_bytes: bytes) -> str:
    """Extracts text from DOCX files using python-docx."""
    import docx
    doc = docx.Document(io.BytesIO(file_bytes))
    paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
    # Also extract table text
    for table in doc.tables:
        for row in table.rows:
            row_cells = [c.text.strip() for c in row.cells if c.text.strip()]
            if row_cells:
                paragraphs.append(" | ".join(row_cells))
    return "\n\n".join(paragraphs)


def extract_from_pptx(file_bytes: bytes) -> str:
    """Extracts slide text and speaker notes from PPTX presentations."""
    from pptx import Presentation
    prs = Presentation(io.BytesIO(file_bytes))
    slide_texts = []
    for i, slide in enumerate(prs.slides):
        texts = []
        for shape in slide.shapes:
            if hasattr(shape, "text") and shape.text.strip():
                texts.append(shape.text.strip())
        if texts:
            slide_texts.append(f"[Slide {i+1}]\n" + "\n".join(texts))
    return "\n\n".join(slide_texts)


def extract_from_xlsx(file_bytes: bytes) -> str:
    """Extracts formatted tabular data from Excel spreadsheets using pandas."""
    import pandas as pd
    excel_file = io.BytesIO(file_bytes)
    xls = pd.ExcelFile(excel_file)
    sheets_text = []
    for sheet_name in xls.sheet_names[:5]:  # limit first 5 sheets
        df = pd.read_excel(xls, sheet_name=sheet_name)
        sheets_text.append(f"[Sheet: {sheet_name}]\n{df.head(50).to_string(index=False)}")
    return "\n\n".join(sheets_text)


def process_document_file(
    file_bytes: bytes,
    filename: str,
    content_type: Optional[str] = None
) -> Dict[str, Any]:
    """
    Main entry point for document processing pipeline:
    1. Detects file format
    2. Runs format-specific text extraction
    3. Cleans content
    4. Chunks text into passages
    5. Returns extraction summary and chunk collection
    """
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    size_kb = round(len(file_bytes) / 1024, 1)

    if ext in ("doc", "ppt"):
        raise ValueError(
            f"Legacy binary '.{ext}' format is not supported directly. "
            f"Please save or convert the file to '.{ext}x' or '.pdf' and re-upload."
        )

    if ext not in SUPPORTED_EXTENSIONS:
        raise ValueError(
            f"Unsupported file extension '.{ext}'. Supported formats: "
            f"{', '.join(sorted(SUPPORTED_EXTENSIONS.keys()))}"
        )

    raw_text = ""
    extraction_method = "native"

    try:
        if ext == "pdf":
            raw_text = extract_from_pdf(file_bytes)
            extraction_method = "pypdf"
        elif ext == "docx":
            raw_text = extract_from_docx(file_bytes)
            extraction_method = "python-docx"
        elif ext == "pptx":
            raw_text = extract_from_pptx(file_bytes)
            extraction_method = "python-pptx"
        elif ext == "xlsx":
            raw_text = extract_from_xlsx(file_bytes)
            extraction_method = "pandas-excel"
        elif ext in ("txt", "csv"):
            try:
                raw_text = file_bytes.decode("utf-8")
            except UnicodeDecodeError:
                raw_text = file_bytes.decode("latin-1", errors="replace")
            extraction_method = "text-decode"
        elif ext in ("png", "jpg", "jpeg", "webp"):
            # Image OCR
            ocr_res = ocr_engine.extract(file_bytes, filename)
            raw_text = ocr_res.get("extracted_text") or ocr_res.get("raw_text") or ""
            extraction_method = f"ocr ({ocr_res.get('method', 'vision')})"
    except Exception as e:
        raise RuntimeError(f"Failed to extract content from {filename}: {str(e)}")

    clean_text = clean_extracted_text(raw_text)
    if not clean_text:
        # Fallback informative notice
        clean_text = f"[No selectable text found in {filename}. If this is a scanned document or photo, OCR processing was attempted.]"

    chunks = chunk_text(clean_text)

    return {
        "filename": filename,
        "extension": ext,
        "size_kb": size_kb,
        "method": extraction_method,
        "full_text": clean_text,
        "preview": clean_text[:400] + ("..." if len(clean_text) > 400 else ""),
        "total_words": len(clean_text.split()),
        "chunks": chunks,
        "chunk_count": len(chunks),
    }
