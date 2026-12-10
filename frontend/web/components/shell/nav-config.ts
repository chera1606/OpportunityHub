export type NavKey = "dashboard" | "pipeline" | "sources" | "chat";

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

export const ROUTE_TITLES: Record<string, string> = {
  "/dashboard": "Discover",
  "/pipeline": "Pipeline",
  "/sources": "Sources",
  "/chat": "Advisor",
  "/profile": "Profile",
  "/command-center": "Email Settings",
};

export const CHORD_SHORTCUTS: Record<string, string> = {
  d: "/dashboard",
  p: "/pipeline",
  s: "/sources",
  a: "/chat",
  c: "/chat",
  u: "/profile",
};
