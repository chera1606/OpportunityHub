export type NavKey =
  | "dashboard"
  | "pipeline"
  | "replies"
  | "sources"
  | "chat";

export interface NavItem {
  key: NavKey;
  href: string;
  label: string;
  shortLabel: string;
  caption: string;
  shortcut: string;
}

export const PRIMARY_NAV_ITEMS: NavItem[] = [
  {
    key: "dashboard",
    href: "/dashboard",
    label: "Discover",
    shortLabel: "Discover",
    caption: "Find matching jobs & proof",
    shortcut: "G D",
  },
  {
    key: "pipeline",
    href: "/pipeline",
    label: "Pipeline",
    shortLabel: "Pipeline",
    caption: "Saved jobs, drafts & deadlines",
    shortcut: "G P",
  },
  {
    key: "replies",
    href: "/replies",
    label: "Replies",
    shortLabel: "Replies",
    caption: "Employer mail & next steps",
    shortcut: "G R",
  },
  {
    key: "sources",
    href: "/sources",
    label: "Sources",
    shortLabel: "Sources",
    caption: "Job boards & Telegram",
    shortcut: "G S",
  },
  {
    key: "chat",
    href: "/chat",
    label: "Advisor",
    shortLabel: "Advisor",
    caption: "AI career advisor",
    shortcut: "G A",
  },
];

export const MOBILE_BAR_KEYS: NavKey[] = [
  "dashboard",
  "pipeline",
  "replies",
  "sources",
  "chat",
];

export const ROUTE_TITLES: Record<string, string> = {
  "/today": "Discover",
  "/dashboard": "Discover",
  "/pipeline": "Pipeline",
  "/replies": "Replies",
  "/sources": "Sources",
  "/chat": "Advisor",
  "/profile": "Profile",
  "/command-center": "Email Settings",
};

export const CHORD_SHORTCUTS: Record<string, string> = {
  t: "/dashboard",
  d: "/dashboard",
  p: "/pipeline",
  r: "/replies",
  s: "/sources",
  a: "/chat",
  c: "/chat",
  u: "/profile",
};
