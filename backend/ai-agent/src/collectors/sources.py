from abc import ABC, abstractmethod
from html import unescape
from html.parser import HTMLParser
import re
from typing import Optional
from urllib.parse import urlparse
import xml.etree.ElementTree as ET

import httpx
from pydantic import BaseModel, Field

from src.schemas.profile import CandidateProfile


class RawOpportunityPost(BaseModel):
    """Normalized raw posting fetched from an external job or scholarship source."""
    source_name: str = Field(description="Origin platform name, e.g. 'remotive'")
    source_url: str = Field(description="Direct link to the original posting")
    raw_text: str = Field(description="Cleaned plain-text posting ready for LLM extraction")
    external_id: Optional[str] = Field(
        default=None,
        description="Provider-specific posting ID or GUID when supplied by the source",
    )
    published_at: Optional[str] = Field(
        default=None,
        description="Original publication timestamp from source feed when available",
    )


class _HTMLTextExtractor(HTMLParser):
    """Strips HTML tags and skips <script>/<style> blocks using Python stdlib."""

    def __init__(self):
        super().__init__()
        self._chunks: list[str] = []
        self._skip_depth = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, Optional[str]]]) -> None:
        if tag.lower() in {"script", "style"}:
            self._skip_depth += 1
        elif tag.lower() in {"p", "br", "li", "div", "h1", "h2", "h3", "h4"}:
            self._chunks.append("\n")

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() in {"script", "style"} and self._skip_depth > 0:
            self._skip_depth -= 1

    def handle_data(self, data: str) -> None:
        if self._skip_depth == 0:
            self._chunks.append(data)

    def get_text(self) -> str:
        joined = unescape("".join(self._chunks))
        return re.sub(r"\s+", " ", joined).strip()


def clean_html_to_text(raw_html: str) -> str:
    """Converts messy HTML job descriptions into clean plain text."""
    if not raw_html:
        return ""
    parser = _HTMLTextExtractor()
    parser.feed(raw_html)
    parser.close()
    return parser.get_text()


def _parse_telegram_segments(url: str) -> list[str]:
    parsed = urlparse((url or "").strip())
    host = (parsed.hostname or "").lower()
    if host not in {"t.me", "www.t.me", "telegram.me", "www.telegram.me"}:
        return []
    segments = [seg for seg in parsed.path.split("/") if seg]
    if segments and segments[0].lower() == "s":
        segments = segments[1:]
    return segments


def is_telegram_channel_url(url: str) -> bool:
    """True for public Telegram channel links like https://t.me/freelance_ethio or t.me/s/channel."""
    segments = _parse_telegram_segments(url)
    if len(segments) != 1:
        return False
    handle = segments[0]
    if not handle or handle.startswith("+") or handle.lower() in {"joinchat", "addstickers", "share", "proxy", "socks"}:
        return False
    return bool(re.match(r"^[A-Za-z0-9_]{3,}$", handle))


def normalize_telegram_channel_url(url: str) -> str:
    """Normalizes t.me/<channel> or t.me/s/<channel> into https://t.me/s/<channel>."""
    segments = _parse_telegram_segments(url)
    if not segments:
        return url.strip()
    return f"https://t.me/s/{segments[0]}"


def normalize_telegram_post_url(url: str) -> tuple[Optional[str], Optional[str]]:
    """
    If `url` is a specific Telegram post link (t.me/<channel>/<id> or t.me/s/<channel>/<id>),
    returns (canonical_post_url, embed_fetch_url). Otherwise returns (None, None).
    """
    segments = _parse_telegram_segments(url)
    if len(segments) == 2 and re.match(r"^[A-Za-z0-9_]{3,}$", segments[0]) and segments[1].isdigit():
        canonical = f"https://t.me/{segments[0]}/{segments[1]}"
        return canonical, f"{canonical}?embed=1&mode=tme"
    return None, None


def build_search_terms(candidate: CandidateProfile) -> list[str]:
    """Builds normalized search keywords from a candidate's target_role and skills."""
    terms: list[str] = []
    if candidate.target_role and candidate.target_role.strip():
        terms.append(candidate.target_role.strip().lower())
        for word in candidate.target_role.lower().split():
            if len(word) >= 3 and word not in terms:
                terms.append(word)

    for skill in candidate.skills:
        cleaned = skill.strip().lower()
        if cleaned and cleaned not in terms:
            terms.append(cleaned)

    return terms


def infer_remotive_categories(candidate: CandidateProfile) -> list[str]:
    """Maps a candidate's role and skills to Remotive API category slugs."""
    profile_text = " ".join(build_search_terms(candidate))

    category_rules: list[tuple[str, set[str]]] = [
        ("design", {"video", "editor", "editing", "premiere", "after effects", "davinci", "motion", "figma", "ui", "ux", "graphic", "design", "photoshop", "illustrator"}),
        ("marketing", {"video", "youtube", "tiktok", "content", "social media", "seo", "marketing", "growth", "brand"}),
        ("writing", {"writer", "writing", "copywriting", "journalism", "editor", "content", "technical writer"}),
        ("data", {"data", "machine learning", "deep learning", "pytorch", "tensorflow", "pandas", "sql", "analytics", "ai"}),
        ("devops", {"devops", "cloud", "aws", "gcp", "azure", "docker", "kubernetes", "terraform", "linux", "sre"}),
        ("qa", {"qa", "testing", "selenium", "cypress", "playwright", "quality assurance"}),
        ("software-dev", {"software", "web", "frontend", "backend", "fullstack", "python", "react", "typescript", "javascript", "java", "node", "django", "fastapi"}),
        ("product", {"product manager", "product owner", "scrum"}),
        ("finance-legal", {"finance", "accounting", "legal", "analyst"}),
    ]

    matched: list[str] = []
    for slug, keywords in category_rules:
        if any(kw in profile_text for kw in keywords):
            matched.append(slug)

    return matched or ["all-others"]


def score_post_for_terms(raw_text: str, search_terms: list[str]) -> int:
    """Cheaply counts how many profile keywords appear in a raw posting."""
    if not search_terms:
        return 1
    lower_text = raw_text.lower()
    return sum(1 for term in search_terms if term in lower_text)


class BaseOpportunitySource(ABC):
    """Contract that every external opportunity collector adapter must implement."""
    name: str

    @abstractmethod
    def fetch_posts(
        self,
        limit: int = 5,
        search_terms: Optional[list[str]] = None,
        categories: Optional[list[str]] = None,
    ) -> list[RawOpportunityPost]:
        """Fetches up to `limit` relevant raw postings matching the profile criteria."""
        raise NotImplementedError


class RemotiveSource(BaseOpportunitySource):
    """Collects remote postings from Remotive's public API filtered by profile."""

    name = "remotive"
    API_URL = "https://remotive.com/api/remote-jobs"

    def __init__(self, timeout: float = 15.0):
        self.timeout = timeout
    def fetch_posts(
        self,
        limit: int = 5,
        search_terms: Optional[list[str]] = None,
        categories: Optional[list[str]] = None,
    ) -> list[RawOpportunityPost]:
        jobs: list[dict] = []
        seen_urls: set[str] = set()

        queries: list[dict[str, str | int]] = []
        for term in (search_terms or [])[:2]:
            queries.append({"search": term, "limit": max(limit * 4, 20)})
        for cat in (categories or [])[:2]:
            queries.append({"category": cat, "limit": max(limit * 4, 20)})
        if not queries:
            queries.append({"limit": max(limit * 4, 20)})

        with httpx.Client(timeout=self.timeout) as client:
            for params in queries:
                resp = client.get(self.API_URL, params=params)
                resp.raise_for_status()
                for job in resp.json().get("jobs", []):
                    url = job.get("url", "")
                    if url and url not in seen_urls:
                        seen_urls.add(url)
                        jobs.append(job)

        return self.parse_payload({"jobs": jobs}, limit=limit, search_terms=search_terms)
    
    def parse_payload(
        self,
        data: dict,
        limit: int = 5,
        search_terms: Optional[list[str]] = None,
    ) -> list[RawOpportunityPost]:
        scored_posts: list[tuple[int, RawOpportunityPost]] = []
        for job in data.get("jobs", []):
            desc = clean_html_to_text(job.get("description", ""))
            raw_text = (
                f"Title: {job.get('title', '')}\n"
                f"Company: {job.get('company_name', '')}\n"
                f"Category: {job.get('category', '')}\n"
                f"Type: {job.get('job_type', '')}\n"
                f"Location: {job.get('candidate_required_location', 'Remote')} (Remote)\n"
                f"Published: {job.get('publication_date', '')}\n"
                f"Description: {desc}"
            )[:8000]
            raw_id = job.get("id")
            ext_id = str(raw_id).strip() if raw_id is not None and str(raw_id).strip() else None
            post = RawOpportunityPost(
                source_name=self.name,
                source_url=job.get("url", ""),
                raw_text=raw_text,
                external_id=ext_id,
                published_at=(str(job.get("publication_date", "")).strip() or None),
            )
            score = score_post_for_terms(raw_text, search_terms or [])
            if not search_terms or score > 0:
                scored_posts.append((score, post))

        scored_posts.sort(key=lambda item: item[0], reverse=True)
        return [post for _, post in scored_posts[:limit]]


class ArbeitnowSource(BaseOpportunitySource):
    """Collects tech and non-tech postings from Arbeitnow's public API filtered by profile."""

    name = "arbeitnow"
    API_URL = "https://www.arbeitnow.com/api/job-board-api"

    def __init__(self, timeout: float = 15.0):
        self.timeout = timeout

    def fetch_posts(
        self,
        limit: int = 5,
        search_terms: Optional[list[str]] = None,
        categories: Optional[list[str]] = None,
    ) -> list[RawOpportunityPost]:
        with httpx.Client(timeout=self.timeout) as client:
            resp = client.get(self.API_URL)
            resp.raise_for_status()
            data = resp.json()

        return self.parse_payload(data, limit=limit, search_terms=search_terms)

    def parse_payload(
        self,
        data: dict,
        limit: int = 5,
        search_terms: Optional[list[str]] = None,
    ) -> list[RawOpportunityPost]:
        scored_posts: list[tuple[int, RawOpportunityPost]] = []
        for job in data.get("data", []):
            desc = clean_html_to_text(job.get("description", ""))
            tags = ", ".join(job.get("tags", []))
            remote_label = "Remote" if job.get("remote") else "On-site"
            raw_text = (
                f"Title: {job.get('title', '')}\n"
                f"Company: {job.get('company_name', '')}\n"
                f"Location: {job.get('location', '')} ({remote_label})\n"
                f"Tags: {tags}\n"
                f"Description: {desc}"
            )[:8000]
            raw_id = job.get("slug") or job.get("id")
            ext_id = str(raw_id).strip() if raw_id is not None and str(raw_id).strip() else None
            post = RawOpportunityPost(
                source_name=self.name,
                source_url=job.get("url", ""),
                raw_text=raw_text,
                external_id=ext_id,
                published_at=(str(job.get("created_at", "")).strip() or None),
            )
            score = score_post_for_terms(raw_text, search_terms or [])
            if not search_terms or score > 0:
                scored_posts.append((score, post))

        scored_posts.sort(key=lambda item: item[0], reverse=True)
        return [post for _, post in scored_posts[:limit]]


class RssFeedSource(BaseOpportunitySource):
    """Collects postings from any standard RSS 2.0 or Atom XML feed filtered by profile."""

    def __init__(self, feed_url: str, name: str = "rss", timeout: float = 15.0):
        self.feed_url = feed_url
        self.name = name
        self.timeout = timeout

    def fetch_posts(
        self,
        limit: int = 5,
        search_terms: Optional[list[str]] = None,
        categories: Optional[list[str]] = None,
    ) -> list[RawOpportunityPost]:
        with httpx.Client(
            timeout=self.timeout,
            headers={"User-Agent": "OpportunityHub/1.0"},
        ) as client:
            resp = client.get(self.feed_url)
            resp.raise_for_status()
            xml_text = resp.text

        return self.parse_xml(xml_text, limit=limit, search_terms=search_terms)

    @staticmethod
    def _local_tag(tag: str) -> str:
        return tag.split("}", 1)[-1].lower()

    def parse_xml(
        self,
        xml_text: str,
        limit: int = 5,
        search_terms: Optional[list[str]] = None,
    ) -> list[RawOpportunityPost]:
        root = ET.fromstring(xml_text)
        scored_posts: list[tuple[int, RawOpportunityPost]] = []

        rss_items = root.findall(".//item")
        if rss_items:
            for item in rss_items:
                title = (item.findtext("title") or "").strip()
                link = (item.findtext("link") or "").strip()
                desc = clean_html_to_text(item.findtext("description") or "")
                pub_date = (item.findtext("pubDate") or "").strip()
                guid = (item.findtext("guid") or "").strip() or link or None
                raw_text = (
                    f"Title: {title}\n"
                    f"Published: {pub_date}\n"
                    f"Description: {desc}"
                )[:8000]
                post = RawOpportunityPost(
                    source_name=self.name,
                    source_url=link,
                    raw_text=raw_text,
                    external_id=guid,
                    published_at=pub_date or None,
                )
                score = score_post_for_terms(raw_text, search_terms or [])
                if not search_terms or score > 0:
                    scored_posts.append((score, post))
        else:
            for elem in root.iter():
                if self._local_tag(elem.tag) != "entry":
                    continue
                title = ""
                link = ""
                desc = ""
                pub_date = ""
                entry_id = ""
                for child in elem:
                    tag_name = self._local_tag(child.tag)
                    if tag_name == "title":
                        title = (child.text or "").strip()
                    elif tag_name == "id":
                        entry_id = (child.text or "").strip()
                    elif tag_name == "link":
                        href = (child.attrib.get("href") or child.text or "").strip()
                        if href:
                            link = href
                    elif tag_name in {"summary", "content"} and not desc:
                        desc = clean_html_to_text(child.text or "")
                    elif tag_name in {"published", "updated"} and not pub_date:
                        pub_date = (child.text or "").strip()
                raw_text = (
                    f"Title: {title}\n"
                    f"Published: {pub_date}\n"
                    f"Description: {desc}"
                )[:8000]
                post = RawOpportunityPost(
                    source_name=self.name,
                    source_url=link,
                    raw_text=raw_text,
                    external_id=entry_id or link or None,
                    published_at=pub_date or None,
                )
                score = score_post_for_terms(raw_text, search_terms or [])
                if not search_terms or score > 0:
                    scored_posts.append((score, post))

        scored_posts.sort(key=lambda item: item[0], reverse=True)
        return [post for _, post in scored_posts[:limit]]


class TheMuseSource(BaseOpportunitySource):
    """Collects entry-level, internship, and early-career jobs from The Muse public API."""

    name = "themuse"
    API_URL = "https://www.themuse.com/api/public/jobs"

    def __init__(self, timeout: float = 15.0):
        self.timeout = timeout

    def fetch_posts(
        self,
        limit: int = 5,
        search_terms: Optional[list[str]] = None,
        categories: Optional[list[str]] = None,
    ) -> list[RawOpportunityPost]:
        with httpx.Client(
            timeout=self.timeout,
            headers={"User-Agent": "OpportunityHub/1.0"},
        ) as client:
            resp = client.get(self.API_URL, params={"page": 1, "descending": "true"})
            resp.raise_for_status()
            data = resp.json()

        return self.parse_payload(data, limit=limit, search_terms=search_terms)

    def parse_payload(
        self,
        data: dict,
        limit: int = 5,
        search_terms: Optional[list[str]] = None,
    ) -> list[RawOpportunityPost]:
        scored_posts: list[tuple[int, RawOpportunityPost]] = []
        for job in data.get("results", []):
            company = (job.get("company") or {}).get("name", "")
            locations = ", ".join(
                loc.get("name", "") for loc in (job.get("locations") or []) if loc.get("name")
            )
            levels = ", ".join(
                lvl.get("name", "") for lvl in (job.get("levels") or []) if lvl.get("name")
            )
            desc = clean_html_to_text(job.get("contents", ""))
            source_url = (job.get("refs") or {}).get("landing_page", "")
            raw_text = (
                f"Title: {job.get('name', '')}\n"
                f"Company: {company}\n"
                f"Level: {levels}\n"
                f"Location: {locations or 'Unspecified'}\n"
                f"Published: {job.get('publication_date', '')}\n"
                f"Description: {desc}"
            )[:8000]
            raw_id = job.get("id")
            ext_id = str(raw_id).strip() if raw_id is not None and str(raw_id).strip() else None
            post = RawOpportunityPost(
                source_name=self.name,
                source_url=source_url,
                raw_text=raw_text,
                external_id=ext_id,
                published_at=(str(job.get("publication_date", "")).strip() or None),
            )
            score = score_post_for_terms(raw_text, search_terms or [])
            if not search_terms or score > 0:
                scored_posts.append((score, post))

        scored_posts.sort(key=lambda item: item[0], reverse=True)
        return [post for _, post in scored_posts[:limit]]


class RemoteOkSource(BaseOpportunitySource):
    """Collects remote postings from RemoteOK's public JSON feed."""

    name = "remoteok"
    API_URL = "https://remoteok.com/api"

    def __init__(self, timeout: float = 15.0):
        self.timeout = timeout

    def fetch_posts(
        self,
        limit: int = 5,
        search_terms: Optional[list[str]] = None,
        categories: Optional[list[str]] = None,
    ) -> list[RawOpportunityPost]:
        with httpx.Client(
            timeout=self.timeout,
            headers={"User-Agent": "OpportunityHub/1.0"},
        ) as client:
            resp = client.get(self.API_URL)
            resp.raise_for_status()
            data = resp.json()

        return self.parse_payload(data, limit=limit, search_terms=search_terms)

    def parse_payload(
        self,
        data: list,
        limit: int = 5,
        search_terms: Optional[list[str]] = None,
    ) -> list[RawOpportunityPost]:
        scored_posts: list[tuple[int, RawOpportunityPost]] = []
        for job in data:
            if not isinstance(job, dict) or not job.get("position"):
                continue
            desc = clean_html_to_text(job.get("description", ""))
            tags = ", ".join(job.get("tags") or [])
            raw_text = (
                f"Title: {job.get('position', '')}\n"
                f"Company: {job.get('company', '')}\n"
                f"Location: {job.get('location', 'Remote')} (Remote)\n"
                f"Tags: {tags}\n"
                f"Published: {job.get('date', '')}\n"
                f"Description: {desc}"
            )[:8000]
            raw_id = job.get("id") or job.get("slug")
            ext_id = str(raw_id).strip() if raw_id is not None and str(raw_id).strip() else None
            post = RawOpportunityPost(
                source_name=self.name,
                source_url=job.get("url", ""),
                raw_text=raw_text,
                external_id=ext_id,
                published_at=(str(job.get("date", "")).strip() or None),
            )
            score = score_post_for_terms(raw_text, search_terms or [])
            if not search_terms or score > 0:
                scored_posts.append((score, post))

        scored_posts.sort(key=lambda item: item[0], reverse=True)
        return [post for _, post in scored_posts[:limit]]


class _TelegramPreviewParser(HTMLParser):
    """Parses `.tgme_widget_message` cards from public `t.me/s/<channel>` or `?embed=1` HTML."""

    def __init__(self):
        super().__init__()
        self.posts: list[dict[str, str]] = []
        self._current: Optional[dict[str, object]] = None
        self._msg_div_depth = 0
        self._owner_depth = 0
        self._text_depth = 0
        self._in_date_link = False
        self._skip_depth = 0

    @staticmethod
    def _has_class(class_attr: str, target: str) -> bool:
        return target in class_attr.split()

    def handle_starttag(self, tag: str, attrs: list[tuple[str, Optional[str]]]) -> None:
        lower = tag.lower()
        attr_map = {k.lower(): (v or "") for k, v in attrs}
        cls = attr_map.get("class", "")

        if lower in {"script", "style"}:
            self._skip_depth += 1
            return

        if lower == "div" and self._has_class(cls, "tgme_widget_message") and attr_map.get("data-post"):
            self._current = {
                "data_post": attr_map["data-post"].strip(),
                "channel": "",
                "text_parts": [],
                "post_url": "",
                "published_at": "",
                "action_urls": [],
            }
            self._msg_div_depth = 1
            return

        if self._current is None:
            return

        if lower == "div":
            self._msg_div_depth += 1
            if self._owner_depth > 0:
                self._owner_depth += 1
            elif self._has_class(cls, "tgme_widget_message_owner_name"):
                self._owner_depth = 1
            if self._text_depth > 0:
                self._text_depth += 1
                self._current["text_parts"].append("\n")  # type: ignore[attr-defined]
            elif self._has_class(cls, "tgme_widget_message_text"):
                self._text_depth = 1
            return

        if lower in {"p", "br", "li"} and self._text_depth > 0:
            self._current["text_parts"].append("\n")  # type: ignore[attr-defined]
            return

        if lower == "a":
            if self._has_class(cls, "tgme_widget_message_owner_name") and self._owner_depth == 0:
                self._owner_depth = 1
            elif self._has_class(cls, "tgme_widget_message_date"):
                self._in_date_link = True
                if attr_map.get("href"):
                    self._current["post_url"] = attr_map["href"].strip()
            elif self._has_class(cls, "tgme_widget_message_inline_button") and attr_map.get("href"):
                href = attr_map["href"].strip()
                if href.startswith(("http://", "https://")):
                    self._current["action_urls"].append(href)  # type: ignore[attr-defined]
            elif self._text_depth > 0 and attr_map.get("href"):
                href = attr_map["href"].strip()
                if href.startswith(("http://", "https://")) and "t.me/" not in href:
                    self._current["action_urls"].append(href)  # type: ignore[attr-defined]
            return

        if lower == "time" and (self._in_date_link or not self._current["published_at"]):
            dt = attr_map.get("datetime", "").strip()
            if dt:
                self._current["published_at"] = dt

    def handle_data(self, data: str) -> None:
        if self._skip_depth > 0 or self._current is None:
            return
        if self._owner_depth > 0:
            self._current["channel"] = f"{self._current['channel']}{data}"
        if self._text_depth > 0:
            self._current["text_parts"].append(data)  # type: ignore[attr-defined]

    def handle_endtag(self, tag: str) -> None:
        lower = tag.lower()
        if lower in {"script", "style"} and self._skip_depth > 0:
            self._skip_depth -= 1
            return
        if self._current is None:
            return

        if lower == "a":
            if self._in_date_link:
                self._in_date_link = False
            if self._owner_depth == 1:
                self._owner_depth = 0
            return

        if lower == "div":
            if self._owner_depth > 0:
                self._owner_depth -= 1
            if self._text_depth > 0:
                self._text_depth -= 1
            self._msg_div_depth -= 1
            if self._msg_div_depth <= 0:
                raw_body = unescape("".join(self._current["text_parts"]))  # type: ignore[arg-type]
                cleaned_body = re.sub(r"[ \t]+", " ", raw_body)
                cleaned_body = re.sub(r"\n{3,}", "\n\n", cleaned_body).strip()
                channel = re.sub(r"\s+", " ", unescape(str(self._current["channel"]))).strip()
                data_post = str(self._current["data_post"])
                post_url = str(self._current["post_url"]) or f"https://t.me/{data_post}"
                action_urls = list(dict.fromkeys(self._current["action_urls"]))  # type: ignore[arg-type]
                self.posts.append(
                    {
                        "data_post": data_post,
                        "channel": channel,
                        "text": cleaned_body,
                        "post_url": post_url,
                        "published_at": str(self._current["published_at"]),
                        "action_urls": ", ".join(action_urls[:2]),
                    }
                )
                self._current = None
                self._msg_div_depth = 0
                self._owner_depth = 0
                self._text_depth = 0


class TelegramChannelSource(BaseOpportunitySource):
    """Collects public postings from Telegram channel preview feeds (`https://t.me/s/<channel>`)."""

    name = "telegram"

    def __init__(self, channel_url: str, name: str = "telegram", timeout: float = 15.0):
        self.channel_url = normalize_telegram_channel_url(channel_url)
        self.name = name
        self.timeout = timeout

    def fetch_posts(
        self,
        limit: int = 5,
        search_terms: Optional[list[str]] = None,
        categories: Optional[list[str]] = None,
    ) -> list[RawOpportunityPost]:
        with httpx.Client(
            timeout=self.timeout,
            follow_redirects=True,
            headers={"User-Agent": "Mozilla/5.0 (compatible; OpportunityHub/1.0)"},
        ) as client:
            resp = client.get(self.channel_url)
            resp.raise_for_status()
            html_text = resp.text

        return self.parse_html(html_text, limit=limit, search_terms=search_terms)

    @staticmethod
    def parse_messages(html_text: str) -> list[dict[str, str]]:
        parser = _TelegramPreviewParser()
        parser.feed(html_text)
        parser.close()
        return parser.posts

    def parse_html(
        self,
        html_text: str,
        limit: int = 5,
        search_terms: Optional[list[str]] = None,
    ) -> list[RawOpportunityPost]:
        parsed_messages = self.parse_messages(html_text)
        if not parsed_messages:
            raise ValueError(
                "No public Telegram posts found (verify this is a public channel with t.me/s/ preview enabled)."
            )

        scored_posts: list[tuple[int, RawOpportunityPost]] = []
        # Newest messages appear last in t.me/s HTML; reverse so newest tie-breaks first
        for item in reversed(parsed_messages):
            body = item["text"]
            if len(body) < 40:
                continue
            links_line = (
                f"\nApply/Details Links: {item['action_urls']}"
                if item["action_urls"]
                else ""
            )
            raw_text = (
                f"Channel: {item['channel'] or 'Telegram'}\n"
                f"Published: {item['published_at']}\n"
                f"{body}{links_line}"
            )[:8000]
            post = RawOpportunityPost(
                source_name=self.name,
                source_url=item["post_url"],
                raw_text=raw_text,
                external_id=item["data_post"] or item["post_url"] or None,
                published_at=item["published_at"] or None,
            )
            score = score_post_for_terms(raw_text, search_terms or [])
            if not search_terms or score > 0:
                scored_posts.append((score, post))

        scored_posts.sort(key=lambda pair: pair[0], reverse=True)
        return [post for _, post in scored_posts[:limit]]


BUILTIN_SOURCE_CATALOG: list[dict[str, str]] = [
    {
        "key": "remotive",
        "name": "Remotive",
        "kind": "builtin",
        "url": "https://remotive.com/api/remote-jobs",
        "description": "Public remote engineering, design, marketing, and product jobs API.",
    },
    {
        "key": "arbeitnow",
        "name": "Arbeitnow",
        "kind": "builtin",
        "url": "https://www.arbeitnow.com/api/job-board-api",
        "description": "Public international tech and non-tech job board API.",
    },
    {
        "key": "themuse",
        "name": "The Muse",
        "kind": "builtin",
        "url": "https://www.themuse.com/api/public/jobs",
        "description": "Public job API with internships and entry-level opportunities.",
    },
    {
        "key": "remoteok",
        "name": "RemoteOK",
        "kind": "builtin",
        "url": "https://remoteok.com/api",
        "description": "Public remote roles JSON feed across engineering and digital fields.",
    },
]