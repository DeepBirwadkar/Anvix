"""
Whisper-Based Voice Transcription and Audio Processing Engine for Anvix.
Supports audio transcription via Groq Whisper API (whisper-large-v3) or OpenAI Whisper API.
Provides clear error feedback when no voice model key is configured.
"""
import os
from typing import Dict, Any, Optional
import httpx
from app.config import settings

_AUDIO_MIME_TYPES = {
    "webm": "audio/webm",
    "wav": "audio/wav",
    "mp3": "audio/mpeg",
    "m4a": "audio/mp4",
    "mp4": "audio/mp4",
    "ogg": "audio/ogg",
    "flac": "audio/flac",
}


def transcribe_audio(
    file_bytes: bytes,
    filename: str = "voice_note.webm",
    language: Optional[str] = None
) -> Dict[str, Any]:
    """
    Transcribes audio bytes using Groq Whisper or OpenAI Whisper API.
    Supports .webm, .wav, .mp3, .m4a, .ogg, .flac audio streams.
    """
    if not file_bytes:
        return {"success": False, "error": "No audio data received."}

    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "webm"
    mime_type = _AUDIO_MIME_TYPES.get(ext, "audio/webm")

    groq_key = (os.getenv("GROQ_API_KEY", "") or os.getenv("VITE_GROQ_API_KEY", "") or getattr(settings, "groq_api_key", "")).strip()
    openai_key = (os.getenv("OPENAI_API_KEY", "") or getattr(settings, "openai_api_key", "")).strip()

    # 1. Try Groq Whisper (ultra-fast, free tier supported)
    if groq_key:
        try:
            files = {"file": (filename, file_bytes, mime_type)}
            data = {"model": "whisper-large-v3"}
            if language:
                data["language"] = language

            with httpx.Client(timeout=30.0) as client:
                res = client.post(
                    "https://api.groq.com/openai/v1/audio/transcriptions",
                    headers={"Authorization": f"Bearer {groq_key}"},
                    files=files,
                    data=data
                )
            if res.status_code == 200:
                transcript = res.json().get("text", "").strip()
                return {
                    "success": True,
                    "text": transcript,
                    "provider": "Groq Whisper (whisper-large-v3)"
                }
        except Exception as e:
            print(f"[voice_engine] Groq Whisper error: {e}")

    # 2. Try OpenAI Whisper
    if openai_key:
        try:
            files = {"file": (filename, file_bytes, mime_type)}
            data = {"model": "whisper-1"}
            if language:
                data["language"] = language

            with httpx.Client(timeout=30.0) as client:
                res = client.post(
                    "https://api.openai.com/v1/audio/transcriptions",
                    headers={"Authorization": f"Bearer {openai_key}"},
                    files=files,
                    data=data
                )
            if res.status_code == 200:
                transcript = res.json().get("text", "").strip()
                return {
                    "success": True,
                    "text": transcript,
                    "provider": "OpenAI Whisper"
                }
        except Exception as e:
            print(f"[voice_engine] OpenAI Whisper error: {e}")

    return {
        "success": False,
        "error": "Voice transcription requires a configured GROQ_API_KEY or OPENAI_API_KEY in the backend .env file.",
        "text": ""
    }
