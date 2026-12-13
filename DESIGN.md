---
name: OpportunityHub
description: AI career platform for students — warm paper canvas, forest-green accent, serif display type.
colors:
  canvas: "#faf8f5"
  surface: "#ffffff"
  surface-muted: "#f3f0ea"
  surface-subtle: "#eae6dd"
  ink: "#18181b"
  ink-secondary: "#4a4a52"
  ink-muted: "#595962"
  border: "#e4e0d8"
  border-strong: "#cbc5b9"
  accent: "#166534"
  accent-hover: "#14532d"
  accent-fg: "#ffffff"
  accent-soft: "#eef6f0"
  marker-sweep: "rgba(22, 101, 52, 0.28)"
  grid-hairline: "rgba(24, 24, 27, 0.06)"
  ink-panel: "#0f4223"
  ink-panel-fg: "#faf8f5"
  status-matched-bg: "#ecf7f0"
  status-matched-fg: "#166534"
  status-matched-border: "#b8dfc4"
  status-confirm-bg: "#fef8e7"
  status-confirm-fg: "#8a5000"
  status-confirm-border: "#f3d796"
  status-missing-bg: "#fdf1f1"
  status-missing-fg: "#991b1b"
  status-missing-border: "#f3c4c4"
  status-expired-bg: "#f1efe9"
  status-expired-fg: "#57534e"
  status-expired-border: "#d6d3cb"
  status-closing-bg: "#fdf3ea"
  status-closing-fg: "#9a3412"
  status-closing-border: "#f3c8a4"
typography:
  display:
    fontFamily: "Instrument Serif, Georgia, serif"
    fontSize: "clamp(44px, 5.4vw, 76px)"
    fontWeight: 400
    lineHeight: 0.98
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Instrument Serif, Georgia, serif"
    fontSize: "clamp(32px, 4vw, 52px)"
    fontWeight: 400
    lineHeight: 1.05
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Instrument Serif, Georgia, serif"
    fontSize: "24px-30px (text-2xl sm:text-3xl)"
    fontWeight: 400
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Geist Sans, Noto Sans Ethiopic, Nyala, Abyssinica SIL, Arial, sans-serif"
    fontSize: "14px-16px (text-sm/text-base)"
    fontWeight: 400
    lineHeight: 1.5
  label-mono:
    fontFamily: "Geist Mono, monospace"
    fontSize: "10px-12px"
    fontWeight: 600
    letterSpacing: "0.08em"
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  base: "16px"
  lg: "24px"
  xl: "32px"
  xxl: "48px"
  xxxl: "64px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-fg}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    size: "text-xs, min touch height 44px on mobile"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "16px (CardSection)"
  status-pill:
    backgroundColor: "{colors.status-matched-bg}"
    textColor: "{colors.status-matched-fg}"
    rounded: "{rounded.sm}"
    padding: "2px 8px"
  input:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "8px 12px"
---

# Design System: OpportunityHub

## Overview

**Creative North Star: "The Field Guide"**

OpportunityHub looks like a well-kept naturalist's notebook crossed with a modern SaaS tool: a warm paper canvas (`#faf8f5`), ink-dark text, hairline rules, and a single deep-forest green used sparingly for the things that matter — the primary action, verified matches, and the current location in the journey. Serif display type (Instrument Serif) gives pages a literary, considered voice; everything else is quiet, functional sans and mono for labels, counts, and dates.

The system is deliberately flat and document-like. Depth comes from tonal layering (canvas → surface → surface-muted) and 1px borders, not shadows. Status is communicated through a five-hue semantic palette (matched / needs-confirmation / missing / expired / closing-soon) that reads like colored margin notes in a guidebook — always paired with an icon and a word, never color alone.

Dark mode is a first-class token swap under `.dark` / `[data-theme="dark"]`, not an afterthought. A Low-Data mode (`[data-low-data="true"]`) disables blur and animation for constrained connections — a real user need for the student audience.

**Key Characteristics:**
- Warm paper neutrals with one authoritative green accent
- Serif display + sans body + mono labels triad
- Flat surfaces, hairline borders, tonal layering
- Semantic status palette with icon + label redundancy
- Document-like density: small type (11–14px), generous whitespace, tabular numerals for data

## Colors

A warm, paper-like neutral system with a single deep green accent and a five-color semantic status vocabulary.

### Primary
- **Forest Accent** (`#166534`, hover `#14532d`, on-accent `#ffffff`, soft `#eef6f0`): primary buttons, active nav state, links, focus rings, eyebrows/kickers. The only chromatic action color.
- **Marker Sweep** (`rgba(22,101,52,0.28)`): hand-drawn highlight stroke behind key phrases (`.oh-marker`), like a marker drawn down a guidebook margin.

### Neutral
- **Paper Canvas** (`#faf8f5`): page background.
- **Surface** (`#ffffff`): cards, inputs-on-select, header bar.
- **Surface Muted** (`#f3f0ea`) / **Surface Subtle** (`#eae6dd`): inset wells, hover fills, segmented-control track, skeletons.
- **Ink** (`#18181b`): primary text. **Ink Secondary** (`#4a4a52`): supporting text. **Ink Muted** (`#595962`): metadata, placeholders.
- **Border** (`#e4e0d8`) / **Border Strong** (`#cbc5b9`): hairlines and emphasized edges.
- **Ink Panel** (`#0f4223` on `#faf8f5` text): deep-green feature panels (auth scene, hero demo) — the accent's dark inverse used as a "specimen card" surface.
- **Grid Hairline** (`rgba(24,24,27,0.06)`): 48px graph-paper grid on the landing hero.

### Status (semantic, always icon + label)
- **Matched** (`#ecf7f0` / `#166534` / `#b8dfc4`): eligible, verified, success.
- **Needs Confirmation** (`#fef8e7` / `#8a5000` / `#f3d796`): requires user input — amber.
- **Missing** (`#fdf1f1` / `#991b1b` / `#f3c4c4`): not eligible, destructive — red.
- **Expired** (`#f1efe9` / `#57534e` / `#d6d3cb`): dead/archived — neutral gray.
- **Closing Soon** (`#fdf3ea` / `#9a3412` / `#f3c8a4`): urgent deadlines, reminders — orange.

### Named Rules
**The One Accent Rule.** Forest green (`--accent`) is the only hue allowed to drive action. Status colors describe state; they never become buttons.

**The Token Rule.** All color comes from `var(--*)` tokens defined in `app/globals.css`. Hardcoded hex in components is drift (see Do's and Don'ts).

## Typography

**Display:** Instrument Serif (400, normal + italic) — literary headlines, page titles, hero.
**Body:** Geist Sans with fallbacks `Noto Sans Ethiopic, Nyala, Abyssinica SIL` for Ethiopic script coverage — deliberately inclusive for the student audience.
**Label/Mono:** Geist Mono with `tabular-nums` for counts, dates, deadlines, keyboard hints, and uppercase kickers.

### Hierarchy
- **Display** (Instrument Serif, `clamp(44px,5.4vw,76px)`, lh 0.98, tracking −0.03em): landing hero only.
- **Headline** (Instrument Serif, `clamp(32px,4vw,52px)`, lh 1.05, tracking −0.02em): landing section titles.
- **Title** (Instrument Serif, 24–30px): `PageHeader` h1s and auth headlines — every workspace page opens with one.
- **Body** (Geist Sans, 14–16px, lh ~1.5): descriptions, paragraphs, secondary text at `text-sm`/`text-xs`.
- **Label-Mono** (Geist Mono, 10–12px, weight 600, tracking 0.08em, uppercase): eyebrows, metadata, tabular data. Small type is the norm — density is a feature.

## Layout

- **App shell:** sticky top bar (h-14, `bg-surface/95` + `backdrop-blur-md`), horizontal primary nav on `md+`, fixed bottom tab bar on mobile (`md:hidden`, safe-area aware). Main content capped at `max-w-[1440px]`, padding `p-4 → sm:px-6 → lg:p-8 → min-[1440px]:p-10`.
- **Page rhythm:** `PageHeader` (serif title + description + actions, bottom border) → optional `Tabs` → content grid. Workspaces use `space-y-6` between sections.
- **Grids:** common patterns are `lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]` master-detail (Replies), `md:grid-cols-2/3` card grids, `grid-cols-12` on landing. Chat constrains reading width to `max-w-[720px]`.
- **Spacing:** 8px-based scale — only 4, 8, 12, 16, 24, 32, 48, 64 (`--space-*` tokens). Component padding clusters at 12–16px.
- **Breakpoints:** Tailwind defaults — `sm` 640, `md` 768, `lg` 1024; mobile-first with `min-h-[44px]` touch targets collapsing to ~30px on `sm+`.
- **Density:** compact and information-forward — `text-xs` is the workhorse (251 uses vs 85 `text-sm`).

## Elevation & Depth

**Mostly flat, with documented drift.** The system is tonal: canvas → surface → surface-muted layering plus 1px `--border` hairlines. Exactly one shadow token exists — `--shadow-overlay` (`0 12px 32px -8px rgba(24,24,27,0.12), 0 2px 6px -1px rgba(24,24,27,0.06)`; darker variant in dark mode) — reserved for drawers, popovers, and menus.

**Shadow Vocabulary**
- `var(--shadow-overlay)`: drawers, dropdown menus, command palette, bell/help popovers — the only sanctioned shadow.
- Drift (not sanctioned): `shadow-md`/`shadow-lg` in `save-bar.tsx` and `filter-bar.tsx`; hardcoded `shadow-[0_2px_8px_rgba(0,0,0,0.18)]` in `auth-scene-panel.tsx`; `shadow-[0_1px_3px...]` "polaroid" cards on the landing page.

**The Flat-First Rule.** New surfaces should not add shadows; separate with borders and tonal fills. If a floating layer needs depth, use `--shadow-overlay`.

## Shapes

- **Radius scale (documented):** `--radius-sm` 6px (pills, inputs, chips, small controls), `--radius-md` 8px (buttons, nav items, banners), `--radius-lg` 12px (cards, drawers, dialogs, empty states). Implemented as literal `rounded-[6px|8px|12px]` utilities.
- **Radius discipline:** all corner radii use the 6/8/12 scale via literal `rounded-[6px|8px|12px]` utilities; `rounded-full` reserved for avatars, dots, and pill indicators. The former `rounded-[4px]`/`[2px]`/`[3px]` drift was migrated to 6px — on micro elements (dots, kbd hints, skeleton bars) the difference is imperceptible, and 6px is the floor for any visible corner.
- **Borders:** 1px `--border` everywhere; `--border-strong` for floating panels (popovers, drawers). No borderless floating cards.
- **Signature forms:** `.oh-marker` highlight sweep (clipped polygon, 450ms ease), `.oh-stamp` (−2° rotated stamp), graph-paper hero grid, rotated "specimen" cards in auth/landing demos.

## Components

All primitives live in `frontend/web/components/ui/` and consume tokens via `var(--*)`. Focus-visible is consistently `ring-2 ring-[var(--accent)]`; disabled is `opacity-50`.

- **Button** (`button.tsx`): variants `primary` (accent fill), `secondary` (surface + border — the default), `ghost` (text-only hover fill), `danger` (missing-status colors). Sizes `sm` (px-3 py-1.5) / `md` (px-4 py-2, text-xs). `transition-colors duration-150`.
- **StatusPill** (`status-pill.tsx`): the signature component — 8 tokens (MATCHED, NEEDS_CONFIRMATION, MISSING, EXPIRED, CLOSING_SOON, OFFICIAL, COMMUNITY, UNVERIFIED) mapping to status colors, each with a hand-drawn 16px stroke icon. 11px medium text, 6px radius, 1px border.
- **Badge** (`badge.tsx`): neutral metadata chips — `neutral` (filled), `dashed` (unverified/sample), `accent` (approved/positive). 11px.
- **Card / CardSection** (`card.tsx`): 12px radius, border, white surface; sections pad 16px.
- **Section** (`section.tsx`): titled card block (text-base semibold h2 + helper text + optional action) used on Profile/Settings.
- **PageHeader** (`page-header.tsx`): serif h1 (24–30px) + ink-secondary description + eyebrow (mono uppercase accent) or back link + action slot; bottom border.
- **Tabs** (`tabs.tsx`): `underline` (accent bottom-border, used in Replies) and `segmented` (muted track, surface thumb) variants; full arrow-key roving tabindex.
- **FormField + inputs** (`form-field.tsx`): `UI_INPUT_CLASS`/`UI_TEXTAREA_CLASS`/`UI_SELECT_CLASS` — 6px radius, canvas or surface fill, 1px border, accent focus ring, 44px mobile / 36px desktop height, `text-base sm:text-sm` (prevents iOS zoom).
- **InlineStatus / Banner** (`inline-status.tsx`): tinted banner reusing status colors — info (muted neutral), warning (confirm), error (missing, `role="alert"`), success (matched). Optional action link/button.
- **Drawer** (`drawer.tsx`): right-side sheet, `max-w-xl`/`max-w-2xl`, overlay `bg-black/40`, `--shadow-overlay`, Esc-to-close, focus restore, safe-area footer.
- **ConfirmDialog** (`confirm-dialog.tsx`): centered `max-w-md` alertdialog, `bg-black/45` scrim, secondary cancel + primary/danger confirm.
- **EmptyState** (`empty-state.tsx`): centered 12px card, optional 40px icon well, title + description, up to two actions.
- **ListRow** (`list-row.tsx`): pipeline/replies list primitive — leading icon, title + status slot, meta line, trailing actions, optional below-fold content; selected = accent left border + muted fill.
- **Skeleton / SkeletonRow** (`skeleton.tsx`): `surface-muted` pulse blocks matching row geometry.
- **Chip** (`chip.tsx`): filter toggles — muted fill, accent border+ring when selected.
- **Toast** (`toast.tsx`), **Switch**, **SaveBar** (sticky bottom save bar), **LiveSteps**, **CommandPalette** (Ctrl+K jump-to palette): supporting primitives, same token discipline.

## Do's and Don'ts

### Do:
- **Do** use `var(--*)` tokens for every color, radius, and shadow — they are the only sanctioned vocabulary.
- **Do** pair every status color with its icon and label (StatusPill/InlineStatus already enforce this).
- **Do** use Instrument Serif only for display/title moments; keep UI chrome in Geist Sans at `text-xs`/`text-sm`.
- **Do** use `tabular-mono` for any number that updates or aligns (counts, deadlines, dates).
- **Do** respect the 8px spacing scale and the 6/8/12 radius steps for new components.
- **Do** provide `min-h-[44px]` touch targets on mobile and `focus-visible:ring-2 ring-[var(--accent)]` on every interactive element.
- **Do** honor `prefers-reduced-motion` and `[data-low-data]` — animation and blur are progressive enhancement, not requirement.

### Don't:
- **Don't** introduce new accent hues or gradients — forest green is the only action color; status colors describe state only.
- **Don't** add shadows to cards or page surfaces; depth is tonal layering + hairline borders, `--shadow-overlay` only for floating layers.
- **Don't** hardcode hex/rgba in components (drift exists in `auth-scene-panel.tsx`, `filter-bar.tsx`, landing polaroids — don't spread it).
- **Don't** use status colors decoratively or for emphasis unrelated to state.
- **Don't** use sans-serif for page titles or serif for body copy — the triad is deliberate.
- **Don't** shrink the type below `text-[10px]` or drop touch targets below 44px on mobile.
