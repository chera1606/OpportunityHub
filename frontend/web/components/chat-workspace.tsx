"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  useEventStream,
  type StreamStepItem,
  type StreamToolItem,
} from "@/hooks/use-event-stream";
import { apiFetch } from "@/lib/api-browser";
import type { PersistedChatMessageDto } from "@/lib/services/chat-service";
import type { AgentExecutionTrace } from "@/lib/types/ai";
import type { Citation } from "@/lib/types/stream";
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
  status?: "streaming" | "complete" | "stopped" | "error";
  steps?: StreamStepItem[];
  tools?: StreamToolItem[];
  citations?: Citation[];
  suggestions?: string[];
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

function formatIsoTimeLabel(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return nowTimeLabel();
  return parsed.toTimeString().slice(0, 5);
}

function persistedToMessageEntry(m: PersistedChatMessageDto): ChatMessageEntry {
  return {
    id: m.id,
    role: m.role,
    content: m.content,
    timestamp: formatIsoTimeLabel(m.createdAt),
    status: m.status,
    steps: m.steps,
    tools: m.tools,
    citations: m.citations,
    suggestions: m.suggestions,
    trace: m.trace,
  };
}

export function ChatWorkspace({
  initialSessions,
  initialSessionId = null,
  initialMessages = [],
  initialSavedOpportunityIds = [],
  starterPrompts = [
    "Which of my saved jobs close this week?",
    "Compare my confirmed CV experience with matching backend roles",
    "What one skill would make me eligible for more opportunities?",
  ],
  initialPrefillPrompt = "",
}: {
  initialSessions: ChatSessionSummary[];
  initialSessionId?: string | null;
  initialMessages?: PersistedChatMessageDto[];
  initialSavedOpportunityIds?: string[];
  starterPrompts?: string[];
  initialPrefillPrompt?: string;
}) {
  const [sessions, setSessions] = useState<ChatSessionSummary[]>(initialSessions);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(
    initialSessionId
  );
  const [loadingSession, setLoadingSession] = useState(false);
  const [messages, setMessages] = useState<ChatMessageEntry[]>(() =>
    initialMessages.map(persistedToMessageEntry)
  );
  const [input, setInput] = useState(initialPrefillPrompt);
  const [lastPromptSent, setLastPromptSent] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [savedIds, setSavedIds] = useState<Set<string>>(
    () => new Set(initialSavedOpportunityIds)
  );
  const [savingCitationKey, setSavingCitationKey] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ChatSessionSummary | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);
  const [mobileSessionsOpen, setMobileSessionsOpen] = useState(false);
  const [clientErrorMsg, setClientErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [keyboardViewportHeight, setKeyboardViewportHeight] = useState<
    number | null
  >(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const activeAssistantIdRef = useRef<string | null>(null);
  const sessionLoadSeqRef = useRef(0);

  const stream = useEventStream();
  const sending = stream.isStreaming;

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

  // Keep composer visible above mobile on-screen keyboards via visualViewport
  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return;
    const vv = window.visualViewport;
    function syncViewport() {
      if (window.innerWidth >= 1024) {
        setKeyboardViewportHeight(null);
        return;
      }
      const keyboardOpen = window.innerHeight - vv.height > 110;
      setKeyboardViewportHeight(keyboardOpen ? Math.round(vv.height) : null);
    }
    vv.addEventListener("resize", syncViewport);
    window.addEventListener("resize", syncViewport);
    return () => {
      vv.removeEventListener("resize", syncViewport);
      window.removeEventListener("resize", syncViewport);
    };
  }, []);

  // Esc key aborts active stream cleanly
  useEffect(() => {
    if (!sending) return;
    function onKey(e: globalThis.KeyboardEvent) {
      if (e.key === "Escape") {
        stream.stop();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sending, stream]);

  // Synchronize live stream state into the active streaming assistant row
  useEffect(() => {
    const targetId = activeAssistantIdRef.current;
    if (!targetId) return;

    const nextStatus: ChatMessageEntry["status"] =
      stream.status === "done"
        ? "complete"
        : stream.status === "stopped"
          ? "stopped"
          : stream.status === "error"
            ? "error"
            : "streaming";

    setMessages((prev) =>
      prev.map((m) =>
        m.id === targetId
          ? {
            ...m,
            content: stream.text || m.content,
            status: nextStatus,
            steps: stream.steps,
            tools: stream.tools,
            citations: stream.citations,
            suggestions: stream.suggestions,
            trace: stream.doneEvent?.trace ?? m.trace,
          }
          : m
      )
    );
  }, [
    stream.status,
    stream.text,
    stream.steps,
    stream.tools,
    stream.citations,
    stream.suggestions,
    stream.doneEvent,
  ]);

  // Smart scroll: follow new content ONLY while near bottom
  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 80;
    isNearBottomRef.current = nearBottom;
    setShowJumpToLatest(!nearBottom && messages.length > 0);
  }, [messages.length]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || !isNearBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, stream.text, stream.steps.length]);

  // Restore draft if pre-stream error occurred before any assistant tokens arrived
  const streamErrorBanner = useMemo(() => {
    if (clientErrorMsg) return clientErrorMsg;
    if (stream.status !== "error" || !stream.error) return null;
    if (stream.error.rule?.toLowerCase().includes("injection")) {
      return "That message looks like a system instruction override, so it was blocked for safety. Rephrase as a normal career question.";
    }
    return stream.error.message;
  }, [clientErrorMsg, stream.status, stream.error]);

  useEffect(() => {
    if (
      stream.status === "error" &&
      !stream.text &&
      lastPromptSent &&
      stream.error?.status &&
      stream.error.status >= 400
    ) {
      // Remove empty failed assistant shell and preserve user's draft in composer
      const targetId = activeAssistantIdRef.current;
      if (targetId) {
        setMessages((prev) => prev.filter((m) => m.id !== targetId));
        activeAssistantIdRef.current = null;
      }
      setInput((prev) => (prev.trim() ? prev : lastPromptSent));
    }

    if (stream.status === "done") {
      setLiveAnnouncement("Advisor finished replying.");
    } else if (stream.status === "stopped") {
      setLiveAnnouncement("Stopped generating reply.");
    } else if (stream.status === "error") {
      setLiveAnnouncement("Reply ended with an error.");
    }
  }, [stream.status, stream.text, stream.error, lastPromptSent]);

  const refreshSessionsList = useCallback(async () => {
    try {
      const res = await apiFetch<{ sessions: ChatSessionSummary[] }>("/api/chat", {
        method: "GET",
      });
      setSessions(res.sessions);
      if (!activeSessionId && res.sessions[0]) {
        setActiveSessionId(res.sessions[0].id);
        window.history.replaceState(
          null,
          "",
          `/chat?session=${encodeURIComponent(res.sessions[0].id)}`
        );
      }
    } catch {
      // Non-blocking refresh; existing rail stays usable
    }
  }, [activeSessionId]);

  function jumpToLatest() {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    isNearBottomRef.current = true;
    setShowJumpToLatest(false);
  }

  function startNewChat() {
    sessionLoadSeqRef.current += 1;
    stream.reset();
    activeAssistantIdRef.current = null;
    setActiveSessionId(null);
    setMessages([]);
    setLoadingSession(false);
    setClientErrorMsg(null);
    setMobileSessionsOpen(false);
    window.history.replaceState(null, "", "/chat");
  }

  async function selectSession(sessionId: string) {
    if (sessionId === activeSessionId) {
      setMobileSessionsOpen(false);
      return;
    }
    const seq = ++sessionLoadSeqRef.current;
    stream.reset();
    activeAssistantIdRef.current = null;
    setActiveSessionId(sessionId);
    setMessages([]);
    setLoadingSession(true);
    setClientErrorMsg(null);
    setMobileSessionsOpen(false);
    window.history.replaceState(
      null,
      "",
      `/chat?session=${encodeURIComponent(sessionId)}`
    );

    try {
      const data = await apiFetch<{
        session: ChatSessionSummary;
        messages: PersistedChatMessageDto[];
      }>(`/api/chat/${encodeURIComponent(sessionId)}`, {
        method: "GET",
      });
      if (seq !== sessionLoadSeqRef.current) return;
      setMessages(data.messages.map(persistedToMessageEntry));
    } catch (err) {
      if (seq !== sessionLoadSeqRef.current) return;
      setClientErrorMsg(formatFriendlyChatError(err));
    } finally {
      if (seq === sessionLoadSeqRef.current) {
        setLoadingSession(false);
      }
    }
  }

  async function submitPrompt(rawText: string, clearComposer = true) {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;
    if (trimmed.length > MAX_MESSAGE_CHARS) {
      setClientErrorMsg(`Please keep messages under ${MAX_MESSAGE_CHARS} characters.`);
      return;
    }

    setClientErrorMsg(null);
    setLoadingSession(false);
    setLastPromptSent(trimmed);
    setLiveAnnouncement("");
    isNearBottomRef.current = true;

    const ts = nowTimeLabel();
    const userMsgId = nextMsgId("u");
    const assistantMsgId = nextMsgId("a");
    activeAssistantIdRef.current = assistantMsgId;

    // Immediate <100ms feedback: add user turn + calm Working assistant row
    setMessages((prev) => [
      ...prev,
      { id: userMsgId, role: "user", content: trimmed, timestamp: ts },
      {
        id: assistantMsgId,
        role: "assistant",
        content: "",
        timestamp: ts,
        status: "streaming",
        steps: [],
        tools: [],
      },
    ]);

    if (clearComposer) {
      setInput("");
    }

    let completedDone = false;
    let streamedAnyToken = false;
    await stream.start({
      url: "/api/chat/stream",
      body: {
        ...(activeSessionId ? { sessionId: activeSessionId } : {}),
        message: trimmed,
      },
      onEvent: (ev) => {
        if (ev.type === "token" && ev.text.trim()) {
          streamedAnyToken = true;
        }
      },
      onDone: () => {
        completedDone = true;
        void refreshSessionsList();
      },
    });
    if (!completedDone && streamedAnyToken) {
      setTimeout(() => {
        void refreshSessionsList();
      }, 200);
    }
  }

  async function handleSaveCitation(citation: Citation) {
    const cKey = `${(citation.organization ?? "").toLowerCase()}::${citation.title.toLowerCase()}`;
    setSavingCitationKey(cKey);
    try {
      await apiFetch("/api/opportunities/saved", {
        method: "POST",
        body: JSON.stringify({
          title: citation.title,
          organization: citation.organization ?? "Not specified",
          opportunityId: citation.opportunityId ?? null,
          sourceUrl: citation.sourceUrl ?? null,
          sourceName: citation.sourceName ?? null,
          descriptionSummary: citation.snippet ?? null,
          status: "Discovered",
        }),
      });
      setSavedIds((prev) => {
        const next = new Set(prev);
        next.add(cKey);
        if (citation.opportunityId) next.add(citation.opportunityId);
        return next;
      });
      setToastMsg(`Saved "${citation.title}" to Launchpad.`);
    } catch (err) {
      setToastMsg(formatFriendlyChatError(err));
    } finally {
      setSavingCitationKey(null);
    }
  }

  async function confirmDeleteSession() {
    if (!deleteTarget) return;
    setDeleting(true);
    setClientErrorMsg(null);
    try {
      await apiFetch(`/api/chat/${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
      });
      setSessions((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      if (activeSessionId === deleteTarget.id) startNewChat();
      setDeleteTarget(null);
      setToastMsg("Deleted chat session.");
    } catch (err) {
      setClientErrorMsg(formatFriendlyChatError(err));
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
    <div className="space-y-4">
      <Button
        variant="primary"
        size="md"
        className="w-full min-h-[44px]"
        onClick={startNewChat}
      >
        + New conversation
      </Button>

      <div className="space-y-2">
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
                  className={`group flex items-center justify-between gap-2 rounded-[8px] px-2 py-1 text-xs transition-colors duration-150 ${active
                      ? "bg-[var(--accent-soft)] text-[var(--accent)] font-medium"
                      : "text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
                    }`}
                >
                  <button
                    type="button"
                    onClick={() => void selectSession(s.id)}
                    className="min-h-[44px] min-w-0 flex-1 text-left px-1 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[6px]"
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
                    className="min-h-[44px] min-w-[44px] lg:min-h-[36px] lg:min-w-[36px] inline-flex shrink-0 items-center justify-center rounded-[6px] text-sm text-[var(--ink-muted)] opacity-80 group-hover:opacity-100 hover:bg-[var(--surface)] hover:text-[var(--status-missing-fg)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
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
    <div
      style={
        keyboardViewportHeight !== null
          ? { height: `${Math.max(320, keyboardViewportHeight - 72)}px` }
          : undefined
      }
      className="flex flex-col gap-4 lg:gap-6 h-[calc(100dvh-56px-64px-32px-env(safe-area-inset-bottom))] sm:h-[calc(100dvh-56px-64px-48px-env(safe-area-inset-bottom))] lg:h-[calc(100dvh-56px-64px)] min-[1440px]:h-[calc(100dvh-56px-80px)] min-h-[420px]"
    >
      {/* Polite once-per-turn completion announcement */}
      <div className="sr-only" aria-live="polite" role="status">
        {liveAnnouncement}
      </div>

      <header className="shrink-0 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-serif-display text-2xl sm:text-3xl leading-tight tracking-tight text-[var(--ink)] text-balance">
              AI Career Advisor
            </h1>
            <Badge tone="accent">CV &amp; Pipeline grounded</Badge>
          </div>
          <p className="text-xs sm:text-sm text-[var(--ink-secondary)] text-pretty">
            Live tool-verified answers grounded in your profile evidence and saved pipeline.
          </p>
        </div>

        <Button
          variant="secondary"
          className="lg:hidden min-h-[44px] shrink-0"
          onClick={() => setMobileSessionsOpen(true)}
        >
          Sessions ({sessions.length})
        </Button>
      </header>

      <div className="flex-1 min-h-0 grid gap-6 lg:grid-cols-[280px_1fr]">
        <aside
          aria-label="Conversation sessions"
          className="hidden lg:flex lg:flex-col min-h-0 overflow-y-auto rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4"
        >
          {sessionRail}
        </aside>

        {/* Studio Conversation Canvas: only message list scrolls */}
        <section className="relative min-w-0 min-h-0 h-full rounded-[12px] border border-[var(--border)] bg-[var(--surface)] flex flex-col overflow-hidden">
          {/* Active Thread Strip */}
          <div className="shrink-0 border-b border-[var(--border)] px-4 sm:px-6 py-3 flex items-center justify-between gap-3 text-xs">
            <span className="font-semibold text-[var(--ink)] truncate">
              {activeSession ? activeSession.title : "New conversation"}
            </span>
            {activeSession ? (
              <Badge mono>{activeSession.turnCount} turns</Badge>
            ) : (
              <span className="text-[var(--ink-muted)] shrink-0">
                {sending ? "Streaming live..." : "Tool-verified answers"}
              </span>
            )}
          </div>

          {/* Scrollable Messages */}
          <div
            ref={scrollContainerRef}
            onScroll={handleScroll}
            aria-busy={sending}
            className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-6"
          >
            <div className="mx-auto w-full max-w-[720px] space-y-6">
              {loadingSession ? (
                <InlineStatus
                  variant="info"
                  message="Loading conversation history..."
                />
              ) : activeSessionId && messages.length === 0 ? (
                <InlineStatus
                  variant="info"
                  message="No earlier messages saved for this session. Any new message below will be saved automatically."
                />
              ) : null}

              {initialPrefillPrompt && messages.length === 0 && !activeSessionId ? (
                <InlineStatus
                  variant="info"
                  message="Your selected opportunity question is ready below — edit it or press Enter to ask."
                />
              ) : null}

              {messages.length === 0 ? (
                <div className="py-8 sm:py-12 text-center space-y-3">
                  <span
                    aria-hidden="true"
                    className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--accent-soft)] text-[var(--accent)]"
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
                  <h2 className="text-base font-semibold text-[var(--ink)] text-balance">
                    What should we check first?
                  </h2>
                  <p className="mx-auto max-w-md text-xs leading-relaxed text-[var(--ink-secondary)] text-pretty">
                    Answers cite only your confirmed profile, CV evidence, and indexed opportunities.
                  </p>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const isLastAssistant =
                    msg.role === "assistant" && idx === messages.length - 1;
                  const matchingUserTurn =
                    msg.role === "assistant" && idx > 0 && messages[idx - 1]?.role === "user"
                      ? messages[idx - 1].content
                      : lastPromptSent;

                  return (
                    <ChatMessageItem
                      key={msg.id}
                      role={msg.role}
                      content={msg.content}
                      timestamp={msg.timestamp}
                      status={msg.status}
                      steps={msg.steps}
                      tools={msg.tools}
                      citations={msg.citations}
                      suggestions={isLastAssistant ? msg.suggestions : []}
                      trace={msg.trace}
                      savedOpportunityIds={savedIds}
                      savingCitationKey={savingCitationKey}
                      onCopy={(text) => {
                        void navigator.clipboard?.writeText(text);
                        setToastMsg("Copied reply to clipboard.");
                      }}
                      onRegenerate={
                        !sending && matchingUserTurn
                          ? () => void submitPrompt(matchingUserTurn, false)
                          : undefined
                      }
                      onSaveCitation={(c) => void handleSaveCitation(c)}
                      onSelectSuggestion={(prompt) => void submitPrompt(prompt)}
                    />
                  );
                })
              )}
            </div>
          </div>

          {/* Starter Prompts above composer ONLY on empty chats */}
          {messages.length === 0 ? (
            <div className="shrink-0 px-4 sm:px-6 pb-3">
              <div className="mx-auto w-full max-w-[720px] grid gap-2 grid-cols-1 sm:grid-cols-3">
                {starterPrompts.map((prompt, idx) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={sending}
                    onClick={() => void submitPrompt(prompt)}
                    className="min-h-[44px] flex flex-col justify-between gap-1 rounded-[12px] border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3 text-left hover:border-[var(--accent)] hover:bg-[var(--surface-muted)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                      {STARTER_CATEGORIES[idx] ?? "Advisor"}
                    </span>
                    <span className="text-xs font-medium leading-snug text-[var(--ink)] line-clamp-2 wrap-anywhere">
                      {prompt}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Sticky Bottom Composer Dock inside column + Jump-to-latest pill anchored above it */}
          <div className="relative shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6 py-3 sm:py-4">
            {showJumpToLatest ? (
              <div className="pointer-events-none absolute -top-12 inset-x-0 flex justify-center z-10">
                <button
                  type="button"
                  onClick={jumpToLatest}
                  className="pointer-events-auto min-h-[44px] sm:min-h-[36px] rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-1.5 text-xs font-medium text-[var(--ink)] shadow-[var(--shadow-overlay)] hover:border-[var(--accent)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  Jump to latest ↓
                </button>
              </div>
            ) : null}

            <div className="mx-auto w-full max-w-[720px] space-y-2">
              {streamErrorBanner ? (
                <InlineStatus
                  variant="error"
                  message={streamErrorBanner}
                  actionLabel={
                    lastPromptSent && !sending ? "Retry" : undefined
                  }
                  onAction={
                    lastPromptSent && !sending
                      ? () => void submitPrompt(lastPromptSent, false)
                      : undefined
                  }
                />
              ) : null}

              <form
                onSubmit={handleFormSubmit}
                className="rounded-[12px] border border-[var(--border-strong)] bg-[var(--canvas)] p-3 space-y-2 focus-within:ring-2 focus-within:ring-[var(--accent)]"
              >
                <textarea
                  ref={textareaRef}
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  aria-label="Ask the AI Career Advisor"
                  placeholder="Ask about matching roles, deadlines, or CV fit (Enter to send)..."
                  className="w-full resize-none bg-transparent px-1 py-1 text-base sm:text-sm leading-[1.5] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2">
                  <span
                    className={`tabular-mono text-[11px] ${nearLimit
                      ? "font-medium text-[var(--status-confirm-fg)]"
                      : "text-[var(--ink-muted)]"
                      }`}
                  >
                    {input.length}/{MAX_MESSAGE_CHARS} · Shift+Enter for new line
                  </span>

                  {sending ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => stream.stop()}
                      className="min-h-[44px] px-4"
                    >
                      Stop (Esc)
                    </Button>
                  ) : (
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      disabled={!input.trim() || input.trim().length > MAX_MESSAGE_CHARS}
                      className="min-h-[44px] px-4"
                    >
                      Send
                    </Button>
                  )}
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
