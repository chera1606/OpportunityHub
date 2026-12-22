"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { matchSuggestions } from "@/lib/profile-suggestions";

export interface SuggestionInputProps {
  id?: string;
  value: string;
  onChange: (nextValue: string) => void;
  onSelectSuggestion?: (item: string) => void;
  onSubmitCustom?: () => void;
  onBlur?: (e: FocusEvent<HTMLInputElement>) => void;
  suggestions: readonly string[];
  exclude?: readonly string[];
  showOnEmpty?: boolean;
  maxSuggestions?: number;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  ariaLabel?: string;
  dropdownDirection?: "down" | "up" | "auto";
}

interface MenuCoords {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  openUp: boolean;
}

export function SuggestionInput({
  id,
  value,
  onChange,
  onSelectSuggestion,
  onSubmitCustom,
  onBlur,
  suggestions,
  exclude = [],
  showOnEmpty = false,
  maxSuggestions = 6,
  placeholder,
  className = "",
  autoFocus = false,
  ariaLabel,
  dropdownDirection = "auto",
}: SuggestionInputProps) {
  const listboxId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [coords, setCoords] = useState<MenuCoords | null>(null);

  const matches = useMemo(
    () =>
      matchSuggestions(value, suggestions, {
        exclude,
        limit: maxSuggestions,
        showOnEmpty,
      }),
    [value, suggestions, exclude, maxSuggestions, showOnEmpty]
  );

  const showMenu = open && matches.length > 0;
  const clampedIndex =
    activeIndex >= 0 && activeIndex < matches.length ? activeIndex : -1;

  const updateCoords = useCallback(() => {
    const el = inputRef.current;
    if (!el || typeof window === "undefined") return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUp =
      dropdownDirection === "up"
        ? true
        : dropdownDirection === "down"
          ? false
          : spaceBelow < 220 && spaceAbove > spaceBelow;

    const width = Math.min(Math.max(rect.width, 200), window.innerWidth - 16);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));

    setCoords(
      openUp
        ? {
            bottom: window.innerHeight - rect.top + 6,
            left,
            width,
            openUp: true,
          }
        : {
            top: rect.bottom + 6,
            left,
            width,
            openUp: false,
          }
    );
  }, [dropdownDirection]);

  useEffect(() => {
    if (!showMenu) return;
    const raf = window.requestAnimationFrame(updateCoords);
    window.addEventListener("resize", updateCoords);
    window.addEventListener("scroll", updateCoords, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", updateCoords);
      window.removeEventListener("scroll", updateCoords, true);
    };
  }, [showMenu, updateCoords]);

  function chooseItem(item: string) {
    if (onSelectSuggestion) {
      onSelectSuggestion(item);
    } else {
      onChange(item);
    }
    setOpen(false);
    setActiveIndex(-1);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      if (matches.length > 0) {
        e.preventDefault();
        setOpen(true);
        updateCoords();
        setActiveIndex((prev) => (prev + 1) % matches.length);
      }
      return;
    }

    if (e.key === "ArrowUp") {
      if (matches.length > 0) {
        e.preventDefault();
        setOpen(true);
        updateCoords();
        setActiveIndex((prev) =>
          prev <= 0 ? matches.length - 1 : prev - 1
        );
      }
      return;
    }

    if (e.key === "Escape") {
      if (showMenu) {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        setActiveIndex(-1);
      }
      return;
    }

    if (e.key === "Enter") {
      if (showMenu && clampedIndex >= 0) {
        e.preventDefault();
        chooseItem(matches[clampedIndex]);
      } else if (onSubmitCustom) {
        e.preventDefault();
        onSubmitCustom();
        setOpen(false);
        setActiveIndex(-1);
      } else {
        setOpen(false);
      }
    }
  }

  const menuNode =
    showMenu && coords && typeof document !== "undefined"
      ? createPortal(
          <div
            id={listboxId}
            role="listbox"
            style={{
              position: "fixed",
              left: coords.left,
              width: coords.width,
              top: coords.top,
              bottom: coords.bottom,
            }}
            className="z-[90] rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] p-1 shadow-[var(--shadow-overlay)] max-h-52 overflow-y-auto"
          >
            <div className="px-2 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
              {value.trim() ? "Suggested matches" : "Popular options"}
            </div>
            {matches.map((item, idx) => {
              const isActive = idx === clampedIndex;
              return (
                <button
                  key={item}
                  id={`${listboxId}-opt-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    chooseItem(item);
                  }}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={`w-full text-left px-2.5 py-2 sm:py-1.5 rounded-[6px] text-xs transition-colors flex items-center justify-between gap-2 ${
                    isActive
                      ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                      : "text-[var(--ink)] hover:bg-[var(--surface-muted)]"
                  }`}
                >
                  <span className="truncate">{item}</span>
                  {isActive ? (
                    <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-[var(--accent)] shrink-0">
                      Enter
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>,
          document.body
        )
      : null;

  return (
    <div className="relative w-full">
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showMenu}
        aria-controls={showMenu ? listboxId : undefined}
        aria-activedescendant={
          showMenu && clampedIndex >= 0
            ? `${listboxId}-opt-${clampedIndex}`
            : undefined
        }
        aria-label={ariaLabel}
        autoComplete="off"
        autoFocus={autoFocus}
        value={value}
        placeholder={placeholder}
        className={className}
        onFocus={() => {
          setOpen(true);
          updateCoords();
        }}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          updateCoords();
          setActiveIndex(-1);
        }}
        onKeyDown={handleKeyDown}
        onBlur={(e) => {
          setOpen(false);
          setActiveIndex(-1);
          onBlur?.(e);
        }}
      />
      {menuNode}
    </div>
  );
}
