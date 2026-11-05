# Git Workflow & Standards — OpportunityHub

**Policy:** Branch-based development with Conventional Commits  
**Target Repository:** `https://github.com/chera1606/OpportunityHub.git`  

---

## 1. Branching Strategy

Our repository uses a simple, professional, short-lived branch model:

* **`main`**: Production-ready, reviewed, and tested code. Direct commits to `main` are strictly prohibited.
* **Task Branches**: Created from `main`, dedicated to a single logical feature, doc, or fix.

### Branch Naming Conventions:
Use lowercase kebab-case prefixed with the category of change:

| Prefix | Description | Example |
| :--- | :--- | :--- |
| `docs/` | Documentation additions or updates | `docs/project-setup`, `docs/ai-agent-design` |
| `feat/` | New functional capability or feature | `feat/gemini-pydantic-extractor`, `feat/react-agent-loop` |
| `fix/` | Bug fixes or logic corrections | `fix/timezone-date-parser` |
| `test/` | Adding or refactoring test suites | `test/eligibility-rule-cases` |
| `chore/` | Tooling, dependencies, or repo config | `chore/python-virtualenv` |

---

## 2. Conventional Commit Guidelines

Every commit must represent **one coherent logical change**. Messages follow the [Conventional Commits](https://www.conventionalcommits.org/) specification:

```text
<type>(<optional scope>): <short description in present tense>

[optional body explaining motivation / context]
```

### Commit Types:
* `feat`: A new feature or tool for the agent
* `fix`: A bug fix
* `docs`: Documentation only changes
* `test`: Adding or updating unit tests
* `refactor`: Code change that neither fixes a bug nor adds a feature
* `chore`: Maintenance tasks (e.g., updating dependencies or `.gitignore`)

### Good Examples:
* `docs: add comprehensive system architecture and AI agent specification`
* `feat(agent): implement ReAct loop with Gemini tool calling`
* `test(tools): add unit tests for deadline expiration logic`
* `fix(schemas): enforce ISO-8601 date validation in opportunity schema`

---

## 3. Step-by-Step Developer Workflow

Follow these exact steps for every task:

```powershell
# 1. Ensure local main is synchronized
git switch main
git pull origin main

# 2. Create and switch to your feature branch
git switch -c feat/my-new-task

# 3. Implement your changes and verify locally
# (Run tests, inspect code)

# 4. Inspect your Git status and review the diff
git status
git diff

# 5. Stage only the intended files
git add path/to/file.py

# 6. Commit with a meaningful conventional message
git commit -m "feat(scope): short description"

# 7. Push branch to GitHub
git push -u origin feat/my-new-task

# 8. Open a Pull Request on GitHub, review your diff, and merge!
```

---

## 4. Safety Guardrails

1. **Never Commit Secrets:** `.env` files, API keys (e.g., Gemini API keys), personal CVs, and local test data must be kept in `.gitignore`.
2. **Review Diffs Before Staging:** Always run `git diff` before `git commit` to avoid accidental whitespace or unintended file edits.
3. **No Force Pushing on `main`:** `git push --force` is strictly forbidden on shared branches.

