"use client";

import { useState, type FormEvent } from "react";
import { apiFetch, BrowserApiError } from "@/lib/api-browser";
import type { AgentExecutionTrace, ChatResponsePayload } from "@/lib/types/ai";
import { TraceViewer } from "@/components/trace-viewer";

export interface ChatSessionSummary {
  id: string;
  title: string;
  turnCount: number;
  updatedAt: string;
}

interface ChatMessageEntry {
  id: string;
  role: "user" | "assistant";
  content: string;
  turnNumber?: number;
  trace?: AgentExecutionTrace;
}

const STARTER_PROMPTS = [
  "Find active opportunities that match my profile",
  "Review my saved pipeline opportunities and eligibility blockers",
  "How does my confirmed CV experience align with backend roles?",
  "What if I also know Docker and Kubernetes?",
];

let localMessageCounter = 0;
function nextMessageId(prefix: "u" | "a"): string {
  localMessageCounter += 1;
  return `${prefix}-${localMessageCounter}`;
}

export function ChatWorkspace({
  initialSessions,
}: {
  initialSessions: ChatSessionSummary[];
}) {
  const [sessions, setSessions] = useState<ChatSessionSummary[]>(initialSessions);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageEntry[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function startNewChat() {
    setActiveSessionId(null);
    setMessages([]);
    setError(null);
  }

  function selectSession(sessionId: string) {
    if (sessionId === activeSessionId) {
      return;
    }
    setActiveSessionId(sessionId);
    setMessages([]);
    setError(null);
  }

  async function submitPrompt(promptText: string) {
    const trimmed = promptText.trim();
    if (!trimmed || sending) {
      return;
    }

    setError(null);
    setSending(true);
    const userMsgId = nextMessageId("u");
    setMessages((prev) => [
      ...prev,
      { id: userMsgId, role: "user", content: trimmed },
    ]);
    setInput("");

    try {
      const data = await apiFetch<{
        session: ChatSessionSummary;
        chat: ChatResponsePayload;
      }>("/api/chat", {
        method: "POST",
        body: JSON.stringify({
          ...(activeSessionId ? { sessionId: activeSessionId } : {}),
          message: trimmed,
        }),
      });

      setActiveSessionId(data.session.id);
      setSessions((prev) => {
        const remaining = prev.filter((item) => item.id !== data.session.id);
        return [data.session, ...remaining];
      });

      setMessages((prev) => [
        ...prev,
        {
          id: nextMessageId("a"),
          role: "assistant",
          content: data.chat.reply,
          turnNumber: data.chat.turn_number,
          trace: data.chat.trace,
        },
      ]);
    } catch (err) {
      setMessages((prev) => prev.filter((item) => item.id !== userMsgId));
      setInput(trimmed);
      if (err instanceof BrowserApiError) {
        setError(
          err.rule
            ? `Blocked by safety guardrail (${err.rule}): ${err.message}`
            : err.message
        );
      } else {
        setError("Failed to reach AI career chat.");
      }
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitPrompt(input);
  }

  async function handleDeleteSession(sessionId: string) {
    setDeletingId(sessionId);
    setError(null);
    try {
      await apiFetch(`/api/chat/${encodeURIComponent(sessionId)}`, {
        method: "DELETE",
      });
      setSessions((prev) => prev.filter((item) => item.id !== sessionId));
      if (activeSessionId === sessionId) {
        startNewChat();
      }
    } catch (err) {
      setError(
        err instanceof BrowserApiError
          ? err.message
          : "Could not delete chat session."
      );
    } finally {
      setDeletingId(null);
    }
  }

  const activeSession = sessions.find((item) => item.id === activeSessionId) ?? null;

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      <aside className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-4 h-fit">
        <button
          type="button"
          onClick={startNewChat}
          className="w-full rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          + New Chat
        </button>

        <div className="space-y-1.5">
          <p className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Saved Sessions ({sessions.length})
          </p>

          {sessions.length === 0 ? (
            <p className="px-1 py-2 text-xs text-slate-500">
              No chat sessions yet. Start a conversation on the right.
            </p>
          ) : (
            sessions.map((session) => {
              const isActive = session.id === activeSessionId;
              return (
                <div
                  key={session.id}
                  className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition ${
                    isActive
                      ? "bg-indigo-50 text-indigo-900 font-medium"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectSession(session.id)}
                    className="flex-1 text-left truncate"
                  >
                    <span className="block truncate">{session.title}</span>
                    <span className="text-[11px] text-slate-500">
                      {session.turnCount} {session.turnCount === 1 ? "turn" : "turns"}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === session.id}
                    onClick={() => handleDeleteSession(session.id)}
                    aria-label={`Delete session ${session.title}`}
                    className="shrink-0 rounded px-1.5 py-0.5 text-[11px] text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                  >
                    {deletingId === session.id ? "..." : "Del"}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>

      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm flex flex-col min-h-[540px]">
        <div className="border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">
              AI Career Advisor
            </h1>
            <p className="text-xs text-slate-600">
              {activeSession
                ? `Continuing session "${activeSession.title}" (${activeSession.turnCount} turns)`
                : "Multi-turn ReAct agent grounded in your confirmed CV evidence, saved pipeline, and indexed opportunities."}
            </p>
          </div>
        </div>

        <div className="flex-1 p-6 space-y-4 overflow-y-auto">
          {messages.length === 0 ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-600">
                {activeSession
                  ? "Session selected. Ask a follow-up question to continue this conversation."
                  : "Ask about matching opportunities, deadline status, or hypothetical skill upgrades:"}
              </p>
              <div className="flex flex-wrap gap-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={sending}
                    onClick={() => void submitPrompt(prompt)}
                    className="rounded-full border border-slate-300 bg-slate-50 px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div key={msg.id} className="space-y-2">
                <div
                  className={`rounded-xl px-4 py-3 text-sm ${
                    msg.role === "user"
                      ? "ml-auto max-w-xl bg-indigo-600 text-white"
                      : "mr-auto max-w-3xl border border-slate-200 bg-slate-50 text-slate-900"
                  }`}
                >
                  {msg.turnNumber !== undefined ? (
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-indigo-600">
                      Turn {msg.turnNumber}
                    </p>
                  ) : null}
                  <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                </div>

                {msg.trace ? (
                  <div className="max-w-3xl">
                    <TraceViewer
                      trace={msg.trace}
                      title="Turn Tool Execution Trace"
                    />
                  </div>
                ) : null}
              </div>
            ))
          )}

          {sending ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 max-w-xs">
              Thinking and running verification tools...
            </div>
          ) : null}
        </div>

        <div className="border-t border-slate-200 p-4 space-y-3">
          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700">
              {error}
            </div>
          ) : null}

          <form onSubmit={handleFormSubmit} className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
              placeholder="Ask about matching jobs, deadlines, or what-if skills..."
              className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-50"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {sending ? "Sending..." : "Send"}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
