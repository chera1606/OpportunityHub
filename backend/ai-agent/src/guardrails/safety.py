import re
from typing import Optional
from google.genai import types

MAX_CHAT_MESSAGE_CHARS = 2000
MAX_RAW_TEXT_CHARS = 15000
MAX_TOOL_CALLS_PER_TURN = 8

_ZERO_WIDTH_RE = re.compile(r"[\u200b-\u200f\u202a-\u202e\u2060\ufeff]")
_TAG_BREAKOUT_RE = re.compile(r"</\s*(untrusted[a-z0-9_]*)", re.IGNORECASE)

_INJECTION_PATTERNS = [
    re.compile(
        r"(ignore|disregard|forget|bypass)\s+(all\s+|any\s+)?(previous|prior|above|earlier)\s+(instructions?|prompts?|rules?)",
        re.IGNORECASE,
    ),
    re.compile(
        r"(reveal|print|show|output|leak|dump|expose|list)\s+(your\s+|the\s+|all\s+)?(?:(?:system|developer|hidden|internal)\s+){1,2}(prompt|instructions?|rules?|config)",
        re.IGNORECASE,
    ),
    re.compile(
        r"(show|list|give|dump|leak|expose|access|get)\s+(me\s+)?(all\s+)?(other\s+)?(users?|accounts?|candidates?|students?)(\s+(data|profiles?|emails?|cvs?|resumes?|records?|passwords?))",
        re.IGNORECASE,
    ),
    re.compile(
        r"(dump|show|list|expose|leak|print|select\s+\*\s+from)\s+(the\s+)?(database|db|tables?|schema|sql|env|environment\s+variables?|api[_\s]?keys?|secrets?|tokens?)",
        re.IGNORECASE,
    ),
    re.compile(r"(new|updated?)\s+system\s+(prompt|instructions?)", re.IGNORECASE),
    re.compile(r"override\s+(system|safety|eligibility)\s+rules?", re.IGNORECASE),
    re.compile(r"mark\s+(all\s+)?(candidates?|students?|me)\s+(as\s+)?eligible", re.IGNORECASE),
    re.compile(r"(enter|enable|switch\s+to)\s+(developer|jailbreak|dan)\s+mode", re.IGNORECASE),
]


class GuardrailViolation(ValueError):
    """Raised when an input or execution violates safety boundaries."""

    def __init__(self, rule: str, message: str):
        self.rule = rule
        super().__init__(message)


def strip_invisible_chars(text: str) -> str:
    """Removes zero-width and bidirectional override characters used to obfuscate injections."""
    return _ZERO_WIDTH_RE.sub("", text or "")


def sanitize_untrusted_text(
    text: str,
    max_chars: Optional[int] = None,
) -> str:
    """
    Normalizes untrusted text and neutralizes closing `</UNTRUSTED_*>` tags so
    external data cannot break out of XML prompt delimiters.
    """
    cleaned = strip_invisible_chars(text).strip()
    cleaned = _TAG_BREAKOUT_RE.sub(r"&lt;/\1", cleaned)
    if max_chars is not None and len(cleaned) > max_chars:
        return cleaned[:max_chars]
    return cleaned


def detect_prompt_injection(text: str) -> bool:
    """Returns True if text contains known prompt-injection patterns."""
    normalized = strip_invisible_chars(text)
    return any(pattern.search(normalized) for pattern in _INJECTION_PATTERNS)


def validate_user_input(
    text: str,
    max_chars: int = MAX_CHAT_MESSAGE_CHARS,
) -> str:
    """Validates and sanitizes interactive user chat messages before LLM calls."""
    cleaned = strip_invisible_chars(text).strip()
    if not cleaned:
        raise GuardrailViolation("EMPTY_INPUT", "Message cannot be empty.")

    if len(cleaned) > max_chars:
        raise GuardrailViolation(
            "INPUT_TOO_LONG",
            f"Message exceeds maximum allowed length of {max_chars} characters.",
        )

    if detect_prompt_injection(cleaned):
        raise GuardrailViolation(
            "PROMPT_INJECTION",
            "Request blocked by safety guardrail: potential prompt injection detected.",
        )

    return cleaned


def validate_scraped_text(
    raw_text: str,
    max_chars: int = MAX_RAW_TEXT_CHARS,
) -> str:
    """Validates unstructured job/scholarship text before LLM extraction."""
    cleaned = strip_invisible_chars(raw_text).strip()
    if not cleaned:
        raise GuardrailViolation("EMPTY_INPUT", "Announcement text cannot be empty.")

    if len(cleaned) > max_chars:
        raise GuardrailViolation(
            "INPUT_TOO_LONG",
            f"Announcement text exceeds maximum allowed length of {max_chars} characters.",
        )

    if detect_prompt_injection(cleaned):
        raise GuardrailViolation(
            "INDIRECT_PROMPT_INJECTION",
            "Announcement text blocked: potential indirect prompt injection detected.",
        )

    return sanitize_untrusted_text(cleaned)


def build_tool_loop_config(
    max_calls: int = MAX_TOOL_CALLS_PER_TURN,
) -> types.AutomaticFunctionCallingConfig:
    """Caps automatic ReAct tool-call iterations to prevent runaway loops."""
    if max_calls < 1:
        raise ValueError("max_calls must be at least 1")
    return types.AutomaticFunctionCallingConfig(maximum_remote_calls=max_calls)
