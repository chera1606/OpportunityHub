"use client";

import Link from "next/link";
import { useState } from "react";
import { FAQ_ITEMS } from "@/lib/home-demo-data";

export function FaqAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="ohv-faq">
      {FAQ_ITEMS.map((item, idx) => {
        const isOpen = openIndex === idx;
        const qn = `Q.${String(idx + 1).padStart(2, "0")}`;

        return (
          <div key={item.question} className={`ohv-fi${isOpen ? " open" : ""}`}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenIndex(isOpen ? null : idx)}
              className="ohv-fq"
            >
              <span className="qn">{qn}</span>
              <span>{item.question}</span>
              <span className="pl" aria-hidden="true">
                +
              </span>
            </button>
            <div className={`ohv-fa${isOpen ? " open" : ""}`}>
              <div>
                <p>
                  {item.answer}{" "}
                  {item.hasPrivacyLink ? (
                    <Link
                      href="/privacy"
                      className="text-[var(--accent)] underline underline-offset-4 hover:text-[var(--accent-hover)]"
                    >
                      Privacy &amp; data policy
                    </Link>
                  ) : null}
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
