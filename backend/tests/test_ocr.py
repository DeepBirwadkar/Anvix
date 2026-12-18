"""Real unit tests for OCR and Document Text Extraction."""
import pytest
from app.engines import ocr_engine

def test_ocr_extract_handling():
    sample_text_bytes = b"Sample notes for testing OCR pipeline"
    res = ocr_engine.extract(sample_text_bytes, filename="notes.txt")
    assert isinstance(res, dict)
    assert "extracted_text" in res
    assert "method" in res
    assert "size_kb" in res
