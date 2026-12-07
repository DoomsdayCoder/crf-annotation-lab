"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { MoonIcon, SunIcon } from "lucide-react";
import "./home.css";

type HomeTheme = "dark" | "light";

/** Home page only: hero (headline, Get Started, demo video) + dark/light toggle around the rest of the page. */
export function HomeShell({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<HomeTheme>("dark");
  const videoRef = useRef<HTMLVideoElement>(null);

  // React sets `muted` as a property, not an attribute, so force it before playing (browsers only autoplay muted video).
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    video.play().catch(() => {});
  }, []);

  const isDark = theme === "dark";

  return (
    <div className="home-shell" data-theme={theme}>
      <div className="home-shell__toggle">
        <button
          type="button"
          role="switch"
          aria-checked={isDark}
          aria-label="Dark theme"
          className="home-switch"
          onClick={() => setTheme(isDark ? "light" : "dark")}
        >
          <SunIcon
            className="home-switch__icon home-switch__icon--sun"
            aria-hidden
          />
          <MoonIcon
            className="home-switch__icon home-switch__icon--moon"
            aria-hidden
          />
          <span className="home-switch__thumb" />
        </button>
      </div>

      <section className="home-hero">
        <div className="home-hero__text">
          <h1 className="home-hero__title">
            From blank form to{" "}
            <span className="home-hero__accent">
              <span className="home-hero__nowrap">submission-ready</span> aCRF.
            </span>
          </h1>
          <p className="home-hero__subtitle">
            A hands-on lab for learning SDTM annotation, step by step.
          </p>
          <a
            href="#courses"
            className="home-hero__cta"
            onClick={(event) => {
              event.preventDefault();
              document
                .getElementById("courses")
                ?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          >
            Get Started
          </a>
          <SampleAcrf />
        </div>
        <div className="home-hero__video">
          <video
            ref={videoRef}
            src="/videos/f03-demo.mp4"
            autoPlay
            muted
            playsInline
            preload="auto"
          />
        </div>
      </section>

      {children}
    </div>
  );
}

/** Static, non-interactive sample of an annotated CRF snippet (AE, not one of the graded pages). */
function SampleAcrf() {
  return (
    <figure className="home-sample" aria-label="Sample annotated CRF">
      <figcaption className="home-sample__caption">Sample aCRF</figcaption>
      <div className="home-sample__sheet">
        <div className="home-sample__head">
          <span>Adverse Events</span>
          <span className="home-sample__box home-sample__box--domain">
            AE (Adverse Events)
          </span>
        </div>
        <div className="home-sample__row">
          <span>Adverse event term</span>
          <span className="home-sample__line" />
          <span className="home-sample__box">AETERM</span>
        </div>
        <div className="home-sample__row">
          <span>Start date</span>
          <span className="home-sample__line" />
          <span className="home-sample__box">AESTDTC</span>
        </div>
        <div className="home-sample__row">
          <span>Severity</span>
          <span className="home-sample__opts">○ Mild ○ Moderate ○ Severe</span>
          <span className="home-sample__box">AESEV</span>
        </div>
      </div>
    </figure>
  );
}
