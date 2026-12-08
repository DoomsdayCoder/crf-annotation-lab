"use client";

import { useState, type ReactNode } from "react";
import { SiteNav } from "@/components/site/site-nav";
import { ScrollHero } from "./scroll-hero";
import "./home.css";

/** Home page only: the shared navbar (glass once the hero reaches stage 4), the scroll-animated hero and a footer. */
export function HomeShell({ children }: { children: ReactNode }) {
  const [heroDone, setHeroDone] = useState(false);

  return (
    <div className="home-shell">
      <SiteNav glass={heroDone} />

      <ScrollHero onDoneChange={setHeroDone} />

      {children}

      <footer className="home-footer">
        <a
          href="https://github.com/DoomsdayCoder"
          target="_blank"
          rel="noopener noreferrer"
        >
          © 2026 DoomsdayCoder
        </a>
      </footer>
    </div>
  );
}
