"use client";

import Link from "next/link";
import { useRef, useSyncExternalStore, type ReactNode } from "react";
import { CheckIcon, LockIcon, PlayIcon, XIcon } from "lucide-react";
import { CRF_LAB_PAGES, type CrfLabPage } from "@/lib/crf-lab/pages";
import {
  MSG_GUIDELINE_PAGES,
  loadReadGuidelines,
  subscribeReadGuidelines,
} from "@/lib/crf-lab/guidelines";
import {
  loadGuidedChecked,
  loadVideoWatched,
  markVideoWatched,
  subscribeProgress,
} from "@/lib/crf-lab/progress";

const HOWTO_VIDEO = "/videos/f03-demo.mp4";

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
  const guidedDone = CRF_LAB_PAGES.every((page) => guided.has(page.formId));
  // Strict order: a step opens only when every step before it is done.
  const videoOpen = guidelinesDone;
  const guidedOpen = videoOpen && videoWatched;
  const freeOpen = guidedOpen && guidedDone;

  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  function openVideo() {
    dialogRef.current?.showModal();
    videoRef.current?.play().catch(() => {});
  }

  return (
    <section id="courses" className="home-path">
      <div className="home-path__header">
        <h2 className="home-path__title">Learning path</h2>
        <Link href="/guidelines" className="home-path__pill">
          Graded against CDISC MSG · Guidelines
        </Link>
      </div>
      <ol className="home-path__grid">
        <Step
          n={1}
          title="Guidelines"
          description="Learn the MSG rules for annotating a CRF."
          done={guidelinesDone}
        >
          <Link href="/guidelines" className="home-path__btn">
            Open guidelines
          </Link>
        </Step>

        <Step
          n={2}
          title="How-to video"
          description="Watch a CRF being annotated from start to finish."
          done={videoWatched}
          lockedBy={videoOpen ? undefined : "Guidelines"}
        >
          <button type="button" className="home-path__btn" onClick={openVideo}>
            <PlayIcon aria-hidden /> Watch video
          </button>
        </Step>

        <Step
          n={3}
          title="Guided practice"
          description="Fill in pre-placed annotation boxes, then check your answers."
          done={guidedDone}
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
          badge="Full canvas · Place & anchor boxes"
          lockedBy={freeOpen ? undefined : "Guided practice"}
        >
          {CRF_LAB_PAGES.map((page) => (
            <Link
              key={page.formId}
              href={`/lab/${page.formId}`}
              className="home-path__form"
            >
              <FormLabel page={page} />
            </Link>
          ))}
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
            <span>How-to video</span>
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
            src={HOWTO_VIDEO}
            controls
            playsInline
            preload="metadata"
            onEnded={markVideoWatched}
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
  badge,
  lockedBy,
  children,
}: {
  n: number;
  title: string;
  description: string;
  done: boolean;
  badge?: string;
  lockedBy?: string;
  children: ReactNode;
}) {
  const locked = lockedBy !== undefined;
  return (
    <li className="home-step" data-locked={locked || undefined}>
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
        <span className="home-path__form-id">{page.formId}</span>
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
