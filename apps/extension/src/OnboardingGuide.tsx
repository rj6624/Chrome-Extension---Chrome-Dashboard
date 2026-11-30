import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  MousePointerClick,
  Move,
  Palette,
  Upload,
  X,
  Zap,
} from "lucide-react";
import { Logo } from "./ui";

export function OnboardingModal({
  onClose,
  onStartTour,
  onImport,
}: {
  onClose: () => void;
  onStartTour: () => void;
  onImport: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="onboarding-backdrop"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="onboarding-card"
        role="region"
        aria-label="Welcome guide"
      >
        <button
          type="button"
          className="onboarding-close"
          aria-label="Close welcome guide"
          title="Close"
          onClick={onClose}
        >
          <X size={16} />
        </button>

        <div className="onboarding-hero">
          <div className="onboarding-logo">
            <Logo />
          </div>
          <h2>Welcome to Bookmark Workspace!</h2>
          <p>Organize your bookmarks beautifully</p>
        </div>

        <div className="onboarding-tips">
          <p className="onboarding-tips-label">QUICK TIPS &amp; FEATURES</p>
          <ul className="onboarding-tips-list">
            <li>
              <span className="tip-icon" aria-hidden="true">
                <Zap size={15} />
              </span>
              <div>
                <div className="tip-title">
                  Quick Search &amp; Save: <kbd>Ctrl+K</kbd>
                </div>
                <small>
                  Search bookmarks instantly, or save pages from the toolbar
                  popup and context menu
                </small>
              </div>
            </li>
            <li>
              <span className="tip-icon" aria-hidden="true">
                <MousePointerClick size={15} />
              </span>
              <div>
                <div className="tip-title">Double-click board name</div>
                <small>
                  Opens all bookmarks in that board; single-click collapses or
                  expands
                </small>
              </div>
            </li>
            <li>
              <span className="tip-icon" aria-hidden="true">
                <Move size={15} />
              </span>
              <div>
                <div className="tip-title">Drag &amp; drop everything</div>
                <small>
                  Reorganize bookmarks and boards across 5 columns, or blur links
                  with Privacy mode
                </small>
              </div>
            </li>
            <li>
              <span className="tip-icon" aria-hidden="true">
                <Palette size={15} />
              </span>
              <div>
                <div className="tip-title">Styles, wallpapers &amp; backups</div>
                <small>
                  Customize Dark/Light themes with 10 wallpapers and export
                  JSON/HTML anytime
                </small>
              </div>
            </li>
          </ul>
        </div>

        <div className="onboarding-actions">
          <button
            type="button"
            className="onboarding-btn-secondary"
            onClick={onStartTour}
          >
            <Compass size={15} />
            Take Quick Tour
          </button>
          <button
            type="button"
            className="primary onboarding-btn-primary"
            onClick={onImport}
          >
            <Upload size={15} />
            Import Bookmarks
          </button>
        </div>
      </section>
    </div>
  );
}

export type TourStep = {
  selector: string;
  fallbackSelector?: string;
  title: string;
  description: string;
  placement?: "bottom" | "top";
};

const TOUR_STEPS: TourStep[] = [
  {
    selector: '[data-tour="add-board"]',
    fallbackSelector: '[data-tour="add-board-bar"]',
    title: "Create your first board",
    description:
      "Click Add board, type a name, and press Enter to organize bookmarks into columns.",
    placement: "bottom",
  },
  {
    selector: '[data-tour="add-bookmark"]',
    title: "Save & organize bookmarks",
    description:
      "Add bookmarks manually, drag cards between boards, or double-click a board title to open all its links.",
    placement: "bottom",
  },
  {
    selector: '[data-tour="search"]',
    title: "Search instantly & protect privacy",
    description:
      "Press Ctrl+K anytime to search titles, notes, and tags, or toggle Privacy mode to blur links.",
    placement: "bottom",
  },
  {
    selector: '[data-tour="style-picker"]',
    title: "Customize Style & Wallpapers",
    description:
      "Switch between Dark and Light modes and pick from 10 custom wallpapers in one click.",
    placement: "top",
  },
];

export function GuidedTour({
  step,
  onStep,
  onClose,
}: {
  step: number;
  onStep: (next: number) => void;
  onClose: () => void;
}) {
  const current = TOUR_STEPS[step] ?? TOUR_STEPS[0];
  const [rect, setRect] = useState<DOMRect | null>(null);
  const spotlightRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useLayoutEffect(() => {
    const measure = () => {
      const target =
        document.querySelector<HTMLElement>(current.selector) ??
        (current.fallbackSelector
          ? document.querySelector<HTMLElement>(current.fallbackSelector)
          : null);
      if (!target) {
        setRect(null);
        return;
      }
      const r = target.getBoundingClientRect();
      setRect(r);
    };

    const target =
      document.querySelector<HTMLElement>(current.selector) ??
      (current.fallbackSelector
        ? document.querySelector<HTMLElement>(current.fallbackSelector)
        : null);
    if (target) {
      target.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [current, step]);

  useLayoutEffect(() => {
    const spot = spotlightRef.current;
    const pop = popoverRef.current;
    if (!pop) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const popW = Math.min(340, vw - 24);
    const popH = pop.offsetHeight || 160;

    if (rect) {
      const pad = 6;
      if (spot) {
        spot.style.left = Math.max(4, rect.left - pad) + "px";
        spot.style.top = Math.max(4, rect.top - pad) + "px";
        spot.style.width = rect.width + pad * 2 + "px";
        spot.style.height = rect.height + pad * 2 + "px";
      }
      const preferTop =
        current.placement === "top" || rect.bottom + 14 + popH > vh - 16;
      const top = preferTop
        ? Math.max(12, rect.top - popH - 14)
        : Math.min(vh - popH - 12, rect.bottom + 14);
      const left = Math.max(12, Math.min(vw - popW - 12, rect.left));
      pop.style.left = left + "px";
      pop.style.top = top + "px";
      pop.style.width = popW + "px";
    } else {
      pop.style.left = Math.max(12, (vw - popW) / 2) + "px";
      pop.style.top = Math.max(76, (vh - popH) / 2) + "px";
      pop.style.width = popW + "px";
    }
  }, [rect, current.placement, step]);

  const last = step >= TOUR_STEPS.length - 1;

  return (
    <div className="tour-layer" aria-live="polite">
      {rect && (
        <div
          ref={spotlightRef}
          className="tour-spotlight"
          aria-hidden="true"
        />
      )}
      <section
        ref={popoverRef}
        className="tour-popover"
        role="dialog"
        aria-modal="false"
        aria-label={
          "Step " + (step + 1) + " of " + TOUR_STEPS.length + ": " + current.title
        }
      >
        <h3>
          Step {step + 1} of {TOUR_STEPS.length}: {current.title}
        </h3>
        <p>{current.description}</p>
        <div className="tour-footer">
          <div className="tour-dots" aria-hidden="true">
            {TOUR_STEPS.map((_, i) => (
              <span
                key={i}
                className={"tour-dot" + (i === step ? " is-active" : "")}
              />
            ))}
          </div>
          <div className="tour-buttons">
            <button type="button" className="tour-skip" onClick={onClose}>
              Skip tour
            </button>
            {step > 0 && (
              <button
                type="button"
                className="tour-nav"
                onClick={() => onStep(step - 1)}
              >
                <ArrowLeft size={14} />
                Back
              </button>
            )}
            <button
              type="button"
              className="primary tour-nav"
              onClick={() => (last ? onClose() : onStep(step + 1))}
            >
              {last ? "Finish" : "Next"}
              {!last && <ArrowRight size={14} />}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
