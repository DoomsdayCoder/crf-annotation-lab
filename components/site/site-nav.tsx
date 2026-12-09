"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { DownloadIcon, MessageSquareIcon, MoonIcon, SparklesIcon, SunIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/theme/theme-provider";
import { setChangelogOpen } from "@/lib/crf-lab/changelog";
import { downloadResults, hasResults, hasSurvey, setSurveyOpen, subscribeStudy } from "@/lib/crf-lab/study";
import "./site-nav.css";

/**
 * The navbar every page shares: fixed at the top, logo on the left (links home) followed by the
 * page's breadcrumbs, then optional page actions and the dark/light switch on the right.
 * `glass` fades in the frosted background (the home hero turns it on after stage 4).
 * The fixed bar is 3.5rem tall: pages leave that much room at the top.
 */
export function SiteNav({
  crumbs,
  actions,
  glass = true,
}: {
  crumbs?: ReactNode;
  actions?: ReactNode;
  glass?: boolean;
}) {
  const { theme, setTheme } = useTheme();
  const isDark = theme === "dark";
  // Pilot study: "Give feedback" appears once the survey has been answered (it then no longer
  // opens by itself); "Download my results" once there is a score to save.
  const surveyed = useSyncExternalStore(subscribeStudy, hasSurvey, () => false);
  const hasScores = useSyncExternalStore(subscribeStudy, hasResults, () => false);

  return (
    <nav className="site-nav" data-glass={glass || undefined} aria-label="Main">
      <div className="site-nav__left">
        <Link href="/" className="site-nav__brand">
          <span className="site-nav__brand-main">CRF</span> Annotation Lab
        </Link>
        {crumbs}
      </div>
      <div className="site-nav__right">
        {actions}
        {hasScores && (
          <Button type="button" variant="outline" size="lg" onClick={downloadResults}>
            <DownloadIcon aria-hidden />
            Download my results
          </Button>
        )}
        {surveyed && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="site-nav__feedback"
            onClick={() => setSurveyOpen(true)}
          >
            <MessageSquareIcon aria-hidden />
            Give feedback
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="site-nav__whatsnew"
          onClick={() => setChangelogOpen(true)}
        >
          <SparklesIcon aria-hidden />
          What&apos;s new
        </Button>
        <button
          type="button"
          role="switch"
          aria-checked={isDark}
          aria-label="Dark theme"
          className="theme-switch"
          onClick={() => setTheme(isDark ? "light" : "dark")}
        >
          <SunIcon className="theme-switch__icon theme-switch__icon--sun" aria-hidden />
          <MoonIcon className="theme-switch__icon theme-switch__icon--moon" aria-hidden />
          <span className="theme-switch__thumb" />
        </button>
      </div>
    </nav>
  );
}
