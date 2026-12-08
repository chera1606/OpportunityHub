"use client";

import Link from "next/link";
import { useState } from "react";
import { FAQ_ITEMS } from "@/lib/home-demo-data";

export function FaqAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="max-w-[720px] divide-y divide-[var(--border)] border-y border-[var(--border)]">
      {FAQ_ITEMS.map((item, idx) => {
        const isOpen = openIndex === idx;
        const panelId = `faq-panel-${idx}`;
        const buttonId = `faq-btn-${idx}`;

        return (
          <div key={item.question}>
            <h3>
              <button
                id={buttonId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="w-full min-h-[52px] flex items-center justify-between gap-4 py-4 text-left text-base md:text-lg font-medium text-[var(--ink)] hover:text-[var(--accent)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <span>{item.question}</span>
                <span
                  aria-hidden="true"
                  className="font-mono text-base text-[var(--ink-muted)] shrink-0"
                >
                  {isOpen ? "−" : "+"}
                </span>
              </button>
            </h3>
            <div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              hidden={!isOpen}
              className="pb-5 max-w-[62ch] text-base leading-[26px] text-[var(--ink-secondary)]"
            >
              {item.answer}{" "}
              {item.hasPrivacyLink ? (
                <Link
                  href="/privacy"
                  className="text-[var(--accent)] underline underline-offset-4 hover:text-[var(--accent-hover)]"
                >
                  Privacy &amp; data policy
                </Link>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
