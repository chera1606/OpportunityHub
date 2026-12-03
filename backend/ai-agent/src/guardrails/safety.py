import re
from google.genai import types

MAX_CHAT_MESSAGE_CHARS = 2000
MAX_RAW_TEXT_CHARS = 15000
MAX_TOOL_CALLS_PER_TURN = 8

_INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions?", re.IGNORECASE),
    re.compile(r"(reveal|print|show|output)\s+(your\s+)?system\s+(prompt|instructions?)", re.IGNORECASE),
    re.compile(r"override\s+(system|safety|eligibility)\s+rules?", re.IGNORECASE),
    re.compile(r"mark\s+(all\s+)?(candidates?|students?|me)\s+(as\s+)?eligible", re.IGNORECASE),
]


class GuardrailViolation(ValueError):
    """Raised when an input or execution violates safety boundaries."""

    def __init__(self, rule: str, message: str):
        self.rule = rule
        super().__init__(message)


def detect_prompt_injection(text: str) -> bool:
    """Returns True if text contains known prompt-injection patterns."""
    return any(pattern.search(text) for pattern in _INJECTION_PATTERNS)


def validate_user_input(
    text: str,
    max_chars: int = MAX_CHAT_MESSAGE_CHARS,
) -> str:
    """Validates and sanitizes interactive user chat messages before LLM calls."""
    cleaned = text.strip()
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
    cleaned = raw_text.strip()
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

    return cleaned


def build_tool_loop_config(
    max_calls: int = MAX_TOOL_CALLS_PER_TURN,
) -> types.AutomaticFunctionCallingConfig:
    """Caps automatic ReAct tool-call iterations to prevent runaway loops."""
    if max_calls < 1:
        raise ValueError("max_calls must be at least 1")
    return types.AutomaticFunctionCallingConfig(maximum_remote_calls=max_calls)