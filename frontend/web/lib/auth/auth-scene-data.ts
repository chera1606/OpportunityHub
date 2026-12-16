export type SceneStatus = "MATCHED" | "NEEDS_CONFIRMATION" | "MISSING";

export interface SceneHighlight {
  id: string;
  phrase: string;
  badgeNumber: 1 | 2 | 3;
  status: SceneStatus;
  statusLabel: string;
  reason: string;
}

export const LOGIN_SCENE_POST: Array<{ text: string; highlightId?: string }> = [
  { text: "Fwd: Kora Cloud Labs — Summer Backend Intern\n" },
  { text: "API team (Python / SQLite), paid monthly stipend.\n" },
  { text: "Must be " },
  { text: "graduating 2027 or 2028", highlightId: "grad" },
  { text: " with projects.\n" },
  { text: "Confirm " },
  { text: "valid work authorization", highlightId: "auth" },
  { text: " in your region.\n" },
  { text: "Bonus: hands-on " },
  { text: "Docker & containers", highlightId: "docker" },
  { text: ".\n" },
  { text: "Send CV before May 18 — 6 days left." },
];

export const LOGIN_SCENE_HIGHLIGHTS: SceneHighlight[] = [
  {
    id: "grad",
    phrase: "graduating 2027 or 2028",
    badgeNumber: 1,
    status: "MATCHED",
    statusLabel: "Matched",
    reason: "Class of 2028 fits",
  },
  {
    id: "auth",
    phrase: "valid work authorization",
    badgeNumber: 2,
    status: "NEEDS_CONFIRMATION",
    statusLabel: "Needs confirmation",
    reason: "Work authorization",
  },
  {
    id: "docker",
    phrase: "Docker & containers",
    badgeNumber: 3,
    status: "MISSING",
    statusLabel: "Missing",
    reason: "Docker",
  },
];

export const SCENE_TIMINGS = {
  fontsFallbackMs: 1000,
  highlightDelaysMs: [600, 1200, 1800] as const,
  noteOffsetMs: 200,
  stampAfterLastNoteMs: 500,
  signupDebounceMs: 120,
} as const;

export function getNoteDelayMs(index: number): number {
  const base = SCENE_TIMINGS.highlightDelaysMs[index] ?? 600;
  return base + SCENE_TIMINGS.noteOffsetMs;
}

export function getStampDelayMs(): number {
  const lastHighlight =
    SCENE_TIMINGS.highlightDelaysMs[
      SCENE_TIMINGS.highlightDelaysMs.length - 1
    ] ?? 1800;
  return (
    lastHighlight +
    SCENE_TIMINGS.noteOffsetMs +
    SCENE_TIMINGS.stampAfterLastNoteMs
  );
}

export interface SignupCardState {
  candidate: string | null;
  targetRole: string | null;
  graduationYear: string | null;
  isReadyToMatch: boolean;
}

/**
 * Pure read-only mapper from sign-up form fields to the Profile Card sheet.
 * Never reads or reflects password fields.
 */
export function buildSignupCardState(
  name: string,
  targetRole: string,
  graduationYear: string
): SignupCardState {
  const c = name.trim() || null;
  const r = targetRole.trim() || null;
  const g = graduationYear.trim() || null;
  return {
    candidate: c,
    targetRole: r,
    graduationYear: g,
    isReadyToMatch: Boolean(c && r && g),
  };
}
