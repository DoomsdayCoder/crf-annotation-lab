"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "@/components/theme/theme-provider";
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
