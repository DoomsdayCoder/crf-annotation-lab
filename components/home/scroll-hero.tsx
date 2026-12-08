"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { CheckIcon, ChevronDownIcon, ChevronRightIcon, LocateFixedIcon, RotateCcwIcon } from "lucide-react";

/** What the hero shows at a moment in the animation. */
type View = {
  form: boolean; // blank AE form has zoomed in
  side: "left" | "right"; // which column the form sits in
  annotated: boolean; // annotation boxes visible
  checked: boolean; // check marks on the boxes
  results: boolean; // form replaced by the results card
  glow: boolean; // glow behind the card (off while the card is sliding)
  text: 0 | 1 | 2 | 3 | 4; // which stage's text is visible (0 = none)
  hint: boolean; // "Scroll" hint
  done: boolean; // all 4 stages played: page scrolls normally, Replay shows
};

const START: View = {
  form: false,
  side: "right",
  annotated: false,
  checked: false,
  results: false,
  glow: false,
  text: 0,
  hint: false,
  done: false,
};
const FINAL: View = { ...START, form: true, annotated: true, checked: true, results: true, glow: true, text: 4, done: true };

/** The timeline: each stage is a list of [ms from stage start, change]; `length` is how long scrolls are ignored. */
const STAGES: { length: number; beats: [number, Partial<View>][] }[] = [
  { length: 1600, beats: [[0, { form: true }], [600, { text: 1 }], [650, { glow: true }], [1600, { hint: true }]] },
  { length: 2600, beats: [[0, { hint: false, glow: false }], [700, { text: 0, side: "left" }], [1350, { glow: true }], [1400, { annotated: true }], [2200, { text: 2 }]] },
  { length: 2400, beats: [[0, { glow: false }], [700, { text: 0, side: "right" }], [1350, { glow: true }], [1400, { checked: true }], [2000, { text: 3 }]] },
  { length: 2000, beats: [[0, { text: 0 }], [300, { results: true }], [1100, { text: 4 }], [2000, { done: true }]] },
];

/** Set once the hero has reached stage 4; later visits open on stage 4. Replay clears it. */
const SEEN_KEY = "crf-lab:hero-seen";
function storage(action: (store: Storage) => void) {
  try {
    action(window.localStorage);
  } catch {
    // Storage blocked: the hero simply plays from stage 1 each visit.
  }
}

const FORWARD_KEYS = ["ArrowDown", "PageDown", " ", "End"];
const BACK_KEYS = ["ArrowUp", "PageUp", "Home"];

/** Home hero: a pinned 4-stage story (blank AE form -> annotated -> checked -> submission-ready). Forward only. */
export function ScrollHero({ onDoneChange }: { onDoneChange?: (done: boolean) => void }) {
  const [run, setRun] = useState(0);
  return (
    <HeroStages
      key={run}
      onDoneChange={onDoneChange}
      onReplay={() => {
        storage((store) => store.removeItem(SEEN_KEY));
        window.scrollTo(0, 0);
        setRun((n) => n + 1);
      }}
    />
  );
}

function HeroStages({ onReplay, onDoneChange }: { onReplay: () => void; onDoneChange?: (done: boolean) => void }) {
  const [view, setView] = useState<View>(START);
  const stagesStarted = useRef(0);
  const busy = useRef(false);
  const timers = useRef<number[]>([]);

  const play = useCallback((index: number) => {
    const stage = STAGES[index];
    stagesStarted.current = index + 1;
    busy.current = true;
    for (const [ms, change] of stage.beats) {
      // >= 20 ms so the starting state is painted first and the change transitions.
      timers.current.push(window.setTimeout(() => setView((v) => ({ ...v, ...change })), Math.max(ms, 20)));
    }
    timers.current.push(window.setTimeout(() => (busy.current = false), stage.length));
  }, []);

  const finish = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    stagesStarted.current = STAGES.length;
    busy.current = false;
    setView(FINAL);
  }, []);

  // Stage 1 plays on load; reduced motion, a page opened below the hero, or a visitor who has
  // already seen stage 4 gets the final stage at once.
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let seen = false;
    storage((store) => (seen = store.getItem(SEEN_KEY) === "1"));
    if (seen || reduce || window.scrollY > 10 || window.location.hash) {
      const id = window.setTimeout(finish, 0);
      return () => clearTimeout(id);
    }
    play(0);
    const pending = timers;
    return () => pending.current.forEach(clearTimeout);
  }, [play, finish]);

  useEffect(() => {
    if (view.done) storage((store) => store.setItem(SEEN_KEY, "1"));
    onDoneChange?.(view.done);
  }, [view.done, onDoneChange]);

  // Pinned until stage 4 is done: page scroll is locked and each forward scroll plays the next stage.
  useEffect(() => {
    if (view.done) return;
    const root = document.documentElement;
    root.style.overflow = "hidden";

    const next = () => {
      if (busy.current || stagesStarted.current >= STAGES.length) return;
      play(stagesStarted.current);
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (event.deltaY > 4) next();
    };
    let touchY = 0;
    const onTouchStart = (event: TouchEvent) => {
      touchY = event.touches[0].clientY;
    };
    const onTouchMove = (event: TouchEvent) => event.preventDefault();
    const onTouchEnd = (event: TouchEvent) => {
      if (touchY - event.changedTouches[0].clientY > 30) next();
    };
    const onKey = (event: KeyboardEvent) => {
      const onControl = event.key === " " && (event.target as Element | null)?.closest("a, button");
      if (FORWARD_KEYS.includes(event.key) && !onControl) {
        event.preventDefault();
        next();
      } else if (BACK_KEYS.includes(event.key)) {
        event.preventDefault();
      }
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", onTouchEnd);
    window.addEventListener("keydown", onKey);
    return () => {
      root.style.overflow = "";
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("keydown", onKey);
    };
  }, [view.done, play]);

  function getStarted(event: React.MouseEvent) {
    event.preventDefault();
    finish();
    document.documentElement.style.overflow = "";
    document.getElementById("courses")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const cta = (
    <a href="#courses" className="home-hero__cta" onClick={getStarted}>
      Get Started
    </a>
  );

  return (
    <section className="home-hero" data-side={view.side}>
      <div
        className="home-hero__form"
        data-shown={view.form || undefined}
        data-annotated={view.annotated || undefined}
        data-checked={view.checked || undefined}
        data-results={view.results || undefined}
        data-glow={view.glow || undefined}
      >
        <AeForm />
        <AeResults />
      </div>

      <HeroText shown={view.text === 1} column={1}>
        <h1 className="home-hero__title">
          From blank form to{" "}
          <span className="home-hero__accent">
            <span className="home-hero__nowrap">submission-ready</span> aCRF.
          </span>
        </h1>
        <p className="home-hero__subtitle">A hands-on lab for learning SDTM annotation, step by step.</p>
        {cta}
      </HeroText>
      <HeroText shown={view.text === 2} column={2}>
        <h2 className="home-hero__title">
          Map every field to <span className="home-hero__accent">SDTM.</span>
        </h2>
        <p className="home-hero__subtitle">
          Place domain labels and variables right beside the data they describe.
        </p>
      </HeroText>
      <HeroText shown={view.text === 3} column={1}>
        <h2 className="home-hero__title">
          Checked against{" "}
          <span className="home-hero__accent">
            <span className="home-hero__nowrap">CDISC MSG.</span>
          </span>
        </h2>
        <p className="home-hero__subtitle">
          Every annotation is graded instantly for mapping, conventions and layout.
        </p>
      </HeroText>
      <HeroText shown={view.text === 4} column={1}>
        <h2 className="home-hero__title">
          Your first{" "}
          <span className="home-hero__accent">
            <span className="home-hero__nowrap">submission-ready</span> aCRF
          </span>{" "}
          starts here.
        </h2>
        <p className="home-hero__subtitle">Three steps take you from the rules to annotating a full page on your own.</p>
        <ol className="home-hero__path">
          {["Learn the rules", "Guided practice", "Annotate on your own"].map((step, i) => (
            <li key={step} className="home-hero__path-step">
              {i > 0 && <ChevronRightIcon className="home-hero__path-arrow" aria-hidden />}
              <span className="home-hero__path-num">0{i + 1}</span>
              {step}
            </li>
          ))}
        </ol>
        <p className="home-hero__facts">3 study CRF pages · Instant MSG grading · No sign-up</p>
        <div className="home-hero__actions">
          {cta}
          <Link href="/guidelines" className="home-hero__secondary">
            Read the guidelines
          </Link>
        </div>
      </HeroText>

      <div className="home-hero__hint" data-shown={view.hint || undefined} aria-hidden>
        Scroll <ChevronDownIcon />
      </div>
      <button
        type="button"
        className="home-hero__replay"
        data-shown={view.done || undefined}
        inert={!view.done}
        onClick={onReplay}
      >
        <RotateCcwIcon aria-hidden /> Replay
      </button>
    </section>
  );
}

function HeroText({ shown, column, children }: { shown: boolean; column: 1 | 2; children: ReactNode }) {
  return (
    <div
      className="home-hero__text"
      data-column={column}
      data-shown={shown || undefined}
      aria-hidden={!shown}
      inert={!shown}
    >
      {children}
    </div>
  );
}

/** Sample AE page (not one of the graded F01/F03/F08 pages). Each field: a sample value or chip options. */
type AeField = { label: string; variable: string; value?: string; options?: string[]; selected?: string };
const AE_FIELDS: AeField[] = [
  { label: "Adverse event term", variable: "AETERM", value: "HEADACHE" },
  { label: "Start date", variable: "AESTDTC", value: "2026-04-12" },
  { label: "End date", variable: "AEENDTC", value: "2026-04-14" },
  { label: "Severity", variable: "AESEV", options: ["Mild", "Moderate", "Severe"], selected: "Moderate" },
  { label: "Serious?", variable: "AESER", options: ["Yes", "No"], selected: "No" },
  { label: "Relationship to study drug", variable: "AEREL", options: ["Related", "Not related"], selected: "Not related" },
  { label: "Action taken with study drug", variable: "AEACN", options: ["None", "Reduced", "Interrupted", "Withdrawn"], selected: "None" },
  { label: "Outcome", variable: "AEOUT", options: ["Recovered", "Recovering", "Not recovered", "Fatal"], selected: "Recovered" },
];

/** Frosted-glass CRF card; SDTM pills sit right beside the field they map to, with a connector dot. */
function AeForm() {
  return (
    <div className="home-ae__sheet" aria-label="Sample Adverse Events CRF">
      <div className="home-ae__chrome">
        <span className="home-ae__doc">Adverse Events CRF</span>
        <span className="home-ae__status">
          <span className="home-ae__status-draft">Draft</span>
          <span className="home-ae__status-mapped">100% Mapped</span>
        </span>
      </div>
      <div className="home-ae__head">
        <span className="home-ae__domain-tag">Adverse Events</span>
        <AeBox index={0}>AE (Adverse Events)</AeBox>
      </div>
      {AE_FIELDS.map((field, i) => (
        <div key={field.variable} className="home-ae__row">
          <span className="home-ae__label">{field.label}</span>
          {field.options ? (
            <span className="home-ae__chips">
              {field.options.map((option) => (
                <span key={option} className="home-ae__chip" data-active={option === field.selected || undefined}>
                  {option}
                </span>
              ))}
            </span>
          ) : (
            <span className="home-ae__well">{field.value}</span>
          )}
          <AeBox index={i + 1}>{field.variable}</AeBox>
        </div>
      ))}
    </div>
  );
}

function AeBox({ index, children }: { index: number; children: ReactNode }) {
  return (
    <span
      className="home-ae__box"
      style={{ "--i": index } as React.CSSProperties}
    >
      {children}
      <CheckIcon className="home-ae__check" aria-hidden />
    </span>
  );
}

/** Static copy of the free-mode results panel (lib/crf-annotation-inspector.ts) at 100%; not wired to the grader. */
function AeResults() {
  const n = AE_FIELDS.length;
  return (
    <div className="home-ae__results" aria-label="Sample graded results">
      <div className="home-res__head">
        <div className="home-res__score">
          <span className="home-res__pct">100%</span>
          <span className="home-res__bar">
            <span />
          </span>
        </div>
        <div className="home-res__chips">
          <span className="home-res__chip">Mapping {n}/{n}</span>
          <span className="home-res__chip">Conventions 0</span>
          <span className="home-res__chip">Layout 0</span>
        </div>
        <div className="home-res__counter">
          {n} / {n} mapped
        </div>
        <div className="home-res__tabs">
          <span className="home-res__tab" data-active>
            Mapping <span className="home-res__count">{n}</span>
          </span>
          <span className="home-res__tab">
            Conventions <span className="home-res__count">0</span>
          </span>
          <span className="home-res__tab">
            Layout <span className="home-res__count">0</span>
          </span>
        </div>
      </div>
      <div className="home-res__pills">
        <span className="home-res__pill" data-active>
          All ({n})
        </span>
        <span className="home-res__pill">Missing (0)</span>
        <span className="home-res__pill">Mapped ({n})</span>
      </div>
      <ul className="home-res__list">
        {AE_FIELDS.map((field) => (
          <li key={field.variable} className="home-res__row">
            <span className="home-res__dot" aria-label="Correct" />
            <span className="home-res__main">
              <span className="home-res__label">{field.label}</span>
              <span className="home-res__got">{field.variable}</span>
            </span>
            <LocateFixedIcon className="home-res__locate" aria-hidden />
          </li>
        ))}
      </ul>
    </div>
  );
}
