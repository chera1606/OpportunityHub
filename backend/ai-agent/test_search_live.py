import os
from pathlib import Path
from dotenv import load_dotenv

from src.tools.opportunity_search import search_opportunities

# Robustly find .env file whether run from repo root or backend/ai-agent/
current_dir = Path(__file__).resolve().parent
backend_env = current_dir / ".env"
root_env = current_dir.parent.parent / ".env"

if backend_env.exists():
    load_dotenv(dotenv_path=backend_env)
elif root_env.exists():
    load_dotenv(dotenv_path=root_env)
else:
    load_dotenv()

def main():
    print("======================================================================")
    print("LIVE SEMANTIC SEARCH TEST (gemini-embedding-001)")
    print("======================================================================")

    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        print("ERROR: GEMINI_API_KEY not found in environment or .env file.")
        print(f"Checked paths: {backend_env} and {root_env}")
        return

    test_queries = [
        "Sophomore passionate about neural networks, deep learning, and AI research",
        "Student looking for cloud infrastructure, Docker containers, and Kubernetes deployments",
        "Frontend developer skilled in building responsive web applications using React and TypeScript"
    ]

    for q in test_queries:
        print(f"\nQuery: \"{q}\"")
        result = search_opportunities(query=q, top_k=2)

        if "error" in result:
            print(f"Error: {result['error']}")
            continue

        matches = result.get("results", [])
        if not matches:
            print("No matching opportunities returned.")
            continue

        print(f"Top Matches ({len(matches)}):")
        for idx, match in enumerate(matches, 1):
            score = match["relevance_score"]
            title = match["title"]
            org = match["organization"]
            skills = ", ".join(match["mandatory_skills"])
            print(f"  {idx}. [{score:.4f}] {title} @ {org} (Skills: {skills})")

    print("\n======================================================================")
    print("Semantic search test completed.")
    print("======================================================================")

if __name__ == "__main__":
    main()
