export type VerdictStatus = "MATCHED" | "NEEDS_CONFIRMATION" | "MISSING";

export interface HighlightSpan {
  id: string;
  phrase: string;
  status: VerdictStatus;
  statusLabel: string;
  quote: string;
  explanation: string;
}

export interface VerdictSample {
  id: "job" | "scholarship" | "trap";
  tabLabel: string;
  sourceLabel: string;
  roleTitle: string;
  organization: string;
  /** Raw post segments in reading order; highlighted spans reference HighlightSpan.id */
  segments: Array<{ text: string; highlightId?: string }>;
  highlights: HighlightSpan[];
  verdict: {
    status: VerdictStatus;
    stamp: string;
    detail: string;
  };
}

export const VERDICT_SAMPLES: VerdictSample[] = [
  {
    id: "job",
    tabLabel: "Software internship",
    sourceLabel: "TELEGRAM · @TECH_OPPS",
    roleTitle: "Junior Backend & API Intern",
    organization: "Kora Cloud Labs (Remote)",
    segments: [
      { text: "Fwd: Kora Cloud Labs is opening 4 summer seats for backend interns.\n" },
      { text: "You will work with our API team on Python and PostgreSQL services.\n" },
      { text: "Open to students " },
      { text: "graduating in 2027 or 2028", highlightId: "grad" },
      { text: " with coursework or projects.\n" },
      { text: "Fully remote, async schedule, paid monthly stipend.\n" },
      { text: "Applicants must confirm " },
      { text: "valid work authorization in your country", highlightId: "auth" },
      { text: ".\n" },
      { text: "Nice to have: hands-on " },
      { text: "Docker and container orchestration", highlightId: "docker" },
      { text: ".\n" },
      { text: "Send CV and short project note before May 18 — 6 days left." },
    ],
    highlights: [
      {
        id: "grad",
        phrase: "graduating in 2027 or 2028",
        status: "MATCHED",
        statusLabel: "Matched",
        quote: "“graduating in 2027 or 2028”",
        explanation: "Class of 2028 fits your verified profile.",
      },
      {
        id: "auth",
        phrase: "valid work authorization in your country",
        status: "NEEDS_CONFIRMATION",
        statusLabel: "Needs your confirmation",
        quote: "“valid work authorization in your country”",
        explanation: "Confirm your work eligibility before applying.",
      },
      {
        id: "docker",
        phrase: "Docker and container orchestration",
        status: "MISSING",
        statusLabel: "Missing",
        quote: "“Docker and container orchestration”",
        explanation: "Not in your profile (listed as nice to have).",
      },
    ],
    verdict: {
      status: "MATCHED",
      stamp: "Eligible · closes in 6 days",
      detail: "Core criteria match. Confirm work authorization to apply.",
    },
  },
  {
    id: "scholarship",
    tabLabel: "Scholarship",
    sourceLabel: "SCHOLARSHIP BOARD",
    roleTitle: "East Africa STEM Undergraduate Fellowship",
    organization: "Meridian Academic Trust",
    segments: [
      { text: "Circular #204: Meridian Academic Trust annual STEM fellowship.\n" },
      { text: "Covers tuition stipend and a 10-week summer research placement.\n" },
      { text: "Open to " },
      { text: "2nd or 3rd year BSc Computer Science students", highlightId: "year" },
      { text: ".\n" },
      { text: "Candidates must hold a " },
      { text: "minimum GPA of 3.4 out of 4.0", highlightId: "gpa" },
      { text: ".\n" },
      { text: "Selection committee reviews transcripts and project portfolios.\n" },
      { text: "Every applicant must attach one " },
      { text: "signed academic recommendation letter", highlightId: "letter" },
      { text: ".\n" },
      { text: "Portal closes June 2 at 17:00 EAT." },
    ],
    highlights: [
      {
        id: "year",
        phrase: "2nd or 3rd year BSc Computer Science students",
        status: "MATCHED",
        statusLabel: "Matched",
        quote: "“2nd or 3rd year BSc Computer Science students”",
        explanation: "Your degree and year match the posting.",
      },
      {
        id: "gpa",
        phrase: "minimum GPA of 3.4 out of 4.0",
        status: "MATCHED",
        statusLabel: "Matched",
        quote: "“minimum GPA of 3.4 out of 4.0”",
        explanation: "Your confirmed GPA (3.68) meets the cutoff.",
      },
      {
        id: "letter",
        phrase: "signed academic recommendation letter",
        status: "NEEDS_CONFIRMATION",
        statusLabel: "Needs your confirmation",
        quote: "“signed academic recommendation letter”",
        explanation: "Confirm you can attach a reference letter before June 2.",
      },
    ],
    verdict: {
      status: "MATCHED",
      stamp: "Eligible · 1 item to confirm",
      detail: "Academic requirements verified; prepare recommendation letter.",
    },
  },
  {
    id: "trap",
    tabLabel: "Looks good, isn't",
    sourceLabel: "LINKEDIN POST",
    roleTitle: "Entry-Level Platform Engineer",
    organization: "Apex FinTech Corp",
    segments: [
      { text: "Excited to share an entry-level opening on our core platform team!\n" },
      { text: "Great opportunity for recent grads looking to grow fast.\n" },
      { text: "Day-to-day includes distributed queues and observability.\n" },
      { text: "Minimum requirements: " },
      { text: "5+ years of production Go experience", highlightId: "years" },
      { text: ".\n" },
      { text: "Compensation band $140k–$165k plus equity.\n" },
      { text: "Location & eligibility: " },
      { text: "US work authorization required (no sponsorship)", highlightId: "region" },
      { text: ".\n" },
      { text: "Rolling review — apply before Friday." },
    ],
    highlights: [
      {
        id: "years",
        phrase: "5+ years of production Go experience",
        status: "MISSING",
        statusLabel: "Missing",
        quote: "“5+ years of production Go experience”",
        explanation: "Title says entry-level, but fine print asks for 5+ years.",
      },
      {
        id: "region",
        phrase: "US work authorization required (no sponsorship)",
        status: "MISSING",
        statusLabel: "Missing",
        quote: "“US work authorization required (no sponsorship)”",
        explanation: "Restricted to US work authorization.",
      },
    ],
    verdict: {
      status: "MISSING",
      stamp: "Hidden · US work authorization required",
      detail: "Flagged and hidden by default. You can still view it anytime.",
    },
  },
];

export function getVerdictSample(id: VerdictSample["id"]): VerdictSample {
  return VERDICT_SAMPLES.find((s) => s.id === id) ?? VERDICT_SAMPLES[0];
}

export function getNextRevealCount(
  current: number,
  totalHighlights: number
): number {
  if (current >= totalHighlights + 1) {
    return totalHighlights + 1;
  }
  return current + 1;
}

export function getNavPrimaryAction(isSignedIn: boolean): {
  href: string;
  label: string;
} {
  return isSignedIn
    ? { href: "/dashboard", label: "Open dashboard" }
    : { href: "/login", label: "Get started" };
}

export interface ScatterFragment {
  id: string;
  source:
    | "TELEGRAM"
    | "LINKEDIN"
    | "EMAIL"
    | "WEBSITE"
    | "SCHOLARSHIP BOARD";
  snippet: string;
  /** Seeded scatter offsets in % and degrees */
  seedX: number;
  seedY: number;
  seedRotate: number;
  /** Target sorted row index (0..5) or null if merged behind */
  targetRow: number | null;
}

export interface SortedOpportunityRow {
  id: string;
  source: string;
  title: string;
  organization: string;
  deadline: string;
  status: VerdictStatus;
  statusLabel: string;
}

export const SCATTER_FRAGMENTS: ScatterFragment[] = [
  { id: "f1", source: "TELEGRAM", snippet: "Fwd: Summer backend intern?? deadline May 18", seedX: 4, seedY: 6, seedRotate: -5, targetRow: 0 },
  { id: "f2", source: "EMAIL", snippet: "Prof. Bekele: Meridian STEM fellowship circular", seedX: 52, seedY: 8, seedRotate: 4, targetRow: 2 },
  { id: "f3", source: "LINKEDIN", snippet: "Entry-level Platform Eng (5+ yrs, US only)", seedX: 16, seedY: 22, seedRotate: -3, targetRow: 5 },
  { id: "f4", source: "WEBSITE", snippet: "Looma Studio — Product Design Intern", seedX: 64, seedY: 26, seedRotate: 6, targetRow: 1 },
  { id: "f5", source: "SCHOLARSHIP BOARD", snippet: "Undergraduate Research Grant · June 14", seedX: 8, seedY: 42, seedRotate: 3, targetRow: 3 },
  { id: "f6", source: "TELEGRAM", snippet: "Data Analyst Graduate Trainee · closes May 29", seedX: 48, seedY: 44, seedRotate: -6, targetRow: 4 },
  { id: "f7", source: "EMAIL", snippet: "Re: Re: Internship link from career office", seedX: 28, seedY: 58, seedRotate: 5, targetRow: null },
  { id: "f8", source: "LINKEDIN", snippet: "Reposted: Cloud ops trainee (check location)", seedX: 70, seedY: 56, seedRotate: -4, targetRow: null },
  { id: "f9", source: "WEBSITE", snippet: "RemoteOK: Junior Frontend Apprenticeship", seedX: 6, seedY: 72, seedRotate: -2, targetRow: null },
  { id: "f10", source: "TELEGRAM", snippet: "Pinned message: 12 new tech roles this week", seedX: 42, seedY: 74, seedRotate: 4, targetRow: null },
  { id: "f11", source: "SCHOLARSHIP BOARD", snippet: "Updated PDF addendum for 2027 cohort", seedX: 68, seedY: 76, seedRotate: -5, targetRow: null },
  { id: "f12", source: "EMAIL", snippet: "Reminder: deadline extended by 48 hours", seedX: 20, seedY: 86, seedRotate: 2, targetRow: null },
  { id: "f13", source: "WEBSITE", snippet: "Arbeitnow: Python Intern (async)", seedX: 54, seedY: 88, seedRotate: -3, targetRow: null },
  { id: "f14", source: "TELEGRAM", snippet: "Anyone know if this requires work permit?", seedX: 12, seedY: 14, seedRotate: 5, targetRow: null },
];

export const SORTED_OPPORTUNITY_ROWS: SortedOpportunityRow[] = [
  {
    id: "r1",
    source: "TELEGRAM",
    title: "Junior Backend & API Intern",
    organization: "Kora Cloud Labs",
    deadline: "6d left",
    status: "MATCHED",
    statusLabel: "Matched",
  },
  {
    id: "r2",
    source: "WEBSITE",
    title: "Product Design Intern",
    organization: "Looma Studio",
    deadline: "9d left",
    status: "NEEDS_CONFIRMATION",
    statusLabel: "Confirm",
  },
  {
    id: "r3",
    source: "SCHOLARSHIP BOARD",
    title: "East Africa STEM Fellowship",
    organization: "Meridian Trust",
    deadline: "19d left",
    status: "MATCHED",
    statusLabel: "Matched",
  },
  {
    id: "r4",
    source: "SCHOLARSHIP BOARD",
    title: "Undergraduate Research Grant",
    organization: "Civic Science Fund",
    deadline: "27d left",
    status: "MATCHED",
    statusLabel: "Matched",
  },
  {
    id: "r5",
    source: "TELEGRAM",
    title: "Data Analyst Graduate Trainee",
    organization: "Solis Analytics",
    deadline: "31d left",
    status: "NEEDS_CONFIRMATION",
    statusLabel: "Confirm",
  },
  {
    id: "r6",
    source: "LINKEDIN",
    title: "Entry-Level Platform Engineer",
    organization: "Apex FinTech Corp",
    deadline: "Hidden",
    status: "MISSING",
    statusLabel: "US auth req.",
  },
];

/**
 * Maps a vertical scroll position within a pinned stage to a clamped [0, 1] progress.
 */
export function computeScrollProgress(
  viewportTopInStage: number,
  stageScrollableDistance: number
): number {
  if (stageScrollableDistance <= 0) return 1;
  const raw = viewportTopInStage / stageScrollableDistance;
  return Math.max(0, Math.min(1, raw));
}

export interface StoryBeat {
  id: string;
  letter: string;
  tag: string;
  title: string;
  body: string;
  more?: string;
  comingSoon?: boolean;
  panelTitle: string;
}

export const STORY_BEATS: StoryBeat[] = [
  {
    id: "eligibility",
    letter: "01",
    tag: "Am I eligible?",
    title: "Checked against your profile — with proof",
    body: "Every posting is checked requirement by requirement against your confirmed profile — with a clear verdict, never a guessed percentage.",
    more: "Hard requirements — graduation year, degree level, enrollment, work authorization — and skills are checked separately: Eligible / Potentially Eligible / Needs Review / Not Eligible. Each decision quotes the exact sentence that decided it.",
    panelTitle: "Eligibility checks",
  },
  {
    id: "sources",
    letter: "02",
    tag: "Where do jobs come from?",
    title: "Every source, collected in one hub",
    body: "Nine job boards built in — plus Telegram channels, RSS feeds, and any link or job text you paste.",
    more: "Remotive, RemoteOK, Himalayas, We Work Remotely and more. No more checking a dozen tabs every morning — everything lands in one hub, checked against your profile.",
    panelTitle: "Sources hub",
  },
  {
    id: "profile",
    letter: "03",
    tag: "How does it know me?",
    title: "Your CV becomes a verified profile",
    body: "Upload a CV, transcript or certificate — or link GitHub/LinkedIn. You confirm, edit or reject every extracted field yourself.",
    more: "AI extracts structured details with page numbers and evidence snippets. Nothing is invented — every answer the platform gives traces back to something you approved.",
    panelTitle: "Profile verification",
  },
  {
    id: "pipeline",
    letter: "04",
    tag: "Where did I apply?",
    title: "Every application tracked in one board",
    body: "Every saved opportunity moves through one honest board — discovered, ready, submitted, interview, offer.",
    more: "Deadlines, checklists and notes stay attached, so you always know what's pending, what's due soon, and where every application stands.",
    panelTitle: "Application pipeline",
  },
  {
    id: "apply",
    letter: "05",
    tag: "How do I apply?",
    title: "Paste the form — answers drafted for you",
    body: "Paste the real application link or the posting — every question gets a drafted answer from your verified profile.",
    more: "Works with Greenhouse, Lever, Workable, Ashby, Google Forms, Typeform and more. Items are marked ready, needs_input or human_action — you review each one; nothing submits itself.",
    panelTitle: "Prep packs",
  },
  {
    id: "replies",
    letter: "06",
    tag: "Did they reply?",
    title: "Employer replies, pulled into one inbox",
    body: "Connect your email read-only, or paste/forward a message — replies from jobs you applied to land on each application's timeline.",
    more: "Scam and fee red flags are marked, and the advisor drafts a response for you to approve — rejections, next steps, or interview invitations to schedule.",
    panelTitle: "Replies inbox",
  },
  {
    id: "advisor",
    letter: "07",
    tag: "What should I do next?",
    title: "An advisor that tells you what to fix",
    body: "Ask anything — deadlines, eligibility gaps, missing skills. It answers with its sources shown openly.",
    more: "It searches your collected opportunities and eligibility reports, and tells you what to improve, what's missing from your profile, what to learn next — and what companies in your field are actually asking for.",
    panelTitle: "Advisor",
  },
];

export const FAQ_ITEMS = [
  {
    question: "Is it free?",
    answer:
      "Yes. OpportunityHub is currently free to use while in active development. You can create an account, connect feeds, upload your CV, and run eligibility checks at no cost.",
  },
  {
    question: "Do you apply for me?",
    answer:
      "No. You stay in control at every step. OpportunityHub helps you check fit, organize deadlines, and prepare honest notes, and nothing is ever sent without you.",
  },
  {
    question: "Where do the jobs come from?",
    answer:
      "OpportunityHub pulls live listings from Remotive, Arbeitnow, The Muse, RemoteOK, and any custom RSS or Atom feeds you add. You can also paste any public job link or raw post text from Telegram or LinkedIn.",
  },
  {
    question: "Can it make mistakes?",
    answer:
      "Yes. Job posts can be ambiguous or incomplete, which is why every check quotes the exact sentence from the posting and asks you to confirm anything uncertain.",
  },
  {
    question: "What happens to my CV and data?",
    answer:
      "Your uploaded PDF or DOCX CV is stored privately for your account, and extracted details are shown as suggestions that you confirm or reject individually. Read more on our privacy page.",
    hasPrivacyLink: true,
  },
  {
    question: "Which countries does it cover?",
    answer:
      "Our built-in feeds include remote and international roles worldwide, and you can paste any local or regional posting from anywhere—with explicit checks for regional work-authorization rules.",
  },
];
