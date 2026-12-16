/**
 * Clears browser-side state that is not scoped by userId (sessionStorage flags
 * and legacy/unscoped localStorage keys) whenever a user signs in, registers,
 * or signs out. Preserves theme preference (`oh:theme`) and per-user
 * onboarding keys (`oh:onboarding:v1:<userId>`).
 */

const UNSCOPED_LOCAL_KEYS = [
  "oh:employer-replies",
  "oh:first-run-guide:dismissed",
  "oh:first-visit-animatic:seen",
  "oh:today-first-visit",
];

export function clearCrossUserClientState(): void {
  if (typeof window === "undefined") return;

  try {
    window.sessionStorage.clear();
  } catch {
    // ignore storage errors
  }

  try {
    for (const key of UNSCOPED_LOCAL_KEYS) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}
