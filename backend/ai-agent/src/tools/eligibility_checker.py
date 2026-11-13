def check_student_eligibility(
    student_grad_year: int,
    target_grad_years: list[int],
    student_skills: list[str],
    required_skills: list[str]
) -> dict:
    """
    Deterministically evaluates whether a student meets the graduation year 
    and mandatory technical skill requirements of an opportunity.
    
    Args:
        student_grad_year: The year the student graduates (e.g. 2028).
        target_grad_years: Allowed graduation years (e.g. [2027, 2028]).
        student_skills: Skills the student possesses (e.g. ["Python", "SQL"]).
        required_skills: Non-negotiable mandatory skills for the role.
        
    Returns:
        dict detailing matched criteria, missing skills, and final PASS/FAIL status.
    """
    # 1. Normalize skills for case-insensitive matching (e.g., "python" == "Python")
    student_skills_lower = {s.strip().lower() for s in student_skills}
    required_skills_lower = {s.strip().lower() for s in required_skills}
    
    # 2. Check Graduation Year
    grad_year_match = (len(target_grad_years) == 0) or (student_grad_year in target_grad_years)
    
    # 3. Check Mandatory Skills
    matched_skills = [s for s in required_skills if s.strip().lower() in student_skills_lower]
    missing_skills = [s for s in required_skills if s.strip().lower() not in student_skills_lower]
    
    # 4. Determine overall status
    is_eligible = grad_year_match and (len(missing_skills) == 0)
    
    return {
        "grad_year_checked": student_grad_year,
        "grad_year_match": grad_year_match,
        "matched_skills": matched_skills,
        "missing_skills": missing_skills,
        "is_eligible": is_eligible,
        "status": "PASS" if is_eligible else "FAIL"
    }