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
import { PageHeader } from "@/components/ui/page-header";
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
  const [evidenceOpen, setEvidenceOpen] = useState(false);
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
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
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

  const renderSessionRail = (tone: "light" | "dark" = "light") => {
    const dark = tone === "dark";
    return (
      <div className="space-y-4">
        <Button
          variant="primary"
          size="md"
          className="w-full min-h-[44px] justify-start"
          onClick={startNewChat}
        >
          + New conversation
        </Button>

        <div className="space-y-2">
          <p
            className={`px-2 text-[11px] font-semibold uppercase tracking-wider ${
              dark ? "text-[var(--ink-panel-muted)]" : "text-[var(--ink-muted)]"
            }`}
          >
            Recent sessions ({sessions.length})
          </p>

          {sessions.length === 0 ? (
            <p
              className={`px-2 py-4 text-xs ${
                dark ? "text-[var(--ink-panel-muted)]" : "text-[var(--ink-muted)]"
              }`}
            >
              No conversations started yet.
            </p>
          ) : (
            <div className="space-y-1">
              {sessions.map((s) => {
                const active = s.id === activeSessionId;
                return (
                  <div
                    key={s.id}
                    className={`group flex items-center justify-between gap-2 rounded-[10px] border px-2 py-1 transition-colors duration-150 ${
                      dark
                        ? active
                          ? "border-[var(--border)] bg-[var(--surface)]"
                          : "border-transparent hover:border-[var(--ink-panel-frame)] hover:bg-[var(--ink-panel-frame)]"
                        : active
                          ? "border-[var(--status-matched-border)] bg-[var(--accent-soft)]"
                          : "border-transparent hover:border-[var(--border)] hover:bg-[var(--surface-muted)]"
                    }`}
                  >
                    <button
                      type="button"
                      aria-current={active ? "true" : undefined}
                      onClick={() => void selectSession(s.id)}
                      className="min-h-[44px] min-w-0 flex-1 rounded-[6px] px-1 py-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 shrink-0 rounded-[6px] ${
                            dark
                              ? active
                                ? "bg-[var(--accent)]"
                                : "bg-[var(--ink-panel-muted)]"
                              : active
                                ? "bg-[var(--accent)]"
                                : "bg-[var(--border-strong)]"
                          }`}
                        />
                        <span className="min-w-0">
                          <span
                            className={`block text-xs leading-snug ${
                              dark
                                ? active
                                  ? "font-semibold text-[var(--ink)]"
                                  : "font-medium text-[var(--ink-panel-fg)]"
                                : active
                                  ? "font-semibold text-[var(--accent)]"
                                  : "font-medium text-[var(--ink)]"
                            }`}
                          >
                            {s.title}
                          </span>
                          <span
                            className={`tabular-mono text-[10px] ${
                              dark
                                ? active
                                  ? "text-[var(--ink-muted)]"
                                  : "text-[var(--ink-panel-muted)]"
                                : "text-[var(--ink-muted)]"
                            }`}
                          >
                            {s.turnCount} {s.turnCount === 1 ? "turn" : "turns"}
                          </span>
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete session ${s.title}`}
                      onClick={() => setDeleteTarget(s)}
                      className={`min-h-[44px] min-w-[44px] shrink-0 inline-flex items-center justify-center rounded-[6px] text-sm opacity-80 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] lg:min-h-[36px] lg:min-w-[36px] ${
                        dark
                          ? "text-[var(--ink-panel-muted)] hover:bg-[var(--ink-panel-frame)] hover:text-[var(--status-missing-fg)]"
                          : "text-[var(--ink-muted)] hover:bg-[var(--surface)] hover:text-[var(--status-missing-fg)]"
                      }`}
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
  };

  const activeSession = sessions.find((s) => s.id === activeSessionId);
  const threadTurnCount =
    activeSession?.turnCount ??
    messages.filter((m) => m.role === "user").length;
  const threadCitationCount = messages.reduce(
    (total, m) => total + (m.citations?.length ?? 0),
    0
  );
  const savedOpportunityCount = initialSavedOpportunityIds.length;
  const nearLimit = input.length >= MAX_MESSAGE_CHARS - 150;

  return (
    <div
      style={
        keyboardViewportHeight !== null
          ? { height: `${Math.max(320, keyboardViewportHeight - 72)}px` }
          : undefined
      }
      className={`flex w-full min-w-0 min-h-0 flex-col gap-3 overflow-hidden ${
        keyboardViewportHeight !== null ? "shrink-0" : "flex-1 h-full"
      }`}
    >
      {/* Polite once-per-turn completion announcement */}
      <div className="sr-only" aria-live="polite" role="status">
        {liveAnnouncement}
      </div>

      <div className="px-3 pt-2 md:px-0 md:pt-0 shrink-0">
        <PageHeader
          title="Advisor"
          description="Grounded in your profile, CV, and saved pipeline."
          action={
            sessions.length > 0 ? (
              <Button
                variant="secondary"
                size="sm"
                className="lg:hidden min-h-[36px] shrink-0 px-3 text-xs"
                onClick={() => setMobileSessionsOpen(true)}
              >
                Sessions
              </Button>
            ) : null
          }
        />
      </div>

      <div
        className={`flex-1 min-h-0 min-w-0 grid gap-3 lg:gap-4 grid-cols-[minmax(0,1fr)] ${
          sessions.length > 0 ? "lg:grid-cols-[260px_minmax(0,1fr)]" : ""
        }`}
      >
        {sessions.length > 0 ? (
          <aside
            aria-label="Conversation sessions"
            className="hidden lg:flex lg:flex-col lg:self-start lg:max-h-full min-h-0 overflow-y-auto rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-3.5"
          >
            {renderSessionRail("light")}
          </aside>
        ) : null}

        {/* Studio Conversation Canvas: only message list scrolls */}
        <section className="relative w-full max-w-full min-w-0 min-h-0 h-full md:rounded-[12px] md:border border-[var(--border)] bg-[var(--surface)] flex flex-col overflow-hidden">
          {/* Active Thread Strip */}
          <div className="shrink-0 border-b border-[var(--border)] bg-[var(--canvas)] px-3 sm:px-6 py-2 sm:py-2.5 flex items-center justify-between gap-2 sm:gap-3 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <span className="font-semibold text-[var(--ink)] truncate">
                {activeSession ? activeSession.title : "New conversation"}
              </span>
              {activeSession ? (
                <Badge mono className="shrink-0">{activeSession.turnCount} turns</Badge>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
              <span className="hidden sm:inline text-[var(--ink-muted)]">
                {sending ? "Streaming live..." : "Tool-verified answers"}
              </span>
              <button
                type="button"
                aria-expanded={evidenceOpen}
                onClick={() => setEvidenceOpen((v) => !v)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[7px] border border-[var(--border)] bg-[var(--surface)] px-2.5 sm:px-3 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--ink-secondary)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                Evidence
                <span
                  aria-hidden="true"
                  className={`transition-transform duration-150 ${evidenceOpen ? "rotate-180" : ""}`}
                >
                  ▾
                </span>
              </button>
            </div>
          </div>

          {evidenceOpen ? (
            <div className="shrink-0 border-b border-[var(--ink-panel-frame)] bg-[var(--ink-panel)] px-4 py-4 text-[var(--ink-panel-fg)] sm:px-6">
              <div className="grid gap-5 sm:grid-cols-3">
                <div>
                  <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-panel-muted)]">
                    Grounding
                  </h3>
                  <dl className="mt-2 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-[var(--ink-panel-muted)]">Saved opportunities</dt>
                      <dd className="tabular-mono font-semibold">{savedOpportunityCount}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-[var(--ink-panel-muted)]">Conversations</dt>
                      <dd className="tabular-mono font-semibold">{sessions.length}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-[var(--ink-panel-muted)]">This thread</dt>
                      <dd className="tabular-mono font-semibold">
                        {threadTurnCount} {threadTurnCount === 1 ? "turn" : "turns"}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-[var(--ink-panel-muted)]">Citations shown</dt>
                      <dd className="tabular-mono font-semibold">{threadCitationCount}</dd>
                    </div>
                  </dl>
                </div>
                <div>
                  <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-panel-muted)]">
                    Evidence ledger
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-xs text-[var(--ink-panel-muted)]">
                    <li className="flex gap-2">
                      <span aria-hidden="true" className="text-[var(--ink-panel-matched)]">✓</span>
                      <span>Confirmed profile fields and CV evidence</span>
                    </li>
                    <li className="flex gap-2">
                      <span aria-hidden="true" className="text-[var(--ink-panel-matched)]">✓</span>
                      <span>Saved pipeline, statuses, and deadlines</span>
                    </li>
                    <li className="flex gap-2">
                      <span aria-hidden="true" className="tabular-mono font-semibold text-[var(--ink-panel-fg)]">
                        {threadCitationCount}
                      </span>
                      <span>Indexed opportunity citations this thread</span>
                    </li>
                  </ul>
                </div>
                <div>
                  <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-panel-muted)]">
                    Control
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--ink-panel-muted)]">
                    The advisor proposes; you approve. Nothing is sent or changed automatically.
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          {/* Scrollable Messages */}
          <div
            ref={scrollContainerRef}
            onScroll={handleScroll}
            aria-busy={sending}
            className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden bg-[var(--canvas)] px-3 sm:px-6 py-4 sm:py-6"
          >
            <div className="mx-auto flex min-h-full w-full min-w-0 max-w-[760px] flex-col gap-6">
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
                <div className="my-auto py-6 text-center space-y-3">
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

              {messages.length === 0 ? (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {starterPrompts.map((prompt, idx) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={sending}
                      onClick={() => void submitPrompt(prompt)}
                      className="min-h-[44px] flex flex-col justify-between gap-1.5 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-3 text-left transition-colors duration-150 hover:border-[var(--accent)] hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    >
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                        {STARTER_CATEGORIES[idx] ?? "Advisor"}
                      </span>
                      <span className="text-xs font-medium leading-snug text-[var(--ink)] wrap-anywhere">
                        {prompt}
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          {/* Sticky Bottom Composer Dock inside column + Jump-to-latest pill anchored above it */}
          <div className="relative shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-3 sm:px-6 py-2 sm:py-3">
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

            <div className="mx-auto w-full min-w-0 max-w-[760px] space-y-1.5">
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
                className="flex items-end gap-2 rounded-[14px] border border-[var(--border-strong)] bg-[var(--canvas)] px-3 py-1.5 focus-within:ring-2 focus-within:ring-[var(--accent)]"
              >
                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  aria-label="Ask the AI Career Advisor"
                  placeholder="Ask about matching roles, deadlines, or CV fit..."
                  className="min-h-[34px] max-h-[140px] flex-1 resize-none overflow-y-auto bg-transparent py-1.5 text-base sm:text-sm leading-[1.45] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
                />
                <div className="flex shrink-0 items-center gap-2 pb-0.5">
                  {input.length > 0 ? (
                    <span
                      className={`tabular-mono text-[10px] ${
                        nearLimit
                          ? "font-medium text-[var(--status-confirm-fg)]"
                          : "text-[var(--ink-muted)]"
                      }`}
                    >
                      {input.length}/{MAX_MESSAGE_CHARS}
                    </span>
                  ) : null}

                  {sending ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => stream.stop()}
                      className="min-h-[34px] px-3 text-xs"
                    >
                      Stop
                    </Button>
                  ) : (
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      disabled={!input.trim() || input.trim().length > MAX_MESSAGE_CHARS}
                      className="min-h-[34px] px-3.5 text-xs"
                    >
                      Send
                    </Button>
                  )}
                </div>
              </form>

              <div
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-1 text-[11px] text-[var(--ink-muted)]"
                aria-label="Advisor context"
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-[6px] bg-[var(--accent)]" />
                  <span className="hidden sm:inline">Grounded ·</span>
                  <span className="tabular-mono">{savedOpportunityCount} saved</span>
                  <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
                  <span className="tabular-mono">
                    {threadTurnCount} {threadTurnCount === 1 ? "turn" : "turns"}
                  </span>
                  <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
                  <span className="tabular-mono">{threadCitationCount} citations</span>
                </span>
                <span className="hidden sm:inline text-[10.5px]">
                  Enter to send · Shift+Enter for new line
                </span>
              </div>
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
        {renderSessionRail()}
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
