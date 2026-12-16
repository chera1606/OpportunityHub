import { useEffect, type RefObject } from "react";
import type { DashboardOpportunityItem } from "@/components/dashboard/types";

export type DashboardKeyAction =
  | "search"
  | "shortcuts"
  | "prev"
  | "next"
  | "save"
  | "open-original"
  | "none";

/**
 * Pure classification of a keydown for the dashboard keyboard layer.
 * Kept DOM-free so it can be unit-tested in the node vitest environment.
 */
export function resolveDashboardKeyAction({
  key,
  defaultPrevented = false,
  inEditable = false,
  modalOpen = false,
  arrowNavAllowed = false,
  onInteractiveControl = false,
}: {
  key: string;
  defaultPrevented?: boolean;
  inEditable?: boolean;
  modalOpen?: boolean;
  /** ArrowUp/ArrowDown only navigate when focus is on body or inside the listbox. */
  arrowNavAllowed?: boolean;
  /** True when the event target is a button/link — Enter must not open the original. */
  onInteractiveControl?: boolean;
}): DashboardKeyAction {
  if (defaultPrevented || modalOpen) return "none";

  if (key === "/" && !inEditable) return "search";
  if (key === "?" && !inEditable) return "shortcuts";

  if (inEditable) return "none";

  if (key === "j" || (key === "ArrowDown" && arrowNavAllowed)) return "next";
  if (key === "k" || (key === "ArrowUp" && arrowNavAllowed)) return "prev";
  if (key === "s") return "save";
  if (key === "Enter") return onInteractiveControl ? "none" : "open-original";
  return "none";
}

function isEditableTarget(target: HTMLElement | null): boolean {
  const tag = target?.tagName?.toLowerCase();
  return (
    tag === "input" ||
    tag === "textarea" ||
    tag === "select" ||
    Boolean(target?.isContentEditable)
  );
}

function isOnInteractiveControl(target: HTMLElement | null): boolean {
  return Boolean(
    target?.closest('button, a, [role="button"], [role="option"]')
  );
}

function isModalOpen(): boolean {
  return Boolean(
    document.querySelector('[aria-modal="true"], [role="alertdialog"]')
  );
}

function isArrowNavAllowed(): boolean {
  const active = document.activeElement as HTMLElement | null;
  if (!active || active === document.body) return true;
  return Boolean(active.closest('[role="listbox"]'));
}

function focusOpportunityCard(id: string) {
  document.getElementById(`opp-card-${id}`)?.focus();
}

export function useDashboardKeyboard({
  items,
  selectedId,
  onSelect,
  onToggleSave,
  onOpenOriginal,
  onOpenShortcuts,
  searchInputRef,
}: {
  items: DashboardOpportunityItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onToggleSave: (item: DashboardOpportunityItem) => void;
  onOpenOriginal: (item: DashboardOpportunityItem) => void;
  onOpenShortcuts: () => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
}) {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const action = resolveDashboardKeyAction({
        key: e.key,
        defaultPrevented: e.defaultPrevented,
        inEditable: isEditableTarget(e.target as HTMLElement | null),
        modalOpen: isModalOpen(),
        arrowNavAllowed: isArrowNavAllowed(),
        onInteractiveControl: isOnInteractiveControl(
          e.target as HTMLElement | null
        ),
      });

      if (action === "search") {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      if (action === "shortcuts") {
        e.preventDefault();
        onOpenShortcuts();
        return;
      }
      if (items.length === 0) return;

      const idx = items.findIndex((i) => i.id === selectedId);

      if (action === "next" || action === "prev") {
        e.preventDefault();
        const next =
          action === "next"
            ? items[Math.min(items.length - 1, Math.max(0, idx + 1))]
            : items[Math.max(0, idx <= 0 ? 0 : idx - 1)];
        if (next) {
          onSelect(next.id);
          focusOpportunityCard(next.id);
        }
        return;
      }

      const activeItem = idx >= 0 ? items[idx] : items[0];
      if (!activeItem) return;

      if (action === "save") {
        e.preventDefault();
        onToggleSave(activeItem);
      } else if (action === "open-original") {
        onOpenOriginal(activeItem);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    items,
    selectedId,
    onSelect,
    onToggleSave,
    onOpenOriginal,
    onOpenShortcuts,
    searchInputRef,
  ]);
}
