import type { DeadlineUrgency } from "@/lib/deadline-utils";

export interface TodayDeadlineItem {
  id: string;
  title: string;
  organization: string;
  deadline: string;
  daysLeft: number | null;
  urgency: DeadlineUrgency;
  status: string;
}

export interface TodayMatchItem {
  opportunityId: string;
  title: string;
  organization: string;
  sourceName: string;
  fitScore: number;
  outcome: string;
}

export interface NextBestAction {
  id:
    | "complete_profile"
    | "review_cv"
    | "enable_sources"
    | "urgent_deadline"
    | "find_matches"
    | "submit_ready"
    | "explore_matches";
  title: string;
  description: string;
  ctaLabel: string;
  href: string;
}

export interface SetupJourneyStep {
  id: "profile" | "sources" | "discover" | "pipeline";
  chapter: string;
  title: string;
  description: string;
  done: boolean;
  href: string;
  ctaLabel: string;
}

export interface TodayBriefingInput {
  hasCoreProfile: boolean;
  hasCvOrExperience: boolean;
  pendingCvCount: number;
  activeSourcesCount: number;
  matchesCount: number;
  savedCount: number;
  readyCount: number;
  urgentDeadlines: TodayDeadlineItem[];
}

export function selectNextBestAction(input: TodayBriefingInput): NextBestAction {
  if (!input.hasCoreProfile) {
    return {
      id: "complete_profile",
      title: "Tell us your target role and skills",
      description:
        "Add your target role and a few core skills so OpportunityHub can check eligibility accurately.",
      ctaLabel: "Complete profile",
      href: "/profile",
    };
  }

  if (input.pendingCvCount > 0) {
    return {
      id: "review_cv",
      title: `Review ${input.pendingCvCount} CV detail${input.pendingCvCount === 1 ? "" : "s"}`,
      description:
        "Confirm extracted facts from your uploaded CV so eligibility checks use verified evidence.",
      ctaLabel: "Review CV evidence",
      href: "/profile?tab=documents",
    };
  }

  if (input.activeSourcesCount === 0) {
    return {
      id: "enable_sources",
      title: "Turn on at least one opportunity source",
      description:
        "Enable built-in job boards or paste a Telegram channel to start gathering live postings.",
      ctaLabel: "Configure sources",
      href: "/sources",
    };
  }

  if (input.urgentDeadlines.length > 0) {
    const first = input.urgentDeadlines[0];
    return {
      id: "urgent_deadline",
      title:
        input.urgentDeadlines.length === 1
          ? `Finish "${first.title}" before it closes`
          : `${input.urgentDeadlines.length} saved deadlines close within 7 days`,
      description:
        first.daysLeft !== null && first.daysLeft <= 0
          ? "Due today — open your checklist and draft in Pipeline."
          : `Next up: ${first.title} at ${first.organization}.`,
      ctaLabel: "Open in Pipeline",
      href: `/pipeline?open=${encodeURIComponent(first.id)}`,
    };
  }

  if (input.matchesCount === 0) {
    return {
      id: "find_matches",
      title: "Run your first match scan",
      description:
        "Scan your active sources against your confirmed profile to see where you qualify.",
      ctaLabel: "Go to Discover",
      href: "/dashboard",
    };
  }

  if (input.readyCount > 0) {
    return {
      id: "submit_ready",
      title: `${input.readyCount} application${input.readyCount === 1 ? " is" : "s are"} ready to submit`,
      description:
        "Your checklist and draft are prepared — review final requirements and submit.",
      ctaLabel: "Review ready applications",
      href: "/pipeline?kpi=ready",
    };
  }

  return {
    id: "explore_matches",
    title: "Review your latest matched opportunities",
    description:
      "Inspect eligibility proof and save strong fits to your Pipeline.",
    ctaLabel: "Open Discover",
    href: "/dashboard",
  };
}

export function buildSetupJourneySteps(
  input: TodayBriefingInput
): SetupJourneyStep[] {
  return [
    {
      id: "profile",
      chapter: "1. You",
      title: "Add role, skills, or CV",
      description: "Give the eligibility engine your real background.",
      done: input.hasCoreProfile && (input.hasCvOrExperience || input.pendingCvCount === 0),
      href: "/profile",
      ctaLabel: "Edit profile",
    },
    {
      id: "sources",
      chapter: "2. Sources",
      title: "Enable boards or Telegram",
      description: "Choose where OpportunityHub watches for postings.",
      done: input.activeSourcesCount > 0,
      href: "/sources",
      ctaLabel: "Open sources",
    },
    {
      id: "discover",
      chapter: "3. Discover",
      title: "Find & verify matches",
      description: "See exact sentence proof behind every verdict.",
      done: input.matchesCount > 0,
      href: "/dashboard",
      ctaLabel: "Find matches",
    },
    {
      id: "pipeline",
      chapter: "4. Track",
      title: "Save one to Pipeline",
      description: "Build a checklist, tailored draft, and deadline tracker.",
      done: input.savedCount > 0,
      href: "/pipeline",
      ctaLabel: "Open pipeline",
    },
  ];
}
