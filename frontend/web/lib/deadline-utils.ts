export type DeadlineUrgency = "overdue" | "urgent" | "upcoming" | "none";

export interface DeadlineSummary {
  urgency: DeadlineUrgency;
  daysLeft: number | null;
  label: string;
  sortTimestamp: number;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Pure date helper shared by Server Components and Client UI.
 * Keeping it free of Prisma/database imports lets browser code compute
 * countdown labels deterministically using a server-provided timestamp (`nowMs`).
 */
export function getDeadlineSummary(
  deadline: string | null,
  status: string,
  nowMs: number
): DeadlineSummary {
  if (!deadline || !deadline.trim()) {
    return {
      urgency: "none",
      daysLeft: null,
      label: "No deadline",
      sortTimestamp: Number.MAX_SAFE_INTEGER,
    };
  }

  const parsedMs = Date.parse(deadline.trim());
  if (Number.isNaN(parsedMs)) {
    return {
      urgency: "none",
      daysLeft: null,
      label: deadline.trim(),
      sortTimestamp: Number.MAX_SAFE_INTEGER - 1,
    };
  }

  const daysLeft = Math.ceil((parsedMs - nowMs) / MS_PER_DAY);

  if (status === "Submitted") {
    return {
      urgency: "upcoming",
      daysLeft,
      label: `Submitted (${deadline.trim()})`,
      sortTimestamp: parsedMs,
    };
  }

  if (daysLeft < 0) {
    const overdueDays = Math.abs(daysLeft);
    return {
      urgency: "overdue",
      daysLeft,
      label:
        overdueDays === 1 ? "Overdue by 1 day" : `Overdue by ${overdueDays} days`,
      sortTimestamp: parsedMs,
    };
  }

  if (daysLeft === 0) {
    return {
      urgency: "urgent",
      daysLeft: 0,
      label: "Due today",
      sortTimestamp: parsedMs,
    };
  }

  if (daysLeft <= 7) {
    return {
      urgency: "urgent",
      daysLeft,
      label: daysLeft === 1 ? "1 day left" : `${daysLeft} days left`,
      sortTimestamp: parsedMs,
    };
  }

  return {
    urgency: "upcoming",
    daysLeft,
    label: `${daysLeft} days left`,
    sortTimestamp: parsedMs,
  };
}

export function countUrgentDeadlines(
  items: Array<{ status: string; deadline: string | null }>,
  nowMs: number
): number {
  let count = 0;
  for (const item of items) {
    const summary = getDeadlineSummary(item.deadline, item.status, nowMs);
    if (summary.urgency === "urgent" || summary.urgency === "overdue") {
      count += 1;
    }
  }
  return count;
}

export function formatDateDisplay(value: string | null | undefined): string {
  if (!value || !value.trim()) {
    return "No deadline";
  }
  const trimmed = value.trim();
  const parsedMs = Date.parse(trimmed);
  if (Number.isNaN(parsedMs)) {
    return trimmed;
  }
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(parsedMs));
}
