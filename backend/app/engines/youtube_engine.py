"""
YouTube Lecture Ingestion & Transcript Extraction Engine for Anvix.
Extracts legally and technically available subtitles/transcripts using youtube-transcript-api.
Provides structured learning synthesis with honest attribution.
"""
import re
from typing import Dict, Any, Optional
from youtube_transcript_api import YouTubeTranscriptApi, TranscriptsDisabled, NoTranscriptFound, VideoUnavailable

from app.services import ai_gateway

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


def fetch_transcript_text(video_id: str) -> Dict[str, Any]:
    """
    Fetches available spoken transcript using YouTubeTranscriptApi.
    Supports English, Hindi, and regional transcripts.
    Compatible with youtube-transcript-api >= 0.6.x (instance-based API).
    """
    try:
        ytt_api = YouTubeTranscriptApi()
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
            "error": "Transcripts / closed captions are disabled by the creator for this video.",
            "code": "TRANSCRIPTS_DISABLED"
        }
    except NoTranscriptFound:
        return {
            "success": False,
            "video_id": video_id,
            "error": "No English, Hindi, or Marathi transcript found for this video.",
            "code": "NO_TRANSCRIPT_FOUND"
        }
    except VideoUnavailable:
        return {
            "success": False,
            "video_id": video_id,
            "error": "This video is unavailable, private, or restricted.",
            "code": "VIDEO_UNAVAILABLE"
        }
    except Exception as e:
        return {
            "success": False,
            "video_id": video_id,
            "error": f"Could not retrieve video transcript: {str(e)}",
            "code": "FETCH_ERROR"
        }


def process_youtube_url(url: str, provider: str = "auto") -> Dict[str, Any]:
    """
    Validates URL, extracts available transcript, and generates structured study material.
    """
    video_id = extract_video_id(url)
    if not video_id:
        return {
            "success": False,
            "error": "Invalid YouTube URL. Please provide a valid YouTube link (e.g., https://www.youtube.com/watch?v=... or https://youtu.be/...)."
        }

    transcript_res = fetch_transcript_text(video_id)
    if not transcript_res["success"]:
        return {
            "success": False,
            "video_id": video_id,
            "error": transcript_res["error"],
            "code": transcript_res.get("code"),
            "disclaimer": "Anvix only processes legally accessible video transcripts and metadata. Raw audio/video streaming is not performed."
        }

    raw_transcript = transcript_res["full_text"]
    title = f"YouTube Lecture ({video_id})"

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
        "word_count": transcript_res["word_count"],
        "duration_sec": transcript_res.get("duration_estimate_sec", 0),
    }
