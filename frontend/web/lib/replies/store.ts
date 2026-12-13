import {
  QUIET_DAYS_THRESHOLD,
  type ApprovedReminder,
  type EmployerReply,
  type ProposedActionKind,
  type RepliesSetupState,
  type RepliesState,
  type ReviewStatus,
  type SavedApplicationOption,
} from "@/lib/replies/types";
import {
  DEMO_APPLICATIONS,
  buildDemoReplies,
  defaultForwardAddress,
} from "@/lib/replies/demo-data";

export const REPLIES_STORAGE_KEY = "oh:employer-replies";
export const REPLIES_EVENT = "oh:replies-change";

export function emptySetup(forwardAddress?: string): RepliesSetupState {
  return {
    completed: false,
    pasteEnabled: true,
    forwardEnabled: false,
    inboxLaterNoted: false,
    forwardAddress: forwardAddress ?? defaultForwardAddress(),
    notifyInHub: true,
    samplesDismissed: false,
  };
}

export function emptyState(forwardAddress?: string): RepliesState {
  return {
    setup: emptySetup(forwardAddress),
    applications: [],
    replies: [],
    reminders: [],
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
}

export function parseRepliesState(raw: unknown): RepliesState {
  const fallback = emptyState();
  if (!isObject(raw)) return fallback;
  const setupRaw = isObject(raw.setup) ? raw.setup : {};
  const setup: RepliesSetupState = {
    completed: setupRaw.completed === true,
    pasteEnabled: setupRaw.pasteEnabled !== false,
    forwardEnabled: setupRaw.forwardEnabled === true,
    inboxLaterNoted: setupRaw.inboxLaterNoted === true,
    forwardAddress:
      typeof setupRaw.forwardAddress === "string" && setupRaw.forwardAddress
        ? setupRaw.forwardAddress
        : fallback.setup.forwardAddress,
    notifyInHub: setupRaw.notifyInHub !== false,
    samplesDismissed: setupRaw.samplesDismissed === true,
  };
  return {
    setup,
    applications: Array.isArray(raw.applications)
      ? (raw.applications as SavedApplicationOption[])
      : [],
    replies: Array.isArray(raw.replies) ? (raw.replies as EmployerReply[]) : [],
    reminders: Array.isArray(raw.reminders)
      ? (raw.reminders as ApprovedReminder[])
      : [],
  };
}

const FALLBACK_STATE = emptyState();
let cachedRaw: string | null = null;
let cachedState: RepliesState | null = null;

export function readRepliesState(): RepliesState {
  if (typeof window === "undefined") return FALLBACK_STATE;
  try {
    const raw = window.localStorage.getItem(REPLIES_STORAGE_KEY);
    if (raw === null) return FALLBACK_STATE;
    if (raw === cachedRaw && cachedState) return cachedState;
    cachedRaw = raw;
    cachedState = parseRepliesState(JSON.parse(raw));
    return cachedState;
  } catch {
    return FALLBACK_STATE;
  }
}

export function writeRepliesState(next: RepliesState): void {
  if (typeof window === "undefined") return;
  const raw = JSON.stringify(next);
  window.localStorage.setItem(REPLIES_STORAGE_KEY, raw);
  cachedRaw = raw;
  cachedState = next;
  window.dispatchEvent(new Event(REPLIES_EVENT));
}

export function subscribeReplies(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", onChange);
  window.addEventListener(REPLIES_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(REPLIES_EVENT, onChange);
  };
}

export function completeSetup(
  current: RepliesState,
  patch: Partial<RepliesSetupState>
): RepliesState {
  const setup: RepliesSetupState = {
    ...current.setup,
    ...patch,
    completed: true,
    pasteEnabled: true,
  };
  const shouldSeed =
    current.replies.length === 0 && current.applications.length === 0;
  return {
    ...current,
    setup,
    applications: shouldSeed ? DEMO_APPLICATIONS : current.applications,
    replies: shouldSeed ? buildDemoReplies() : current.replies,
  };
}

export function daysSince(iso: string, nowMs: number): number {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return 0;
  return Math.floor((nowMs - then) / (1000 * 60 * 60 * 24));
}

export function unreadReplyCount(state: RepliesState): number {
  if (!state.setup.notifyInHub) return 0;
  return state.replies.filter(
    (r) => !r.notificationSeen && r.reviewStatus !== "dismissed"
  ).length;
}

export function needsYouCount(state: RepliesState): number {
  return state.replies.filter(
    (r) =>
      r.reviewStatus === "unread" || r.reviewStatus === "needs_review"
  ).length;
}

export interface QuietApplication {
  application: SavedApplicationOption;
  lastActivityAt: string;
  quietDays: number;
}

export function quietApplications(
  state: RepliesState,
  nowMs: number
): QuietApplication[] {
  return state.applications
    .filter((app) => {
      const stage = app.outcomeStage;
      return stage !== "Rejected" && stage !== "Offer";
    })
    .map((app) => {
      const related = state.replies.filter(
        (r) => r.matchedApplicationId === app.id && r.reviewStatus !== "dismissed"
      );
      const lastReply = related
        .slice()
        .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))[0];
      const lastActivityAt = lastReply?.receivedAt ?? app.appliedAt ?? app.id;
      const quietDays = daysSince(lastActivityAt, nowMs);
      return { application: app, lastActivityAt, quietDays };
    })
    .filter((row) => row.quietDays >= QUIET_DAYS_THRESHOLD)
    .sort((a, b) => b.quietDays - a.quietDays);
}

export function repliesForApplication(
  state: RepliesState,
  applicationId: string
): EmployerReply[] {
  return state.replies
    .filter((r) => r.matchedApplicationId === applicationId)
    .sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));
}

export function markReplySeen(state: RepliesState, replyId: string): RepliesState {
  return {
    ...state,
    replies: state.replies.map((r) =>
      r.id === replyId ? { ...r, notificationSeen: true } : r
    ),
  };
}

export function updateReply(
  state: RepliesState,
  replyId: string,
  patch: Partial<EmployerReply>
): RepliesState {
  return {
    ...state,
    replies: state.replies.map((r) => (r.id === replyId ? { ...r, ...patch } : r)),
  };
}

export function addReply(
  state: RepliesState,
  reply: EmployerReply,
  application?: SavedApplicationOption
): RepliesState {
  const applications = application
    ? [
        application,
        ...state.applications.filter((a) => a.id !== application.id),
      ]
    : state.applications;
  return {
    ...state,
    applications,
    replies: [reply, ...state.replies.filter((r) => r.id !== reply.id)],
  };
}

export function applyApprovedActions(
  state: RepliesState,
  reply: EmployerReply,
  kinds: ProposedActionKind[],
  nowIso: string
): RepliesState {
  let next = updateReply(state, reply.id, {
    reviewStatus: "approved" as ReviewStatus,
    approvedActionKinds: kinds,
    notificationSeen: true,
  });

  const statusAction = reply.proposedActions.find(
    (a) => a.kind === "update_status" && kinds.includes("update_status")
  );
  if (statusAction?.outcomeStage && reply.matchedApplicationId) {
    next = {
      ...next,
      applications: next.applications.map((app) =>
        app.id === reply.matchedApplicationId
          ? { ...app, outcomeStage: statusAction.outcomeStage ?? app.outcomeStage }
          : app
      ),
    };
  }

  const reminderAction = reply.proposedActions.find(
    (a) => a.kind === "set_reminder" && kinds.includes("set_reminder")
  );
  if (reminderAction) {
    const reminder: ApprovedReminder = {
      id: `rem-${reply.id}`,
      replyId: reply.id,
      applicationId: reply.matchedApplicationId,
      title: reminderAction.eventTitle || reminderAction.title,
      at: reminderAction.eventAt || nowIso,
      createdAt: nowIso,
    };
    next = {
      ...next,
      reminders: [
        reminder,
        ...next.reminders.filter((r) => r.id !== reminder.id),
      ],
    };
  }

  return next;
}

export function newReplyId(): string {
  return `reply-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
