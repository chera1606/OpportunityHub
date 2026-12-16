from src.tools.deadline_checker import verify_deadline
from src.tools.eligibility_checker import check_student_eligibility

# ==========================================
# TEST 1: Deadline Verification Tool Tests
# ==========================================

def test_verify_deadline_future_date():
    """Test that a deadline in 2030 is correctly marked as ACTIVE."""
    result = verify_deadline("2030-01-01")
    assert result["is_expired"] is False
    assert result["status"] == "ACTIVE"
    assert result["days_remaining"] > 0

def test_verify_deadline_past_date():
    """Test that an old deadline in 2020 is correctly marked as EXPIRED."""
    result = verify_deadline("2020-01-01")
    assert result["is_expired"] is True
    assert result["status"] == "EXPIRED"
    assert result["days_remaining"] < 0

def test_verify_deadline_invalid_date():
    """Test that passing a messy date returns a clear error instead of crashing."""
    result = verify_deadline("next-friday")
    assert "error" in result

# ==========================================
# TEST 2: Eligibility Checker Tool Tests
# ==========================================

def test_eligibility_checker_passing_candidate():
    """Test when candidate meets both graduation year and skills."""
    result = check_student_eligibility(
        student_grad_year=2028,
        target_grad_years=[2027, 2028],
        student_skills=["Python", "SQL", "Git"],
        required_skills=["Python", "SQL"]
    )
    assert result["is_eligible"] is True
    assert result["status"] == "PASS"
    assert len(result["missing_skills"]) == 0

def test_eligibility_checker_missing_skills():
    """Test when candidate is missing a required skill (e.g. lacks SQL)."""
    result = check_student_eligibility(
        student_grad_year=2028,
        target_grad_years=[2027, 2028],
        student_skills=["Python", "Git"],  # Missing SQL!
        required_skills=["Python", "SQL"]
    )
    assert result["is_eligible"] is False
    assert result["status"] == "FAIL"
    assert "SQL" in result["missing_skills"]

def test_eligibility_checker_wrong_graduation_year():
    """Test when candidate has skills but graduates too late (e.g. 2031)."""
    result = check_student_eligibility(
        student_grad_year=2031,
        target_grad_years=[2027, 2028],
        student_skills=["Python", "SQL"],
        required_skills=["Python", "SQL"]
    )
    assert result["is_eligible"] is False
    assert result["grad_year_match"] is False