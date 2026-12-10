export type NavKey = "today" | "dashboard" | "pipeline" | "sources" | "chat";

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
    key: "today",
    href: "/today",
    label: "Today",
    shortLabel: "Today",
    caption: "Daily briefing & next step",
    shortcut: "G T",
  },
  {
    key: "dashboard",
    href: "/dashboard",
    label: "Discover",
    shortLabel: "Discover",
    caption: "Matched roles & eligibility",
    shortcut: "G D",
  },
  {
    key: "pipeline",
    href: "/pipeline",
    label: "Pipeline",
    shortLabel: "Pipeline",
    caption: "Prep drafts & deadlines",
    shortcut: "G P",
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
  "today",
  "dashboard",
  "pipeline",
  "chat",
];

export const ROUTE_TITLES: Record<string, string> = {
  "/today": "Today",
  "/dashboard": "Discover",
  "/pipeline": "Pipeline",
  "/sources": "Sources",
  "/chat": "Advisor",
  "/profile": "Profile",
  "/command-center": "Email Settings",
};

export const CHORD_SHORTCUTS: Record<string, string> = {
  t: "/today",
  d: "/dashboard",
  p: "/pipeline",
  s: "/sources",
  a: "/chat",
  c: "/chat",
  u: "/profile",
};
