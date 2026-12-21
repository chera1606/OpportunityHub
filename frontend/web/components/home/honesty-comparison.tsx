"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

function subscribeReducedMotion(onChange: () => void): () => void {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function readReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function XIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M4 4l8 8M12 4l-8 8" stroke="var(--status-missing-fg)" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3 8.5l3.2 3L13 4.5" stroke="var(--accent)" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function HonestyComparison() {
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    readReducedMotion,
    () => false
  );
  const sectionRef = useRef<HTMLDivElement>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion) return;
    const node = sectionRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setRevealed(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.25 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [prefersReducedMotion]);

  const active = prefersReducedMotion || revealed;

  return (
    <div ref={sectionRef} className="ohv-vs">
      {/* Left: the confident guess */}
      <div className="ohv-doc bad">
        <span className="lab">Typical AI job tool</span>
        <div className="ohv-guess-top">
          <span className="gico">?</span>
          <span className="gt">
            The confident guess
            <span>sounds certain · shows nothing</span>
          </span>
        </div>
        <div className="ohv-guess-score">
          94%
          <small> match</small>
        </div>
        <div className="ohv-guess-bar">
          <i
            style={{
              transform: `scaleX(${active ? 1 : 0})`,
              transformOrigin: "left",
              transition: "transform 0.9s cubic-bezier(0.22,1,0.36,1) 0.15s",
            }}
          />
        </div>
        <ul className="ohv-guess-list">
          <li>
            <XIcon />
            <span className="del">&ldquo;5 years experience&rdquo; — invented</span>
          </li>
          <li>
            <XIcon />
            <span className="del">match score — zero evidence</span>
          </li>
          <li>
            <XIcon />
            <span className="del">auto-applies in your name</span>
          </li>
        </ul>
        <div className="ohv-guess-foot">no sources · no proof · no approval</div>
      </div>

      <div className="ohv-vs-x" aria-hidden="true">
        VS
      </div>

      {/* Right: grounded dossier */}
      <div className="ohv-doc good">
        <span className="lab">OpportunityHub</span>
        <span className="ohv-ground-stamp">GROUNDED</span>
        <div className="ohv-ground-verdict">
          <span className="gv-pill">ELIGIBLE</span>
          <span className="gv-conf">deterministic check</span>
        </div>
        <div className="ohv-ground-quote">
          &ldquo;Must be enrolled in a degree program&rdquo; —{" "}
          <mark>matches</mark> BSc Computer Science, Year 3
        </div>
        <div className="ohv-ground-src">
          <i>✓</i>posting.txt · requirement 2 · profile.education
        </div>
        <ul className="ohv-ground-list">
          <li>
            <CheckIcon />
            <span>Only confirmed profile data is used</span>
          </li>
          <li>
            <CheckIcon />
            <span>Every verdict quotes the exact source sentence</span>
          </li>
          <li>
            <CheckIcon />
            <span>You approve every send — nothing happens alone</span>
          </li>
        </ul>
      </div>
    </div>
  );
}
