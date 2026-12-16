from src.evals.evaluator import run_assessment_eval_suite


def main():
    print("======================================================================")
    print("OPPORTUNITYHUB LIVE AGENT EVALUATION BENCHMARK")
    print("======================================================================")

    summary = run_assessment_eval_suite()

    for report in summary.reports:
        status = "PASS" if report.passed else "FAIL"
        print(f"\n[{status}] {report.case_name}")
        print(f"  Trajectory Passed: {report.trajectory_passed} (called: {report.called_tools})")
        print(f"  Outcome Passed:    {report.outcome_passed}")
        print(f"  Details:           {report.details}")

    print("\n======================================================================")
    print(f"Total Cases:         {summary.total_cases}")
    print(f"Passed Cases:        {summary.passed_cases}")
    print(f"Trajectory Accuracy: {summary.trajectory_accuracy * 100:.1f}%")
    print(f"Outcome Accuracy:    {summary.outcome_accuracy * 100:.1f}%")
    print(f"Overall Pass Rate:   {summary.overall_pass_rate * 100:.1f}%")
    print("======================================================================")


if __name__ == "__main__":
    main()