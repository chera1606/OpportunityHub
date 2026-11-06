from datetime import datetime, date

def verify_deadline(deadline_str: str) -> dict:
    """
    Checks if an opportunity application deadline has passed or is still open.
    
    Args:
        deadline_str: The deadline date string in YYYY-MM-DD format.
        
    Returns:
        dict containing whether the deadline is expired, days remaining, and status message.
    """
    try:
        deadline_date = datetime.strptime(deadline_str, "%Y-%m-%d").date()
        today = date.today()
        
        days_remaining = (deadline_date - today).days
        is_expired = days_remaining < 0
        
        return {
            "today_date": str(today),
            "deadline_date": str(deadline_date),
            "is_expired": is_expired,
            "days_remaining": days_remaining,
            "status": "EXPIRED" if is_expired else "ACTIVE"
        }
    except ValueError:
        return {
            "error": f"Invalid date format '{deadline_str}'. Expected YYYY-MM-DD."
        }