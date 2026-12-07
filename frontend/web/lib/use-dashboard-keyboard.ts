import { useEffect, type RefObject } from "react";
import type { DashboardOpportunityItem } from "@/components/dashboard/types";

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
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const inEditable =
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        Boolean(target?.isContentEditable);

      if (e.key === "/" && !inEditable) {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (e.key === "?" && !inEditable) {
        e.preventDefault();
        onOpenShortcuts();
        return;
      }

      if (inEditable || items.length === 0) return;

      const idx = items.findIndex((i) => i.id === selectedId);
      if (e.key === "j" || e.key === "ArrowDown") {
        e.preventDefault();
        const next = items[Math.min(items.length - 1, Math.max(0, idx + 1))];
        if (next) onSelect(next.id);
        return;
      }
      if (e.key === "k" || e.key === "ArrowUp") {
        e.preventDefault();
        const prev = items[Math.max(0, idx <= 0 ? 0 : idx - 1)];
        if (prev) onSelect(prev.id);
        return;
      }

      const activeItem = idx >= 0 ? items[idx] : items[0];
      if (!activeItem) return;

      if (e.key === "s") {
        e.preventDefault();
        onToggleSave(activeItem);
      } else if (e.key === "Enter" && tag !== "button" && tag !== "a") {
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
