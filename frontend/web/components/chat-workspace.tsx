"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { apiFetch } from "@/lib/api-browser";
import type { AgentExecutionTrace, ChatResponsePayload } from "@/lib/types/ai";
import { formatFriendlyChatError } from "@/components/chat/chat-helpers";
import { ChatMessageItem } from "@/components/chat/chat-message-item";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Drawer } from "@/components/ui/drawer";
import { InlineStatus } from "@/components/ui/inline-status";
import { Toast } from "@/components/ui/toast";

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
  timestamp: string;
  trace?: AgentExecutionTrace;
}

const MAX_MESSAGE_CHARS = 1500;
const STARTER_CATEGORIES = ["Deadlines", "Evidence & Fit", "Skill Strategy"];

let localMsgSeq = 0;
function nextMsgId(prefix: "u" | "a"): string {
  localMsgSeq += 1;
  return `${prefix}-${localMsgSeq}`;
}

function nowTimeLabel(): string {
  return new Date().toTimeString().slice(0, 5);
}

export function ChatWorkspace({
  initialSessions,
  starterPrompts = [
    "Which of my saved jobs close this week?",
    "Compare my confirmed CV experience with matching backend roles",
    "What one skill would make me eligible for more opportunities?",
  ],
  initialPrefillPrompt = "",
}: {
  initialSessions: ChatSessionSummary[];
  starterPrompts?: string[];
  initialPrefillPrompt?: string;
}) {
  const [sessions, setSessions] = useState<ChatSessionSummary[]>(initialSessions);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [selectedOldSessionNote, setSelectedOldSessionNote] = useState(false);
  const [messages, setMessages] = useState<ChatMessageEntry[]>([]);
  const [input, setInput] = useState(initialPrefillPrompt);
  const [sending, setSending] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ChatSessionSummary | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);
  const [mobileSessionsOpen, setMobileSessionsOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 4000);
    return () => clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 150)}px`;
  }, [input]);

  useEffect(() => {
    if (!sending) return;
    function onKey(e: KeyboardEvent | globalThis.KeyboardEvent) {
      if (e.key === "Escape") {
        abortRef.current?.abort();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sending]);

  function startNewChat() {
    setActiveSessionId(null);
    setMessages([]);
    setSelectedOldSessionNote(false);
    setErrorMsg(null);
    setMobileSessionsOpen(false);
  }

  function selectSession(sessionId: string) {
    if (sessionId === activeSessionId) {
      setMobileSessionsOpen(false);
      return;
    }
    setActiveSessionId(sessionId);
    setMessages([]);
    setSelectedOldSessionNote(true);
    setErrorMsg(null);
    setMobileSessionsOpen(false);
  }

  async function submitPrompt(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;
    if (trimmed.length > MAX_MESSAGE_CHARS) {
      setErrorMsg(`Please keep messages under ${MAX_MESSAGE_CHARS} characters.`);
      return;
    }

    setErrorMsg(null);
    setSelectedOldSessionNote(false);
    setSending(true);

    const ts = nowTimeLabel();
    setMessages((prev) => [
      ...prev,
      { id: nextMsgId("u"), role: "user", content: trimmed, timestamp: ts },
    ]);
    setInput("");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const data = await apiFetch<{
        session: ChatSessionSummary;
        chat: ChatResponsePayload;
      }>("/api/chat", {
        method: "POST",
        signal: controller.signal,
        body: JSON.stringify({
          ...(activeSessionId ? { sessionId: activeSessionId } : {}),
          message: trimmed,
        }),
      });

      setActiveSessionId(data.session.id);
      setSessions((prev) => {
        const remaining = prev.filter((s) => s.id !== data.session.id);
        return [data.session, ...remaining];
      });
      setMessages((prev) => [
        ...prev,
        {
          id: nextMsgId("a"),
          role: "assistant",
          content: data.chat.reply,
          timestamp: nowTimeLabel(),
          trace: data.chat.trace,
        },
      ]);
    } catch (err) {
      setErrorMsg(formatFriendlyChatError(err));
    } finally {
      abortRef.current = null;
      setSending(false);
    }
  }

  async function confirmDeleteSession() {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await apiFetch(`/api/chat/${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
      });
      setSessions((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      if (activeSessionId === deleteTarget.id) startNewChat();
      setDeleteTarget(null);
      setToastMsg("Deleted chat session.");
    } catch (err) {
      setErrorMsg(formatFriendlyChatError(err));
    } finally {
      setDeleting(false);
    }
  }

  function handleComposerKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void submitPrompt(input);
    }
  }

  function handleFormSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void submitPrompt(input);
  }

  const sessionRail = (
    <div className="space-y-3">
      <Button
        variant="primary"
        size="md"
        className="w-full"
        onClick={startNewChat}
      >
        + New conversation
      </Button>

      <div className="space-y-1">
        <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Recent sessions ({sessions.length})
        </p>

        {sessions.length === 0 ? (
          <p className="px-2 py-4 text-xs text-[var(--ink-muted)]">
            No conversations started yet.
          </p>
        ) : (
          <div className="space-y-1">
            {sessions.map((s) => {
              const active = s.id === activeSessionId;
              return (
                <div
                  key={s.id}
                  className={`group flex items-center justify-between gap-2 rounded-[8px] px-2.5 py-2 text-xs transition-colors ${
                    active
                      ? "bg-[var(--accent-soft)] text-[var(--accent)] font-medium"
                      : "text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectSession(s.id)}
                    className="min-w-0 flex-1 text-left focus-visible:outline-none"
                  >
                    <p className="truncate font-medium">{s.title}</p>
                    <p className="tabular-mono text-[10px] text-[var(--ink-muted)]">
                      {s.turnCount} {s.turnCount === 1 ? "turn" : "turns"}
                    </p>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete session ${s.title}`}
                    onClick={() => setDeleteTarget(s)}
                    className="rounded-[6px] px-1.5 py-1 text-[11px] text-[var(--ink-muted)] opacity-80 group-hover:opacity-100 hover:bg-[var(--surface)] hover:text-[var(--status-missing-fg)]"
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  const activeSession = sessions.find((s) => s.id === activeSessionId);
  const nearLimit = input.length >= MAX_MESSAGE_CHARS - 150;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-serif-display text-2xl sm:text-3xl leading-tight tracking-tight text-[var(--ink)]">
              AI Career Advisor
            </h1>
            <Badge tone="accent">CV &amp; Pipeline grounded</Badge>
          </div>
          <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
            Ask about eligibility blockers, closing deadlines, or next skill steps with transparent tool checks.
          </p>
        </div>

        <Button
          variant="secondary"
          className="lg:hidden min-h-[42px]"
          onClick={() => setMobileSessionsOpen(true)}
        >
          Sessions ({sessions.length})
        </Button>
      </header>

      <div className="grid gap-5 lg:grid-cols-[260px_1fr] items-start">
        <aside className="hidden lg:block rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-3.5">
          {sessionRail}
        </aside>

        {/* Studio Conversation Canvas */}
        <section className="min-w-0 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] flex flex-col h-[calc(100dvh-11rem)] min-h-[420px] lg:h-[calc(100vh-12rem)] overflow-hidden">
          {/* Active Thread Strip */}
          <div className="border-b border-[var(--border)] px-5 py-3 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[var(--ink)] truncate">
              {activeSession ? activeSession.title : "New conversation"}
            </span>
            {activeSession ? (
              <Badge mono>{activeSession.turnCount} turns</Badge>
            ) : (
              <span className="text-[var(--ink-muted)]">Tool-verified answers</span>
            )}
          </div>

          {/* Scrollable Messages */}
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
            {selectedOldSessionNote && messages.length === 0 ? (
              <InlineStatus
                variant="info"
                message="Earlier messages from previous visits aren't stored yet, so this view starts fresh. Any follow-up continues your session."
              />
            ) : null}

            {initialPrefillPrompt && messages.length === 0 && !activeSessionId ? (
              <InlineStatus
                variant="info"
                message="Your selected opportunity question is ready below — edit it or press Enter to ask."
              />
            ) : null}

            {messages.length === 0 ? (
              <div className="mx-auto max-w-2xl py-6 space-y-5">
                <div className="text-center space-y-2">
                  <span
                    aria-hidden="true"
                    className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                  >
                    <svg
                      className="h-5 w-5"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.75}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                    </svg>
                  </span>
                  <h2 className="text-base font-semibold text-[var(--ink)]">
                    What should we check first?
                  </h2>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    Answers cite only your confirmed profile, CV evidence, and indexed opportunities.
                  </p>
                </div>

                <div className="grid gap-3 grid-cols-1 md:grid-cols-3">
                  {starterPrompts.map((prompt, idx) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={sending}
                      onClick={() => void submitPrompt(prompt)}
                      className="flex flex-col justify-between gap-2 rounded-[12px] border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3.5 text-left hover:border-[var(--accent)] hover:bg-[var(--surface-muted)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    >
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                        {STARTER_CATEGORIES[idx] ?? "Advisor"}
                      </span>
                      <span className="text-xs font-medium leading-relaxed text-[var(--ink)]">
                        {prompt}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mx-auto max-w-[700px] space-y-4">
                {messages.map((msg) => (
                  <ChatMessageItem
                    key={msg.id}
                    role={msg.role}
                    content={msg.content}
                    timestamp={msg.timestamp}
                    trace={msg.trace}
                    onCopy={(text) => {
                      void navigator.clipboard?.writeText(text);
                      setToastMsg("Copied reply to clipboard.");
                    }}
                  />
                ))}
              </div>
            )}

            {sending ? (
              <div
                role="status"
                aria-live="polite"
                className="mx-auto max-w-[700px] rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-[var(--ink-secondary)]"
              >
                <span>Checking your profile, deadlines, and saved matches...</span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => abortRef.current?.abort()}
                >
                  Stop (Esc)
                </Button>
              </div>
            ) : null}
          </div>

          {/* Floating Composer Dock */}
          <div className="border-t border-[var(--border)] p-4">
            <div className="mx-auto max-w-[700px] space-y-2">
              {errorMsg ? <InlineStatus variant="error" message={errorMsg} /> : null}

              <form
                onSubmit={handleFormSubmit}
                className="rounded-[12px] border border-[var(--border-strong)] bg-[var(--canvas)] p-2.5 space-y-2 focus-within:ring-2 focus-within:ring-[var(--accent)]"
              >
                <textarea
                  ref={textareaRef}
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  disabled={sending}
                  aria-label="Ask the AI Career Advisor"
                  placeholder="Ask about matching roles, deadlines, or CV fit (Enter to send)..."
                  className="w-full resize-none bg-transparent px-1.5 py-1 text-base sm:text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
                />
                <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2">
                  <span
                    className={`tabular-mono text-[11px] ${
                      nearLimit
                        ? "font-medium text-[var(--status-confirm-fg)]"
                        : "text-[var(--ink-muted)]"
                    }`}
                  >
                    {input.length}/{MAX_MESSAGE_CHARS} · Shift+Enter for new line
                  </span>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={
                      sending ||
                      !input.trim() ||
                      input.trim().length > MAX_MESSAGE_CHARS
                    }
                  >
                    {sending ? "Sending..." : "Send"}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        </section>
      </div>

      <Drawer
        open={mobileSessionsOpen}
        onClose={() => setMobileSessionsOpen(false)}
        title="Conversations"
        subtitle="Select a session or start a new one"
      >
        {sessionRail}
      </Drawer>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete chat session?"
        description={
          deleteTarget
            ? `"${deleteTarget.title}" will be permanently removed from your session history.`
            : ""
        }
        confirmLabel="Delete session"
        busy={deleting}
        onConfirm={() => void confirmDeleteSession()}
        onCancel={() => setDeleteTarget(null)}
      />

      {toastMsg ? (
        <Toast message={toastMsg} onDismiss={() => setToastMsg(null)} />
      ) : null}
    </div>
  );
}
