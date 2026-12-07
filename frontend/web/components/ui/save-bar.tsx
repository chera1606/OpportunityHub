"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export function useUnsavedChangesWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [dirty]);
}

export function SaveBar({
  dirty,
  saving = false,
  message = "Unsaved changes",
  saveLabel = "Save changes",
  discardLabel = "Discard",
  onSave,
  onDiscard,
}: {
  dirty: boolean;
  saving?: boolean;
  message?: string;
  saveLabel?: string;
  discardLabel?: string;
  onSave: () => void;
  onDiscard: () => void;
}) {
  useUnsavedChangesWarning(dirty);

  if (!dirty) return null;

  return (
    <div
      role="region"
      aria-label="Unsaved changes bar"
      className="sticky bottom-4 z-30 rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-md"
    >
      <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink)]">
        <span
          aria-hidden="true"
          className="h-2 w-2 rounded-full bg-[var(--accent)]"
        />
        <span>{message}</span>
      </div>

      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="sm"
          className="min-h-[44px] sm:min-h-[32px]"
          disabled={saving}
          onClick={onDiscard}
        >
          {discardLabel}
        </Button>
        <Button
          variant="primary"
          size="sm"
          className="min-h-[44px] sm:min-h-[32px]"
          disabled={saving}
          onClick={onSave}
        >
          {saving ? "Saving..." : saveLabel}
        </Button>
      </div>
    </div>
  );
}
