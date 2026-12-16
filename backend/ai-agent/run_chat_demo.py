from src.memory.session_store import SessionStore
from src.schemas.chat import ChatRequest
from src.schemas.profile import CandidateProfile
from src.services.chat_service import handle_chat_turn


def main():
    print("======================================================================")
    print("OPPORTUNITYHUB MULTI-TURN CONVERSATIONAL MEMORY DEMO")
    print("======================================================================")

    session_id = "amanuel-session-01"
    store = SessionStore(max_turns=5)

    amanuel = CandidateProfile(
        name="Amanuel",
        graduation_year=2027,
        education_level="Undergraduate",
        skills=["Python", "Linux"],
    )

    turns = [
        ChatRequest(
            session_id=session_id,
            candidate=amanuel,
            message="Search for top cloud or cybersecurity opportunities that match my background and check if I am eligible.",
        ),
        ChatRequest(
            session_id=session_id,
            message="If I learn Docker, Kubernetes, and Terraform next month, would I qualify for the AWS Cloud Infrastructure & DevOps Internship?",
        ),
        ChatRequest(
            session_id=session_id,
            message="Between the roles we just discussed, which one allows remote work?",
        ),
    ]

    for req in turns:
        print(f"\n[USER] {req.message}")
        res = handle_chat_turn(req, store=store)
        print(f"[TURN {res.turn_number} | MEMORY MESSAGES: {res.history_length} | TOOLS CALLED: {len(res.trace.steps)}]")
        for step in res.trace.steps:
            print(f"  - Tool: {step.action}({step.tool_input})")
        print(f"[AGENT]\n{res.reply}")
        print("-" * 70)


if __name__ == "__main__":
    main()