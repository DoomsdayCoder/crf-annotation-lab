"use client";

import Link from "next/link";
import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { CheckIcon, LockIcon, PlayIcon, ShieldCheckIcon, XIcon } from "lucide-react";
import { CRF_LAB_PAGES, type CrfLabPage } from "@/lib/crf-lab/pages";
import {
  MSG_GUIDELINE_PAGES,
  loadReadGuidelines,
  subscribeReadGuidelines,
} from "@/lib/crf-lab/guidelines";
import {
  type HowToVideoId,
  loadGuidedChecked,
  loadVideoWatched,
  markVideoWatched,
  subscribeProgress,
} from "@/lib/crf-lab/progress";

const HOWTO_VIDEOS: { id: HowToVideoId; title: string; src: string }[] = [
  { id: "guided", title: "Guided practice tutorial", src: "/videos/guided-tutorial.mp4" },
  { id: "free", title: "Free annotation tutorial", src: "/videos/free-tutorial.mp4" },
];

/** Home page: the 4 steps in order. Each step unlocks when the one before it is done. */
export function LearningPath() {
  // localStorage-backed; the server render shows everything not done (first step open).
  const readList = useSyncExternalStore(
    subscribeReadGuidelines,
    () => loadReadGuidelines().join(","),
    () => "",
  );
  const videoWatched = useSyncExternalStore(
    subscribeProgress,
    loadVideoWatched,
    () => false,
  );
  const guidedList = useSyncExternalStore(
    subscribeProgress,
    () => loadGuidedChecked().join(","),
    () => "",
  );

  const read = new Set(readList ? readList.split(",") : []);
  const guided = new Set(guidedList ? guidedList.split(",") : []);
  const guidelinesDone = MSG_GUIDELINE_PAGES.every((page) =>
    read.has(page.slug),
  );
  const guidedDone = CRF_LAB_PAGES.some((page) => guided.has(page.formId));
  // Strict order: a step opens only when every step before it is done.
  const videoOpen = guidelinesDone;
  const guidedOpen = videoOpen && videoWatched;
  const freeOpen = guidedOpen && guidedDone;
  // The user's next incomplete step: the only one that gets the gradient accent.
  const activeStep = !guidelinesDone ? 1 : !videoWatched ? 2 : !guidedDone ? 3 : 4;

  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [current, setCurrent] = useState(HOWTO_VIDEOS[0]);

  function openVideo(video: (typeof HOWTO_VIDEOS)[number]) {
    setCurrent(video);
    if (videoRef.current) videoRef.current.src = video.src;
    dialogRef.current?.showModal();
    videoRef.current?.play().catch(() => {});
  }

  return (
    <section id="courses" className="home-path">
      <div className="home-path__header">
        <h2 className="home-path__title">Learning path</h2>
        <Link href="/guidelines" className="home-path__pill">
          <ShieldCheckIcon aria-hidden />
          Graded against CDISC MSG · Guidelines
        </Link>
      </div>
      <ol className="home-path__grid">
        <Step
          n={1}
          title="Guidelines"
          description="Learn the MSG rules for annotating a CRF."
          done={guidelinesDone}
          active={activeStep === 1}
          preview={[
            "Domain & variable rules",
            "Supplemental qualifiers",
            "Style & placement",
          ]}
        >
          <Link href="/guidelines" className="home-path__btn">
            Open guidelines
          </Link>
        </Step>

        <Step
          n={2}
          title="How-to video"
          description="Watch both tutorials to the end: guided practice, then free annotation."
          done={videoWatched}
          active={activeStep === 2}
          preview={[
            "Guided tutorial · 1:42",
            "Free tutorial · 1:10",
            "Watch both to unlock Guided practice",
          ]}
          lockedBy={videoOpen ? undefined : "Guidelines"}
        >
          {HOWTO_VIDEOS.map((video) => (
            <button
              key={video.id}
              type="button"
              className="home-path__btn"
              onClick={() => openVideo(video)}
            >
              <PlayIcon aria-hidden /> {video.title}
            </button>
          ))}
        </Step>

        <Step
          n={3}
          title="Guided practice"
          description="Fill in pre-placed annotation boxes, then check your answers."
          done={guidedDone}
          active={activeStep === 3}
          badge="Locked boxes · Fill SDTM text"
          lockedBy={guidedOpen ? undefined : "the how-to video"}
        >
          {CRF_LAB_PAGES.map((page) => (
            <Link
              key={page.formId}
              href={`/lab/${page.formId}/guided`}
              className="home-path__form"
            >
              <FormLabel page={page} />
              {guided.has(page.formId) && (
                <CheckIcon
                  className="home-path__form-check"
                  aria-label="checked"
                />
              )}
            </Link>
          ))}
        </Step>

        <Step
          n={4}
          title="Free annotation"
          description="Place, style and map every annotation yourself, then get graded."
          done={false}
          active={activeStep === 4}
          badge="Full canvas · Place & anchor boxes"
          lockedBy={freeOpen ? undefined : "Guided practice"}
        >
          <Link href="/lab" className="home-path__btn">
            Open the CRF
          </Link>
        </Step>
      </ol>

      <dialog
        ref={dialogRef}
        className="home-video-modal"
        aria-label="How-to video"
        onClose={() => videoRef.current?.pause()}
        onClick={(event) => {
          if (event.target === dialogRef.current) dialogRef.current?.close();
        }}
      >
        <div className="home-video-modal__card">
          <div className="home-video-modal__head">
            <span>{current.title}</span>
            <button
              type="button"
              className="home-video-modal__close"
              aria-label="Close video"
              onClick={() => dialogRef.current?.close()}
            >
              <XIcon aria-hidden />
            </button>
          </div>
          <video
            ref={videoRef}
            src={current.src}
            controls
            playsInline
            preload="metadata"
            onEnded={() => markVideoWatched(current.id)}
          />
        </div>
      </dialog>
    </section>
  );
}

function Step({
  n,
  title,
  description,
  done,
  active,
  preview,
  badge,
  lockedBy,
  children,
}: {
  n: number;
  title: string;
  description: string;
  done: boolean;
  active: boolean;
  preview?: string[];
  badge?: string;
  lockedBy?: string;
  children: ReactNode;
}) {
  const locked = lockedBy !== undefined;
  return (
    <li
      className="home-step"
      data-locked={locked || undefined}
      data-active={active || undefined}
    >
      <div className="home-step__head">
        <span className="home-step__num">{String(n).padStart(2, "0")}</span>
        {locked ? (
          <LockIcon className="home-step__state" aria-label="Locked" />
        ) : done ? (
          <CheckIcon
            className="home-step__state home-step__state--done"
            aria-label="Done"
          />
        ) : null}
      </div>
      <h3 className="home-step__title">{title}</h3>
      {badge && <span className="home-step__badge">{badge}</span>}
      <p className="home-step__desc">{description}</p>
      {preview && (
        <ul className="home-step__preview">
          {preview.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
      {locked ? (
        <p className="home-step__locked">Finish {lockedBy} to unlock</p>
      ) : (
        <div className="home-step__actions">{children}</div>
      )}
    </li>
  );
}

function FormLabel({ page }: { page: CrfLabPage }) {
  return (
    <span className="home-path__form-body">
      <span className="home-path__form-top">
        <span className="home-path__form-id">{page.label}</span>
        <span className="home-path__chips">
          {page.domains.map((domain) => (
            <span key={domain} className="home-path__chip">
              {domain}
            </span>
          ))}
        </span>
      </span>
      <span className="home-path__form-title">{page.title}</span>
    </span>
  );
}
