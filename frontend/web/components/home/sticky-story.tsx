"use client";

import { useEffect, useRef, useState } from "react";
import { STORY_BEATS, type StoryBeat } from "@/lib/home-demo-data";

function BeatVisual({ beatId }: { beatId: string }) {
  switch (beatId) {
    case "eligibility":
      return (
        <div className="ohv-fdemo e">
          <div className="eposting">
            <div className="etitle">Summer Internship — Data</div>
            <div className="eorg">Acme Corp · Remote</div>
            <div className="ereq">
              <span className="eck">✓</span>
              <span className="etxt">&ldquo;Must be enrolled in a degree program&rdquo;</span>
              <span className="etag">met</span>
            </div>
            <div className="ereq">
              <span className="eck">✓</span>
              <span className="etxt">&ldquo;Python or SQL experience required&rdquo;</span>
              <span className="etag">met</span>
            </div>
            <div className="ereq">
              <span className="eck">~</span>
              <span className="etxt">&ldquo;Graduating between 2026–2028&rdquo;</span>
              <span className="etag">review</span>
            </div>
          </div>
        </div>
      );

    case "sources":
      return (
        <div className="ohv-fdemo src">
          <div className="src-in">
            <div className="src-chip"><i />RemoteOK</div>
            <div className="src-chip"><i />Telegram channel</div>
            <div className="src-chip"><i />RSS feed</div>
            <div className="src-chip"><i />Paste any link</div>
            <div className="src-chip"><i />Paste job text</div>
          </div>
          <div className="src-mid">
            <div className="ln2" />
            <div className="ar">→</div>
          </div>
          <div className="src-out">
            <div className="src-row">
              <div>
                <div className="st">Data Analyst Trainee</div>
                <div className="sm">Kebra Foundation</div>
              </div>
              <span className="sv">6d</span>
            </div>
            <div className="src-row">
              <div>
                <div className="st">Fellowship — Cohort 2027</div>
                <div className="sm">Regional STEM fund</div>
              </div>
              <span className="sv">Jan 15</span>
            </div>
            <div className="src-row">
              <div>
                <div className="st">Backend Intern</div>
                <div className="sm">Nimbus Health</div>
              </div>
              <span className="sv">3d</span>
            </div>
          </div>
        </div>
      );

    case "profile":
      return (
        <div className="ohv-fdemo vf">
          <div className="vdoc">
            <i />
            <i />
            <i />
            <i />
          </div>
          <div className="vfields">
            <div className="vfield">
              <span className="vk">Education</span>
              <span className="vv">BSc Computer Science · p.1</span>
              <span className="vc">✓</span>
            </div>
            <div className="vfield">
              <span className="vk">Graduation</span>
              <span className="vv">June 2027 · p.1</span>
              <span className="vc">✓</span>
            </div>
            <div className="vfield">
              <span className="vk">Skills</span>
              <span className="vv">Python · SQL · p.2</span>
              <span className="vc">✓</span>
            </div>
          </div>
        </div>
      );

    case "pipeline":
      return (
        <div className="ohv-fdemo pp">
          <div className="ptrack">
            <div className="pfill" />
            <div className="pnd n1" />
            <div className="pnd n2 on" />
            <div className="pnd n3" />
            <div className="pnd n4" />
            <div className="pnd n5" />
          </div>
          <div className="plab">
            <span>Discovered</span>
            <span>Ready</span>
            <span>Submitted</span>
            <span>Interview</span>
            <span>Offer</span>
          </div>
        </div>
      );

    case "apply":
      return (
        <div className="ohv-fdemo pk">
          <div className="pkform">
            <div className="pkq">Why are you interested in this role?</div>
            <div className="pkq">Expected graduation date?</div>
            <div className="pkans">
              <div className="pa">
                <span className="pac">✓</span>
                <span className="pat">&ldquo;I&apos;m a Year-3 CS student who built…&rdquo;</span>
                <span className="pev">cv.pdf</span>
              </div>
              <div className="pa">
                <span className="pac">✓</span>
                <span className="pat">June 2027</span>
                <span className="pev">profile</span>
              </div>
              <div className="pa">
                <span
                  className="pac"
                  style={{
                    background: "var(--status-confirm-bg)",
                    borderColor: "var(--status-confirm-border)",
                    color: "var(--status-confirm-fg)",
                  }}
                >
                  !
                </span>
                <span className="pat" style={{ color: "var(--status-confirm-fg)" }}>
                  [Add your internship duration]
                </span>
                <span className="pev">needs input</span>
              </div>
            </div>
          </div>
        </div>
      );

    case "replies":
      return (
        <div className="ohv-fdemo rp">
          <div className="renv">
            <div className="ric">✉</div>
            <div className="rfrom">
              <div className="rf">Acme Corp Recruiting</div>
              <div className="rs">&ldquo;We received your application…&rdquo;</div>
            </div>
          </div>
          <div className="rcheck">Scam pattern detected — verify sender</div>
          <div className="rdraft">
            <div className="rdt">
              <div className="rdl">Draft reply ready</div>
              <div className="rdx">&ldquo;Thank you for the update. I&apos;m very interested…&rdquo;</div>
            </div>
            <div className="rtick">✓</div>
          </div>
        </div>
      );

    case "advisor":
    default:
      return (
        <div className="ohv-fdemo adv">
          <div className="adv-q">What am I missing to get data roles?</div>
          <div className="adv-a">
            Three postings this week ask for SQL + Python — you have both. The
            gap: most want a portfolio project. Build one dashboard from your
            attendance pipeline.
            <div className="adv-tools">
              <span>searched 9 boards</span>
              <span>read 14 eligibility reports</span>
              <span>profile gaps</span>
            </div>
          </div>
        </div>
      );
  }
}

function ProductFrame({ beat }: { beat: StoryBeat }) {
  return (
    <div className="ohv-product-frame">
      <div className="ohv-frame-header">
        <div>
          <div className="ohv-frame-title">{beat.panelTitle}</div>
          <div className="ohv-frame-sub">
            Step {beat.letter} of 07
          </div>
        </div>
        {beat.comingSoon ? (
          <span className="ohv-frame-badge soon">Coming soon</span>
        ) : (
          <span className="ohv-frame-badge">Live in workspace</span>
        )}
      </div>
      <div className="ohv-frame-body">
        <BeatVisual beatId={beat.id} />
      </div>
      <div className="ohv-frame-footer">
        <span>Step {beat.letter} of 07</span>
        <span>You stay in control</span>
      </div>
    </div>
  );
}

export function StickyStory() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [openBeat, setOpenBeat] = useState<number | null>(null);
  const beatRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute("data-beat-index"));
            if (!Number.isNaN(idx)) setActiveIndex(idx);
          }
        }
      },
      { rootMargin: "-35% 0px -45% 0px", threshold: 0.1 }
    );

    for (const el of beatRefs.current) {
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  const activeBeat = STORY_BEATS[activeIndex] ?? STORY_BEATS[0];

  return (
    <div className="ohv-feature-story">
      <div className="ohv-beats">
        {STORY_BEATS.map((beat, idx) => {
          const isActive = idx === activeIndex;
          const isReached = idx <= activeIndex;
          const isOpen = openBeat === idx;

          return (
            <div
              key={beat.id}
              ref={(el) => {
                beatRefs.current[idx] = el;
              }}
              data-beat-index={idx}
              className={`ohv-beat${isActive ? " active" : ""}${isReached ? " reached" : ""}${isOpen ? " open" : ""}`}
            >
              <div className="ohv-beat-rail" aria-hidden="true">
                <span className="ohv-beat-letter">{beat.letter}</span>
                <div className="ohv-beat-line">
                  <div className="ohv-beat-line-fill" />
                </div>
              </div>

              <div
                onClick={() => setActiveIndex(idx)}
                className="ohv-beat-content w-full text-left space-y-2 cursor-pointer"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveIndex(idx);
                  }}
                  className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[6px]"
                >
                  <div className="ohv-beat-tag">{beat.tag}</div>
                  <h3 className="ohv-beat-title">{beat.title}</h3>
                </button>
                <p className="ohv-beat-body">
                  {beat.body}
                  {beat.more ? (
                    <span className="ohv-bmore"> {beat.more}</span>
                  ) : null}
                </p>
                {beat.more ? (
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenBeat(isOpen ? null : idx);
                    }}
                    className="ohv-btoggle"
                  >
                    Read {isOpen ? "less" : "more"}
                  </button>
                ) : null}
                {beat.comingSoon ? (
                  <span className="mt-3 inline-block rounded-[6px] border border-[var(--status-confirm-border)] bg-[var(--status-confirm-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--status-confirm-fg)]">
                    Coming soon
                  </span>
                ) : null}
              </div>

              <div className="ohv-mobile-frame">
                <ProductFrame beat={beat} />
              </div>
            </div>
          );
        })}
      </div>

      <ProductFrame beat={activeBeat} />
    </div>
  );
}
