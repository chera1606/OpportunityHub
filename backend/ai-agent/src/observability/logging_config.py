from contextvars import ContextVar
from datetime import datetime, timezone
import json
import logging
import re

request_id_var: ContextVar[str] = ContextVar("request_id", default="-")

_SECRET_PATTERNS = [
    re.compile(r"Bearer\s+[A-Za-z0-9._-]+", re.IGNORECASE),
    re.compile(r"AIza[0-9A-Za-z\-_]{20,}"),
    re.compile(r"(X-Internal-Service-Token['\"]?\s*[:=]\s*['\"]?)([^\s'\",}]+)", re.IGNORECASE),
]


def scrub_secrets(text: str) -> str:
    """Redacts Bearer tokens, Gemini API keys, and service tokens from log lines."""
    cleaned = text
    cleaned = _SECRET_PATTERNS[0].sub("Bearer [REDACTED]", cleaned)
    cleaned = _SECRET_PATTERNS[1].sub("[REDACTED_GEMINI_KEY]", cleaned)
    cleaned = _SECRET_PATTERNS[2].sub(r"\1[REDACTED]", cleaned)
    return cleaned


class JsonLogFormatter(logging.Formatter):
    """Formats log records as single-line JSON with UTC timestamp and request_id."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, object] = {
            "ts": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "request_id": request_id_var.get(),
            "msg": scrub_secrets(record.getMessage()),
        }
        if record.exc_info:
            payload["exc"] = scrub_secrets(self.formatException(record.exc_info))
        return json.dumps(payload, ensure_ascii=False)


def configure_logging(level: int = logging.INFO) -> None:
    """Configures root logger with JsonLogFormatter once."""
    root = logging.getLogger()
    if any(isinstance(getattr(h, "formatter", None), JsonLogFormatter) for h in root.handlers):
        return
    handler = logging.StreamHandler()
    handler.setFormatter(JsonLogFormatter())
    root.handlers = [handler]
    root.setLevel(level)
