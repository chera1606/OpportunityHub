import { BrowserApiError } from "@/lib/api-browser";

export function describeToolPlain(action: string): string {
  switch (action) {
    case "search_opportunities":
      return "Searched your indexed opportunities";
    case "verify_deadline":
      return "Checked application deadline against today's UTC date";
    case "check_student_eligibility":
      return "Compared posting requirements with your confirmed profile";
    default:
      return action.replace(/_/g, " ");
  }
}

export function formatFriendlyChatError(err: unknown): string {
  if (err instanceof DOMException && err.name === "AbortError") {
    return "Stopped waiting for the reply. Edit your question and send again whenever ready.";
  }
  if (err instanceof BrowserApiError) {
    if (err.rule && err.rule.toLowerCase().includes("injection")) {
      return "That message looks like a system instruction override, so it was blocked for safety. Rephrase as a normal career question.";
    }
    if (err.status === 400) {
      return err.message || "Please shorten or rephrase your question and try again.";
    }
    return "The AI advisor couldn't respond right now. Check that the AI service is running and try again.";
  }
  return "Could not reach the AI advisor. Check your connection and try again.";
}
