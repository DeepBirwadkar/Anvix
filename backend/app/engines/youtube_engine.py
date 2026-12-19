"""
Universal URL & YouTube Lecture Ingestion Engine for Anvix.
Extracts legally and technically available transcripts, web articles, documentation, and PDF URLs,
and translates + synthesizes structured learning material in the user's chosen language.
"""
import ipaddress
import os
import re
import socket
from html.parser import HTMLParser
from typing import Dict, Any, Optional
from urllib.parse import urljoin, urlparse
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

from app.engines import file_processor
from app.services import ai_gateway


class _BoundedTimeoutSession(Session):
    """requests.Session enforcing a bounded timeout so cloud IP hangs cannot trigger 504s."""

    def request(self, method, url, **kwargs):
        kwargs.setdefault("timeout", 4.5)
        return super().request(method, url, **kwargs)


class _ReadableHtmlParser(HTMLParser):
    """Lightweight HTML-to-readable-text parser without external dependencies."""

    _SKIP_TAGS = {"script", "style", "noscript", "svg", "template"}
    _BLOCK_TAGS = {"p", "div", "li", "h1", "h2", "h3", "h4", "h5", "h6", "tr", "br", "section", "article"}

    def __init__(self):
        super().__init__()
        self._skip_depth = 0
        self._in_title = False
        self.title_parts: list[str] = []
        self.text_parts: list[str] = []

    def handle_starttag(self, tag, attrs):
        t = tag.lower()
        if t in self._SKIP_TAGS:
            self._skip_depth += 1
        elif t == "title" and self._skip_depth == 0:
            self._in_title = True
        elif t in self._BLOCK_TAGS and self._skip_depth == 0:
            self.text_parts.append("\n")

    def handle_endtag(self, tag):
        t = tag.lower()
        if t in self._SKIP_TAGS and self._skip_depth > 0:
            self._skip_depth -= 1
        elif t == "title":
            self._in_title = False
        elif t in self._BLOCK_TAGS and self._skip_depth == 0:
            self.text_parts.append("\n")

    def handle_data(self, data):
        if self._skip_depth > 0:
            return
        if self._in_title:
            self.title_parts.append(data)
        self.text_parts.append(data)


def _validate_public_http_url(raw_url: str) -> str:
    """Validates an HTTP(S) URL and blocks private/loopback/metadata IP targets (anti-SSRF)."""
    candidate = (raw_url or "").strip()
    if not candidate:
        raise ValueError("Please provide a valid URL.")
    if not re.match(r"^https?://", candidate, re.IGNORECASE):
        if "." in candidate and " " not in candidate:
            candidate = f"https://{candidate}"
        else:
            raise ValueError("URL must start with http:// or https://.")

    parsed = urlparse(candidate)
    if parsed.scheme.lower() not in ("http", "https") or not parsed.hostname:
        raise ValueError("Only public http:// and https:// URLs are supported.")

    host = parsed.hostname.lower().strip(".")
    if host in ("localhost", "0.0.0.0", "metadata.google.internal") or host.endswith(".local"):
        raise ValueError("Local or internal URLs are not permitted.")

    try:
        ip_obj = ipaddress.ip_address(host)
        infos = [(None, None, None, None, (str(ip_obj), 0))]
    except ValueError:
        try:
            infos = socket.getaddrinfo(host, None)
        except Exception:
            raise ValueError(f"Could not resolve hostname '{host}'.")

    for info in infos:
        addr_str = info[4][0].split("%")[0]
        ip_addr = ipaddress.ip_address(addr_str)
        if (
            ip_addr.is_private
            or ip_addr.is_loopback
            or ip_addr.is_link_local
            or ip_addr.is_reserved
            or ip_addr.is_multicast
            or ip_addr.is_unspecified
        ):
            raise ValueError("Private or internal network addresses are not permitted.")

    return candidate


def _fetch_web_url_content(url: str) -> Dict[str, Any]:
    """Fetches a public web page or PDF URL safely and extracts clean readable text."""
    try:
        current_url = _validate_public_http_url(url)
    except ValueError as e:
        return {"success": False, "error": str(e), "code": "INVALID_URL"}

    headers = {
        "User-Agent": "Mozilla/5.0 (compatible; AnvixStudyBot/1.0; +https://anvix-twin.vercel.app)",
        "Accept": "text/html,application/xhtml+xml,application/pdf,text/plain;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9,*;q=0.5",
    }

    resp = None
    try:
        with httpx.Client(timeout=8.5, follow_redirects=False) as client:
            for _ in range(4):
                resp = client.get(current_url, headers=headers)
                if resp.is_redirect and resp.headers.get("location"):
                    next_url = urljoin(current_url, resp.headers["location"])
                    current_url = _validate_public_http_url(next_url)
                    continue
                break
    except ValueError as e:
        return {"success": False, "error": str(e), "code": "INVALID_URL"}
    except Exception as e:
        return {
            "success": False,
            "error": f"Could not fetch URL ({str(e)[:140]}). If this site requires login or blocks bots, paste the page text manually below.",
            "code": "WEB_FETCH_ERROR",
        }

    if resp is None:
        return {"success": False, "error": "No response received from URL.", "code": "WEB_FETCH_ERROR"}
    if resp.status_code >= 400:
        return {
            "success": False,
            "error": f"Website returned HTTP {resp.status_code}. If the site restricts automated readers, paste the page text manually below.",
            "code": "WEB_FETCH_HTTP_ERROR",
        }

    raw_bytes = resp.content[: 4 * 1024 * 1024]
    ctype = (resp.headers.get("content-type") or "").lower()
    page_title = urlparse(current_url).netloc or "Web Resource"

    if "application/pdf" in ctype or urlparse(current_url).path.lower().endswith(".pdf"):
        text = file_processor.extract_from_pdf(raw_bytes)
        if not text.strip():
            return {
                "success": False,
                "error": "Could not extract selectable text from that PDF URL (it may be scanned images). Upload it under Upload Material or OCR instead.",
                "code": "WEB_PDF_EMPTY",
            }
    elif "html" in ctype or b"<html" in raw_bytes[:512].lower():
        decoded = resp.text if hasattr(resp, "text") else raw_bytes.decode("utf-8", errors="replace")
        parser = _ReadableHtmlParser()
        parser.feed(decoded)
        parser.close()
        parsed_title = re.sub(r"\s+", " ", "".join(parser.title_parts)).strip()
        if parsed_title:
            page_title = parsed_title[:140]
        raw_text = "".join(parser.text_parts)
        lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in raw_text.splitlines()]
        text = "\n".join(ln for ln in lines if ln)
    else:
        text = raw_bytes.decode("utf-8", errors="replace").strip()

    clean_text = re.sub(r"\n{3,}", "\n\n", text).strip()
    if len(clean_text) < 40:
        return {
            "success": False,
            "error": "This URL did not return readable article text (it may require JavaScript rendering or sign-in). Paste the page text manually below to analyze and translate it.",
            "code": "WEB_FETCH_EMPTY",
        }

    return {
        "success": True,
        "url": current_url,
        "title": page_title,
        "full_text": clean_text,
        "word_count": len(clean_text.split()),
    }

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
    target_language: str = "English",
) -> Dict[str, Any]:
    """
    Universal URL & YouTube analyzer:
    - For YouTube URLs: extracts transcript (or uses Gemini URL fallback / pasted transcript)
    - For any other HTTP(S) URL: fetches readable page/PDF text safely (with SSRF guard)
    Translates and generates full structured study information in target_language.
    """
    lang = (target_language or "English").strip() or "English"
    video_id = extract_video_id(url)
    if not video_id:
        return process_web_url(
            url=url,
            provider=provider,
            manual_text=transcript_text,
            target_language=lang,
        )

    title = _fetch_oembed_title(video_id)

    def _run_gemini_url_fallback() -> Optional[Dict[str, Any]]:
        if not ai_gateway.get_gemini_key():
            return None
        try:
            analysis = ai_gateway.analyze_youtube_url_via_gemini(
                youtube_url=f"https://www.youtube.com/watch?v={video_id}",
                video_title=title,
                video_id=video_id,
                target_language=lang,
            )
            summary_txt = str(analysis.get("study_summary") or analysis.get("overview") or "")
            return {
                "success": True,
                "source_type": "youtube",
                "source_url": f"https://www.youtube.com/watch?v={video_id}",
                "video_id": video_id,
                "title": analysis.get("title", title),
                "detected_language": analysis.get("detected_language", ""),
                "translated_to": analysis.get("translated_to", lang),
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

    # Run AI analysis & translation
    analysis = ai_gateway.analyze_youtube_transcript(
        transcript=raw_transcript,
        video_title=title,
        video_id=video_id,
        provider=provider,
        target_language=lang,
    )

    return {
        "success": True,
        "source_type": "youtube",
        "source_url": f"https://www.youtube.com/watch?v={video_id}",
        "video_id": video_id,
        "title": analysis.get("title", title),
        "detected_language": analysis.get("detected_language", ""),
        "translated_to": analysis.get("translated_to", lang),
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


def process_web_url(
    url: str,
    provider: str = "auto",
    manual_text: Optional[str] = None,
    target_language: str = "English",
) -> Dict[str, Any]:
    """Fetches any public web page / PDF URL, translates it if requested, and extracts structured info."""
    lang = (target_language or "English").strip() or "English"
    pasted = (manual_text or "").strip()

    if pasted:
        if len(pasted) < 30:
            return {
                "success": False,
                "error": "Pasted text is too short (need at least 30 characters).",
                "code": "TRANSCRIPT_TOO_SHORT",
            }
        try:
            clean_url = _validate_public_http_url(url)
        except ValueError:
            clean_url = url.strip() or "Manual Paste"
        page_title = urlparse(clean_url).netloc or "Web Resource"
        raw_text = pasted
        word_count = len(raw_text.split())
    else:
        fetched = _fetch_web_url_content(url)
        if not fetched.get("success"):
            return {
                "success": False,
                "error": fetched.get("error", "Could not fetch URL content."),
                "code": fetched.get("code", "WEB_FETCH_ERROR"),
            }
        clean_url = fetched["url"]
        page_title = fetched["title"]
        raw_text = fetched["full_text"]
        word_count = fetched["word_count"]

    analysis = ai_gateway.analyze_web_url_content(
        text=raw_text,
        page_title=page_title,
        source_url=clean_url,
        provider=provider,
        target_language=lang,
    )

    return {
        "success": True,
        "source_type": "web",
        "source_url": clean_url,
        "video_id": urlparse(clean_url).netloc or "web",
        "title": analysis.get("title", page_title),
        "detected_language": analysis.get("detected_language", ""),
        "translated_to": analysis.get("translated_to", lang),
        "disclaimer": analysis.get("disclaimer", f"Analysis extracted and translated from {clean_url}."),
        "overview": analysis.get("overview", ""),
        "key_concepts": analysis.get("key_concepts", []),
        "timestamp_notes": analysis.get("timestamp_notes", []),
        "study_summary": analysis.get("study_summary", ""),
        "important_questions": analysis.get("important_questions", []),
        "revision_anchors": analysis.get("revision_anchors", []),
        "word_count": word_count,
        "duration_sec": 0,
    }
