"""
YouTube Lecture Ingestion & Transcript Extraction Engine for Anvix.
Extracts legally and technically available subtitles/transcripts using youtube-transcript-api.
Provides structured learning synthesis with honest attribution.
"""
import os
import re
from typing import Dict, Any, Optional
import httpx
from requests import Session, Timeout as RequestsTimeout, RequestException
from youtube_transcript_api import (
    YouTubeTranscriptApi,
    TranscriptsDisabled,
    NoTranscriptFound,
    VideoUnavailable,
    IpBlocked,
    RequestBlocked,
)

from app.services import ai_gateway


class _BoundedTimeoutSession(Session):
    """requests.Session enforcing a bounded timeout so cloud IP hangs cannot trigger 504s."""

    def request(self, method, url, **kwargs):
        kwargs.setdefault("timeout", 4.5)
        return super().request(method, url, **kwargs)

YOUTUBE_URL_REGEX = re.compile(
    r"(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})"
)


def extract_video_id(url_or_id: str) -> Optional[str]:
    """Extracts the 11-character YouTube video ID from various URL patterns."""
    text = url_or_id.strip()
    if len(text) == 11 and re.match(r"^[a-zA-Z0-9_-]{11}$", text):
        return text
    match = YOUTUBE_URL_REGEX.search(text)
    if match:
        return match.group(1)
    return None


def _build_transcript_api() -> YouTubeTranscriptApi:
    http_client = _BoundedTimeoutSession()
    proxy_url = (os.getenv("YOUTUBE_PROXY_URL") or "").strip()
    if proxy_url:
        try:
            from youtube_transcript_api.proxies import GenericProxyConfig
            return YouTubeTranscriptApi(
                proxy_config=GenericProxyConfig(http_url=proxy_url, https_url=proxy_url),
                http_client=http_client,
            )
        except Exception:
            pass
    return YouTubeTranscriptApi(http_client=http_client)


def _fetch_oembed_title(video_id: str) -> str:
    try:
        resp = httpx.get(
            "https://www.youtube.com/oembed",
            params={"url": f"https://www.youtube.com/watch?v={video_id}", "format": "json"},
            timeout=3.0,
        )
        if resp.status_code == 200:
            title = (resp.json().get("title") or "").strip()
            if title:
                return title
    except Exception:
        pass
    return f"YouTube Lecture ({video_id})"


def fetch_transcript_text(video_id: str) -> Dict[str, Any]:
    """
    Fetches available spoken transcript using YouTubeTranscriptApi.
    Supports English, Hindi, and regional transcripts.
    Compatible with youtube-transcript-api >= 0.6.x (instance-based API).
    """
    try:
        ytt_api = _build_transcript_api()
        fetched = ytt_api.fetch(video_id, languages=["en", "en-US", "en-GB", "en-IN", "hi", "mr"])
        # .fetch() returns a FetchedTranscript object; convert to raw list of dicts
        transcript_list = fetched.to_raw_data() if hasattr(fetched, "to_raw_data") else list(fetched)

        full_text_parts = []
        segments = []
        for item in transcript_list:
            text = item.get("text", "").strip()
            start = round(item.get("start", 0), 1)
            if text:
                full_text_parts.append(text)
                segments.append({"start": start, "text": text})

        full_text = " ".join(full_text_parts)
        last = transcript_list[-1] if transcript_list else {}
        duration_estimate = round(last.get("start", 0) + last.get("duration", 0)) if transcript_list else 0

        return {
            "success": True,
            "video_id": video_id,
            "full_text": full_text,
            "segments": segments[:50],  # first 50 snippets for reference
            "duration_estimate_sec": duration_estimate,
            "word_count": len(full_text.split()),
        }
    except TranscriptsDisabled:
        return {
            "success": False,
            "video_id": video_id,
            "error": "Transcripts / closed captions are disabled by the creator for this video. You can paste the transcript manually below to generate notes.",
            "code": "TRANSCRIPTS_DISABLED"
        }
    except NoTranscriptFound:
        return {
            "success": False,
            "video_id": video_id,
            "error": "No English, Hindi, or Marathi transcript found for this video. You can paste the transcript manually below to generate notes.",
            "code": "NO_TRANSCRIPT_FOUND"
        }
    except VideoUnavailable:
        return {
            "success": False,
            "video_id": video_id,
            "error": "This video is unavailable, private, or restricted.",
            "code": "VIDEO_UNAVAILABLE"
        }
    except (IpBlocked, RequestBlocked):
        return {
            "success": False,
            "video_id": video_id,
            "error": "YouTube blocked automatic transcript requests from our cloud server IP. Open the video on YouTube, click '...more -> Show transcript', and paste the text below to analyze it.",
            "code": "YOUTUBE_IP_BLOCKED"
        }
    except (RequestsTimeout, RequestException):
        return {
            "success": False,
            "video_id": video_id,
            "error": "Timed out fetching captions from YouTube on the cloud server. Open the video on YouTube, click '...more -> Show transcript', and paste the text below to analyze it.",
            "code": "YOUTUBE_TIMEOUT"
        }
    except Exception as e:
        raw_err = str(e)
        if any(k in raw_err.lower() for k in ("blocking requests from your ip", "cloud provider", "ipblocked", "requestblocked")):
            return {
                "success": False,
                "video_id": video_id,
                "error": "YouTube blocked automatic transcript requests from our cloud server IP. Open the video on YouTube, click '...more -> Show transcript', and paste the text below to analyze it.",
                "code": "YOUTUBE_IP_BLOCKED"
            }
        return {
            "success": False,
            "video_id": video_id,
            "error": f"Could not retrieve video transcript: {raw_err[:240]}",
            "code": "FETCH_ERROR"
        }


def process_youtube_url(
    url: str,
    provider: str = "auto",
    transcript_text: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Validates URL, extracts available transcript (or uses user-supplied transcript),
    and generates structured study material.
    """
    video_id = extract_video_id(url)
    if not video_id:
        return {
            "success": False,
            "error": "Invalid YouTube URL. Please provide a valid YouTube link (e.g., https://www.youtube.com/watch?v=... or https://youtu.be/...)."
        }

    title = _fetch_oembed_title(video_id)

    def _run_gemini_url_fallback() -> Optional[Dict[str, Any]]:
        if not ai_gateway.get_gemini_key():
            return None
        try:
            analysis = ai_gateway.analyze_youtube_url_via_gemini(
                youtube_url=f"https://www.youtube.com/watch?v={video_id}",
                video_title=title,
                video_id=video_id,
            )
            summary_txt = str(analysis.get("study_summary") or analysis.get("overview") or "")
            return {
                "success": True,
                "video_id": video_id,
                "title": analysis.get("title", title),
                "disclaimer": analysis.get(
                    "disclaimer",
                    "Analysis generated via Google Gemini directly from the public YouTube video URL.",
                ),
                "overview": analysis.get("overview", ""),
                "key_concepts": analysis.get("key_concepts", []),
                "timestamp_notes": analysis.get("timestamp_notes", []),
                "study_summary": summary_txt,
                "important_questions": analysis.get("important_questions", []),
                "revision_anchors": analysis.get("revision_anchors", []),
                "word_count": len(summary_txt.split()),
                "duration_sec": 0,
            }
        except Exception:
            return None

    manual_transcript = (transcript_text or "").strip()
    if manual_transcript:
        if len(manual_transcript) < 30:
            return {
                "success": False,
                "video_id": video_id,
                "error": "Pasted transcript is too short. Please paste the full lecture transcript (at least 30 characters).",
                "code": "TRANSCRIPT_TOO_SHORT",
            }
        raw_transcript = manual_transcript
        word_count = len(raw_transcript.split())
        duration_sec = 0
    else:
        # On Vercel serverless without a proxy, YouTube blocks AWS IPs — use Gemini URL analysis directly if configured
        if os.getenv("VERCEL") and not (os.getenv("YOUTUBE_PROXY_URL") or "").strip() and ai_gateway.get_gemini_key():
            gemini_res = _run_gemini_url_fallback()
            if gemini_res:
                return gemini_res

        transcript_res = fetch_transcript_text(video_id)
        if not transcript_res["success"]:
            err_code = transcript_res.get("code")
            if err_code in ("YOUTUBE_IP_BLOCKED", "YOUTUBE_TIMEOUT", "NO_TRANSCRIPT_FOUND", "TRANSCRIPTS_DISABLED"):
                gemini_res = _run_gemini_url_fallback()
                if gemini_res:
                    return gemini_res
            err_msg = transcript_res["error"]
            if err_code in ("YOUTUBE_IP_BLOCKED", "YOUTUBE_TIMEOUT") and not ai_gateway.get_gemini_key():
                err_msg = (
                    "YouTube blocks transcript downloads from Vercel cloud servers. "
                    "To analyze YouTube links automatically without pasting text, add a free GEMINI_API_KEY in Profile -> My API Keys (or Vercel env), "
                    "or paste the transcript below."
                )
            return {
                "success": False,
                "video_id": video_id,
                "error": err_msg,
                "code": err_code,
                "disclaimer": "Anvix only processes legally accessible video transcripts and metadata. Raw audio/video streaming is not performed."
            }
        raw_transcript = transcript_res["full_text"]
        word_count = transcript_res["word_count"]
        duration_sec = transcript_res.get("duration_estimate_sec", 0)

    # Run AI analysis
    analysis = ai_gateway.analyze_youtube_transcript(
        transcript=raw_transcript,
        video_title=title,
        video_id=video_id,
        provider=provider
    )

    return {
        "success": True,
        "video_id": video_id,
        "title": analysis.get("title", title),
        "disclaimer": analysis.get("disclaimer", "Analysis generated strictly from the video transcript and metadata. AI did not stream or view raw video frames."),
        "overview": analysis.get("overview", ""),
        "key_concepts": analysis.get("key_concepts", []),
        "timestamp_notes": analysis.get("timestamp_notes", []),
        "study_summary": analysis.get("study_summary", ""),
        "important_questions": analysis.get("important_questions", []),
        "revision_anchors": analysis.get("revision_anchors", []),
        "word_count": word_count,
        "duration_sec": duration_sec,
    }
