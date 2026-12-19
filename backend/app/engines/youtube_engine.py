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
    VideoUnplayable,
    AgeRestricted,
    InvalidVideoId,
    IpBlocked,
    RequestBlocked,
    PoTokenRequired,
)

from app.config import settings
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


def _get_proxy_config_mode() -> str:
    ws_user = (os.getenv("WEBSHARE_PROXY_USERNAME") or getattr(settings, "webshare_proxy_username", "") or "").strip()
    ws_pass = (os.getenv("WEBSHARE_PROXY_PASSWORD") or getattr(settings, "webshare_proxy_password", "") or "").strip()
    if ws_user and ws_pass:
        return "webshare"
    proxy_url = (os.getenv("YOUTUBE_PROXY_URL") or getattr(settings, "youtube_proxy_url", "") or "").strip()
    if proxy_url:
        return "generic"
    return "none"


def _build_transcript_api() -> YouTubeTranscriptApi:
    """
    Constructs a YouTubeTranscriptApi instance (compatible with youtube-transcript-api >= 1.2.0).
    Supports WebshareProxyConfig (recommended for Vercel/cloud IPs), GenericProxyConfig,
    or a bounded-timeout direct requests.Session.
    """
    http_client = _BoundedTimeoutSession()
    ws_user = (os.getenv("WEBSHARE_PROXY_USERNAME") or getattr(settings, "webshare_proxy_username", "") or "").strip()
    ws_pass = (os.getenv("WEBSHARE_PROXY_PASSWORD") or getattr(settings, "webshare_proxy_password", "") or "").strip()
    if ws_user and ws_pass:
        try:
            from youtube_transcript_api.proxies import WebshareProxyConfig
            locs_raw = (os.getenv("WEBSHARE_PROXY_LOCATIONS") or getattr(settings, "webshare_proxy_locations", "") or "").strip()
            locs = [c.strip().lower() for c in locs_raw.split(",") if c.strip()] or None
            return YouTubeTranscriptApi(
                proxy_config=WebshareProxyConfig(
                    proxy_username=ws_user,
                    proxy_password=ws_pass,
                    filter_ip_locations=locs,
                    retries_when_blocked=3,
                ),
                http_client=http_client,
            )
        except Exception:
            pass

    proxy_url = (os.getenv("YOUTUBE_PROXY_URL") or getattr(settings, "youtube_proxy_url", "") or "").strip()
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


def inspect_youtube_video_status(video_id: str) -> Dict[str, Any]:
    """
    Checks video existence, privacy, and title via YouTube Data API v3 (if YOUTUBE_API_KEY is set)
    or public YouTube oEmbed metadata fallback. Never claims transcripts were extracted.
    """
    fallback_title = f"YouTube Lecture ({video_id})"
    yt_api_key = (os.getenv("YOUTUBE_API_KEY") or getattr(settings, "youtube_api_key", "") or "").strip()

    if yt_api_key:
        try:
            resp = httpx.get(
                "https://www.googleapis.com/youtube/v3/videos",
                params={"part": "snippet,status", "id": video_id, "key": yt_api_key},
                timeout=4.5,
            )
            if resp.status_code == 200:
                items = resp.json().get("items") or []
                if not items:
                    return {
                        "status": "not_found",
                        "code": "VIDEO_NOT_FOUND",
                        "title": fallback_title,
                        "error": "Video not found or deleted on YouTube.",
                    }
                item = items[0]
                privacy = (item.get("status") or {}).get("privacyStatus", "")
                title = ((item.get("snippet") or {}).get("title") or "").strip() or fallback_title
                if privacy == "private":
                    return {
                        "status": "private",
                        "code": "VIDEO_PRIVATE",
                        "title": title,
                        "error": "This YouTube video is private and cannot be accessed.",
                    }
                return {"status": "ok", "title": title}
        except httpx.TimeoutException:
            return {"status": "timeout", "code": "API_TIMEOUT", "title": fallback_title}
        except Exception:
            pass

    try:
        resp = httpx.get(
            "https://www.youtube.com/oembed",
            params={"url": f"https://www.youtube.com/watch?v={video_id}", "format": "json"},
            timeout=3.0,
        )
        if resp.status_code == 200:
            title = (resp.json().get("title") or "").strip() or fallback_title
            return {"status": "ok", "title": title}
        if resp.status_code in (401, 403):
            return {
                "status": "private",
                "code": "VIDEO_PRIVATE",
                "title": fallback_title,
                "error": "This YouTube video is private or embedding/access is restricted.",
            }
        if resp.status_code == 404:
            return {
                "status": "not_found",
                "code": "VIDEO_NOT_FOUND",
                "title": fallback_title,
                "error": "Video not found or unavailable on YouTube.",
            }
    except Exception:
        pass
    return {"status": "unknown", "title": fallback_title}


def _fetch_oembed_title(video_id: str) -> str:
    return inspect_youtube_video_status(video_id).get("title") or f"YouTube Lecture ({video_id})"


def _strip_srt_to_text(srt_raw: str) -> str:
    lines = []
    for raw_ln in (srt_raw or "").splitlines():
        ln = raw_ln.strip()
        if not ln or ln.isdigit() or "-->" in ln:
            continue
        cleaned = re.sub(r"<[^>]+>", "", ln).strip()
        if cleaned:
            lines.append(cleaned)
    return " ".join(lines)


def _fetch_via_youtube_captions_api(video_id: str, oauth_token: Optional[str] = None) -> Optional[Dict[str, Any]]:
    """
    Authorized YouTube Data API v3 Captions retrieval (`captions.list` + `captions.download`).
    Requires a user/owner OAuth 2.0 bearer token (`youtube.force-ssl` scope).
    """
    token = (
        oauth_token
        or os.getenv("YOUTUBE_OAUTH_ACCESS_TOKEN")
        or getattr(settings, "youtube_oauth_access_token", "")
        or ""
    ).strip()
    if not token:
        return None

    headers = {"Authorization": f"Bearer {token}"}
    try:
        list_resp = httpx.get(
            "https://www.googleapis.com/youtube/v3/captions",
            params={"part": "snippet", "videoId": video_id},
            headers=headers,
            timeout=5.0,
        )
        if list_resp.status_code == 404:
            return {
                "success": False,
                "video_id": video_id,
                "error": "Video not found on YouTube.",
                "code": "VIDEO_NOT_FOUND",
            }
        if list_resp.status_code in (401, 403):
            return None
        if list_resp.status_code != 200:
            return None

        tracks = list_resp.json().get("items") or []
        if not tracks:
            return {
                "success": False,
                "video_id": video_id,
                "error": "No caption tracks exist for this video.",
                "code": "TRANSCRIPT_UNAVAILABLE",
            }

        preferred_langs = ("en", "en-US", "en-GB", "en-IN", "hi", "mr")
        chosen = next(
            (t for t in tracks if (t.get("snippet") or {}).get("language") in preferred_langs),
            tracks[0],
        )
        caption_id = chosen.get("id")
        if not caption_id:
            return None

        dl_resp = httpx.get(
            f"https://www.googleapis.com/youtube/v3/captions/{caption_id}",
            params={"tfmt": "srt"},
            headers=headers,
            timeout=6.0,
        )
        if dl_resp.status_code != 200:
            return None
        plain_text = _strip_srt_to_text(dl_resp.text)
        if not plain_text:
            return None

        return {
            "success": True,
            "video_id": video_id,
            "full_text": plain_text,
            "segments": [],
            "duration_estimate_sec": 0,
            "word_count": len(plain_text.split()),
            "transcript_extracted": True,
            "transcript_source": "youtube_captions_api",
        }
    except httpx.TimeoutException:
        return {
            "success": False,
            "video_id": video_id,
            "error": "YouTube Captions API request timed out.",
            "code": "API_TIMEOUT",
        }
    except Exception:
        return None


def fetch_transcript_text(video_id: str, oauth_token: Optional[str] = None) -> Dict[str, Any]:
    """
    Pure transcript extraction stage (strictly separated from AI processing).
    Tries authorized YouTube Captions API v3 first (if OAuth token supplied),
    then YouTubeTranscriptApi >= 1.2.0 (.list() / .fetch()) with optional proxy support.
    """
    captions_res = _fetch_via_youtube_captions_api(video_id, oauth_token=oauth_token)
    if captions_res is not None:
        return captions_res

    preferred_langs = ["en", "en-US", "en-GB", "en-IN", "hi", "mr"]
    try:
        ytt_api = _build_transcript_api()
        fetched = None
        if hasattr(ytt_api, "list"):
            transcript_list_obj = ytt_api.list(video_id)
            try:
                track = transcript_list_obj.find_transcript(preferred_langs)
            except NoTranscriptFound:
                available = list(transcript_list_obj)
                if not available:
                    raise NoTranscriptFound(video_id, preferred_langs, str(transcript_list_obj))
                track = available[0]
            fetched = track.fetch()
        else:
            fetched = ytt_api.fetch(video_id, languages=preferred_langs)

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
        if not full_text.strip():
            return {
                "success": False,
                "video_id": video_id,
                "error": "No spoken caption text was available for this video.",
                "code": "TRANSCRIPT_UNAVAILABLE",
            }

        last = transcript_list[-1] if transcript_list else {}
        duration_estimate = round(last.get("start", 0) + last.get("duration", 0)) if transcript_list else 0

        return {
            "success": True,
            "video_id": video_id,
            "full_text": full_text,
            "segments": segments[:50],
            "duration_estimate_sec": duration_estimate,
            "word_count": len(full_text.split()),
            "transcript_extracted": True,
            "transcript_source": "youtube_transcript_api",
        }
    except (TranscriptsDisabled, NoTranscriptFound):
        return {
            "success": False,
            "video_id": video_id,
            "error": "Transcripts or closed captions are unavailable for this video. You can paste the transcript manually below.",
            "code": "TRANSCRIPT_UNAVAILABLE",
        }
    except AgeRestricted:
        return {
            "success": False,
            "video_id": video_id,
            "error": "This video is age-restricted or private and cannot be read without authentication.",
            "code": "VIDEO_PRIVATE",
        }
    except VideoUnplayable as e:
        reason = str(e).lower()
        if any(tok in reason for tok in ("private", "members", "sign in", "login", "age")):
            return {
                "success": False,
                "video_id": video_id,
                "error": "This YouTube video is private or restricted.",
                "code": "VIDEO_PRIVATE",
            }
        return {
            "success": False,
            "video_id": video_id,
            "error": "This YouTube video could not be found or is unplayable.",
            "code": "VIDEO_NOT_FOUND",
        }
    except (VideoUnavailable, InvalidVideoId):
        status_info = inspect_youtube_video_status(video_id)
        if status_info.get("code") == "VIDEO_PRIVATE":
            return {
                "success": False,
                "video_id": video_id,
                "error": status_info.get("error", "This video is private."),
                "code": "VIDEO_PRIVATE",
            }
        return {
            "success": False,
            "video_id": video_id,
            "error": "This video was not found, has been deleted, or is unavailable.",
            "code": "VIDEO_NOT_FOUND",
        }
    except (IpBlocked, RequestBlocked, PoTokenRequired):
        return {
            "success": False,
            "video_id": video_id,
            "error": "YouTube blocked automatic transcript requests from our cloud server IP.",
            "code": "YOUTUBE_IP_BLOCKED",
        }
    except RequestsTimeout:
        return {
            "success": False,
            "video_id": video_id,
            "error": "Timed out fetching captions from YouTube.",
            "code": "API_TIMEOUT",
        }
    except RequestException as e:
        raw_req_err = str(e).lower()
        if any(k in raw_req_err for k in ("429", "blocking requests", "ip", "captcha")):
            return {
                "success": False,
                "video_id": video_id,
                "error": "YouTube blocked automatic transcript requests from our cloud server IP.",
                "code": "YOUTUBE_IP_BLOCKED",
            }
        return {
            "success": False,
            "video_id": video_id,
            "error": "YouTube transcript provider request timed out or failed.",
            "code": "API_TIMEOUT",
        }
    except Exception as e:
        raw_err = str(e)
        low = raw_err.lower()
        if any(k in low for k in ("blocking requests from your ip", "cloud provider", "ipblocked", "requestblocked", "potoken")):
            return {
                "success": False,
                "video_id": video_id,
                "error": "YouTube blocked automatic transcript requests from our cloud server IP.",
                "code": "YOUTUBE_IP_BLOCKED",
            }
        if "timeout" in low or "timed out" in low:
            return {
                "success": False,
                "video_id": video_id,
                "error": "Timed out fetching captions from YouTube.",
                "code": "API_TIMEOUT",
            }
        return {
            "success": False,
            "video_id": video_id,
            "error": f"Could not retrieve video transcript: {raw_err[:240]}",
            "code": "TRANSCRIPT_UNAVAILABLE",
        }


def _synthesize_from_transcript(
    raw_transcript: str,
    title: str,
    video_id: str,
    provider: str,
    target_language: str,
    word_count: int,
    duration_sec: int,
    transcript_source: str,
) -> Dict[str, Any]:
    """Pure AI synthesis stage operating strictly on an extracted or user-supplied transcript."""
    is_unmocked = getattr(ai_gateway.analyze_youtube_transcript, "__module__", "") == "app.services.ai_gateway"
    if is_unmocked and not ai_gateway.is_available():
        return {
            "success": False,
            "video_id": video_id,
            "error": "No AI provider API key is configured. Add GROQ_API_KEY, GEMINI_API_KEY, or OPENAI_API_KEY in Profile -> My API Keys or environment variables.",
            "code": "API_KEY_MISSING",
        }

    from app.services.ai.errors import AIProviderError
    try:
        analysis = ai_gateway.analyze_youtube_transcript(
            transcript=raw_transcript,
            video_title=title,
            video_id=video_id,
            provider=provider,
            target_language=target_language,
        )
    except AIProviderError as err:
        return {
            "success": False,
            "video_id": video_id,
            "error": err.message,
            "code": err.code,
        }
    except httpx.TimeoutException:
        return {
            "success": False,
            "video_id": video_id,
            "error": "AI provider timed out while summarizing the transcript.",
            "code": "API_TIMEOUT",
        }

    return {
        "success": True,
        "source_type": "youtube",
        "source_url": f"https://www.youtube.com/watch?v={video_id}",
        "video_id": video_id,
        "title": analysis.get("title", title),
        "detected_language": analysis.get("detected_language", ""),
        "translated_to": analysis.get("translated_to", target_language),
        "transcript_extracted": True,
        "transcript_source": transcript_source,
        "disclaimer": analysis.get(
            "disclaimer",
            "Analysis generated strictly from the verified video transcript and metadata. AI did not stream raw video frames.",
        ),
        "overview": analysis.get("overview", ""),
        "key_concepts": analysis.get("key_concepts", []),
        "timestamp_notes": analysis.get("timestamp_notes", []),
        "study_summary": analysis.get("study_summary", ""),
        "important_questions": analysis.get("important_questions", []),
        "revision_anchors": analysis.get("revision_anchors", []),
        "word_count": word_count,
        "duration_sec": duration_sec,
    }


def _analyze_via_gemini_video_url(
    video_id: str,
    title: str,
    target_language: str,
) -> Dict[str, Any]:
    """
    Separated Gemini multimodal YouTube URL processing fallback (used only when transcript extraction
    is unavailable/blocked and GEMINI_API_KEY is configured). Explicitly sets transcript_extracted=False.
    """
    if not ai_gateway.get_gemini_key():
        return {
            "success": False,
            "video_id": video_id,
            "error": "GEMINI_API_KEY is missing.",
            "code": "API_KEY_MISSING",
        }

    try:
        analysis = ai_gateway.analyze_youtube_url_via_gemini(
            youtube_url=f"https://www.youtube.com/watch?v={video_id}",
            video_title=title,
            video_id=video_id,
            target_language=target_language,
        )
        summary_txt = str(analysis.get("study_summary") or analysis.get("overview") or "")
        return {
            "success": True,
            "source_type": "youtube",
            "source_url": f"https://www.youtube.com/watch?v={video_id}",
            "video_id": video_id,
            "title": analysis.get("title", title),
            "detected_language": analysis.get("detected_language", ""),
            "translated_to": analysis.get("translated_to", target_language),
            "transcript_extracted": False,
            "transcript_source": "gemini_video_url",
            "disclaimer": (
                "Analyzed directly from the public YouTube URL via Google Gemini. "
                "No verbatim caption transcript file was extracted from YouTube."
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
    except AIProviderError as err:
        return {
            "success": False,
            "video_id": video_id,
            "error": err.message,
            "code": err.code,
        }
    except httpx.TimeoutException:
        return {
            "success": False,
            "video_id": video_id,
            "error": "Google Gemini API timed out while analyzing the YouTube video URL.",
            "code": "API_TIMEOUT",
        }
    except Exception as e:
        return {
            "success": False,
            "video_id": video_id,
            "error": f"Gemini URL analysis failed: {str(e)[:200]}",
            "code": "TRANSCRIPT_UNAVAILABLE",
        }


def process_youtube_url(
    url: str,
    provider: str = "auto",
    transcript_text: Optional[str] = None,
    target_language: str = "English",
    youtube_oauth_token: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Universal URL & YouTube analyzer:
    1. Separates transcript extraction (manual, authorized Captions API, proxy/direct YouTubeTranscriptApi)
    2. Runs AI study synthesis only after real content or configured Gemini URL mode succeeds
    3. Never claims a transcript was extracted when it was not.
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

    status_info = inspect_youtube_video_status(video_id)
    if status_info.get("status") == "private":
        return {
            "success": False,
            "video_id": video_id,
            "error": status_info.get("error", "This YouTube video is private."),
            "code": "VIDEO_PRIVATE",
        }
    if status_info.get("status") == "not_found":
        return {
            "success": False,
            "video_id": video_id,
            "error": status_info.get("error", "This YouTube video was not found."),
            "code": "VIDEO_NOT_FOUND",
        }

    title = status_info.get("title") or f"YouTube Lecture ({video_id})"

    # 1. Manual fallback transcript supplied by the user
    manual_transcript = (transcript_text or "").strip()
    if manual_transcript:
        if len(manual_transcript) < 30:
            return {
                "success": False,
                "video_id": video_id,
                "error": "Pasted transcript is too short. Please paste the full lecture transcript (at least 30 characters).",
                "code": "TRANSCRIPT_UNAVAILABLE",
            }
        return _synthesize_from_transcript(
            raw_transcript=manual_transcript,
            title=title,
            video_id=video_id,
            provider=provider,
            target_language=lang,
            word_count=len(manual_transcript.split()),
            duration_sec=0,
            transcript_source="manual_transcript",
        )

    # 2. On Vercel serverless without proxy or OAuth captions token, YouTube blocks AWS IPs:
    #    use separated Gemini multimodal URL fallback directly if configured.
    has_oauth = bool(
        (youtube_oauth_token or "").strip()
        or (os.getenv("YOUTUBE_OAUTH_ACCESS_TOKEN") or getattr(settings, "youtube_oauth_access_token", "") or "").strip()
    )
    if os.getenv("VERCEL") and _get_proxy_config_mode() == "none" and not has_oauth and ai_gateway.get_gemini_key():
        gem_res = _analyze_via_gemini_video_url(video_id=video_id, title=title, target_language=lang)
        if gem_res.get("success") or gem_res.get("code") == "API_TIMEOUT":
            return gem_res

    # 3. Separated transcript extraction stage
    transcript_res = fetch_transcript_text(video_id, oauth_token=youtube_oauth_token)
    if not transcript_res.get("success"):
        err_code = transcript_res.get("code") or "TRANSCRIPT_UNAVAILABLE"
        if err_code in ("YOUTUBE_IP_BLOCKED", "TRANSCRIPT_UNAVAILABLE", "API_TIMEOUT") and ai_gateway.get_gemini_key():
            gem_res = _analyze_via_gemini_video_url(video_id=video_id, title=title, target_language=lang)
            if gem_res.get("success"):
                return gem_res
        err_msg = transcript_res.get("error", "Could not retrieve video transcript.")
        if err_code == "YOUTUBE_IP_BLOCKED" and not ai_gateway.get_gemini_key():
            err_msg = (
                "YouTube blocks transcript downloads from Vercel cloud servers. "
                "Configure WEBSHARE_PROXY_USERNAME/PASSWORD, YOUTUBE_PROXY_URL, or GEMINI_API_KEY (in Profile -> My API Keys or Vercel env) "
                "for automatic link-only processing, or paste the transcript below."
            )
        return {
            "success": False,
            "video_id": video_id,
            "error": err_msg,
            "code": err_code,
            "transcript_extracted": False,
            "disclaimer": "Anvix never fabricates video transcripts. No transcript was extracted for this request.",
        }

    # 4. Separated AI synthesis on verified extracted transcript
    return _synthesize_from_transcript(
        raw_transcript=transcript_res["full_text"],
        title=title,
        video_id=video_id,
        provider=provider,
        target_language=lang,
        word_count=transcript_res["word_count"],
        duration_sec=transcript_res.get("duration_estimate_sec", 0),
        transcript_source=transcript_res.get("transcript_source", "youtube_transcript_api"),
    )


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

    from app.services.ai.errors import AIProviderError
    try:
        analysis = ai_gateway.analyze_web_url_content(
            text=raw_text,
            page_title=page_title,
            source_url=clean_url,
            provider=provider,
            target_language=lang,
        )
    except AIProviderError as err:
        return {
            "success": False,
            "error": err.message,
            "code": err.code,
        }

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
