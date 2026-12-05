from datetime import date, datetime, timezone
import re
from typing import Optional


def verify_deadline(
    deadline_str: Optional[str],
    reference_date: Optional[date] = None,
) -> dict:
    """
    Deterministically checks whether an application deadline has passed in UTC.

    Args:
        deadline_str: Deadline date string (YYYY-MM-DD or ISO prefix), or None/empty.
        reference_date: Optional UTC date override for deterministic testing.

    Returns:
        dict containing status ('ACTIVE', 'EXPIRED', 'NO_DEADLINE', 'INVALID'),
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
    date_part = cleaned[:10] if re.match(r"^\d{4}-\d{2}-\d{2}(?:[T\s].*)?$", cleaned) else cleaned

    try:
        deadline_date = datetime.strptime(date_part, "%Y-%m-%d").date()
        days_remaining = (deadline_date - today).days
        is_expired = days_remaining < 0

        return {
            "today_date": str(today),
            "deadline_date": str(deadline_date),
            "is_expired": is_expired,
            "days_remaining": days_remaining,
            "status": "EXPIRED" if is_expired else "ACTIVE",
        }
    except ValueError:
        return {
            "today_date": str(today),
            "deadline_date": cleaned,
            "is_expired": False,
            "days_remaining": None,
            "status": "INVALID",
            "error": f"Invalid date format '{cleaned}'. Expected YYYY-MM-DD.",
        }
