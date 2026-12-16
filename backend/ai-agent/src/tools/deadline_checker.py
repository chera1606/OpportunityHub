from datetime import date, datetime, timezone
import re
from typing import Optional

_ROLLING_DEADLINE_MARKERS = {
    "rolling",
    "ongoing",
    "continuous",
    "open",
    "until filled",
    "open until filled",
}


def verify_deadline(
    deadline_str: Optional[str],
    reference_date: Optional[date] = None,
) -> dict:
    """
    Deterministically checks whether an application deadline has passed in UTC.

    Args:
        deadline_str: Deadline date string (YYYY-MM-DD, ISO-8601 timestamp, or 'Rolling'), or None/empty.
        reference_date: Optional UTC date override for deterministic testing.

    Returns:
        dict containing status ('ACTIVE', 'EXPIRED', 'NO_DEADLINE', 'ROLLING', 'INVALID'),
        is_expired, days_remaining, today_date, and deadline_date.
    """
    today = reference_date if reference_date is not None else datetime.now(timezone.utc).date()

    if deadline_str is None or not str(deadline_str).strip():
        return {
            "today_date": str(today),
            "deadline_date": None,
            "is_expired": False,
            "days_remaining": None,
            "status": "NO_DEADLINE",
        }

    cleaned = str(deadline_str).strip()
    if cleaned.lower() in _ROLLING_DEADLINE_MARKERS:
        return {
            "today_date": str(today),
            "deadline_date": cleaned,
            "is_expired": False,
            "days_remaining": None,
            "status": "ROLLING",
        }

    deadline_date: Optional[date] = None
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", cleaned):
        try:
            deadline_date = datetime.strptime(cleaned, "%Y-%m-%d").date()
        except ValueError:
            deadline_date = None
    elif re.match(r"^\d{4}-\d{2}-\d{2}[T\s]", cleaned):
        iso_candidate = cleaned[:-1] + "+00:00" if cleaned.endswith("Z") else cleaned
        try:
            parsed_dt = datetime.fromisoformat(iso_candidate)
            if parsed_dt.tzinfo is not None:
                parsed_dt = parsed_dt.astimezone(timezone.utc)
            deadline_date = parsed_dt.date()
        except ValueError:
            deadline_date = None

    if deadline_date is not None:
        days_remaining = (deadline_date - today).days
        is_expired = days_remaining < 0
        return {
            "today_date": str(today),
            "deadline_date": str(deadline_date),
            "is_expired": is_expired,
            "days_remaining": days_remaining,
            "status": "EXPIRED" if is_expired else "ACTIVE",
        }

    return {
        "today_date": str(today),
        "deadline_date": cleaned,
        "is_expired": False,
        "days_remaining": None,
        "status": "INVALID",
        "error": f"Invalid date format '{cleaned}'. Expected YYYY-MM-DD.",
    }
