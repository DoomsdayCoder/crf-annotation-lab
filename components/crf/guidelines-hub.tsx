"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ArrowRight, Check } from "lucide-react";
import { GuidelineExampleBox } from "@/components/crf/guideline-example-box";
import { cn } from "@/lib/utils";
import {
  loadReadGuidelines,
  markGuidelineRead,
  MSG_GUIDELINE_PAGES,
  readingMinutes,
  resetReadGuidelines,
  subscribeReadGuidelines,
} from "@/lib/crf-lab/guidelines";

interface RuleRef {
  slug: string;
  rule: number;
}

/** The /guidelines page: topic list on the left, the chosen topic's rules and a cheat sheet on the right. */
export function GuidelinesHub() {
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<RuleRef | null>(null);

  const selected = MSG_GUIDELINE_PAGES.find((page) => page.slug === selectedSlug) ?? null;

  // Read marks live in localStorage; "" on the server so the first render matches.
  const readList = useSyncExternalStore(
    subscribeReadGuidelines,
    () => loadReadGuidelines().join(","),
    () => "",
  );
  const read = new Set(readList ? readList.split(",") : []);
  const total = MSG_GUIDELINE_PAGES.length;

  // The topic shown on the right counts as reviewed.
  useEffect(() => {
    if (selectedSlug) markGuidelineRead(selectedSlug);
  }, [selectedSlug]);

  function select(slug: string) {
    setSelectedSlug(slug);
    setHighlight(null);
  }

  function resetProgress() {
    resetReadGuidelines();
    setSelectedSlug(null);
    setHighlight(null);
  }

  function showRule(ref: RuleRef) {
    setSelectedSlug(ref.slug);
    setHighlight(ref);
  }

  // ↑ / ↓ move between the sections.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      const typing = target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable;
      if (typing || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      const pages = MSG_GUIDELINE_PAGES;
      const at = pages.findIndex((page) => page.slug === selectedSlug);
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = at === -1 ? 0 : (at + step + pages.length) % pages.length;
      setSelectedSlug(pages[next].slug);
      setHighlight(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedSlug]);

  return (
    <>
      <nav className="sticky top-0 z-20 border-b border-white/10 bg-background/60 backdrop-blur-md backdrop-saturate-150">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-3 text-sm">
          <Link href="/" className="text-muted-foreground hover:underline">
            ← Home
          </Link>
          <span className="rounded-full border border-zinc-800 px-2.5 py-0.5 text-xs text-muted-foreground">
            MSG v2.0 Reference
          </span>
        </div>
      </nav>
      <main data-page="guidelines" className="mx-auto w-full max-w-6xl px-6 pb-8">
        <header className="mt-6 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 font-mono text-xs text-zinc-300">
              CDISC SDTM • MSG v2.0
            </span>
            <h1 className="mt-3 text-2xl font-semibold">MSG annotation guidelines</h1>
            <p className="mt-2 text-muted-foreground">
              The basic CDISC SDTM Metadata Submission Guidelines rules for an annotated CRF.
            </p>
          </div>
          <div className="group flex items-center gap-3 rounded-full border border-zinc-800 px-3 py-1 text-xs text-muted-foreground">
            <span className="h-1.5 w-20 overflow-hidden rounded-full bg-zinc-800">
              <span
                className="block h-full rounded-full bg-emerald-500 transition-[width]"
                style={{ width: `${(read.size / total) * 100}%` }}
              />
            </span>
            <span>
              {read.size}/{total} reviewed
            </span>
            <button
              type="button"
              onClick={resetProgress}
              className="opacity-0 transition-opacity group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100"
            >
              Reset progress
            </button>
          </div>
        </header>

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,32rem)_minmax(0,1fr)]">
          <div>
            <ol className="grid gap-2">
              {MSG_GUIDELINE_PAGES.map((page, i) => {
                const active = page.slug === selectedSlug;
                const step = i + 1;
                return (
                  <li key={page.slug}>
                    <button
                      type="button"
                      onClick={() => select(page.slug)}
                      aria-current={active ? "true" : undefined}
                      className={cn(
                        "group flex w-full items-center gap-4 rounded-lg border px-4 py-3.5 text-left transition-colors hover:border-zinc-600",
                        active ? "border-zinc-500 bg-zinc-900/90" : "border-zinc-800 bg-[#111]",
                      )}
                    >
                      <span className="font-mono text-sm text-muted-foreground">
                        {String(step).padStart(2, "0")}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">{page.title}</span>
                          <span className="rounded border border-zinc-700 px-1.5 font-mono text-xs text-zinc-300">
                            {page.tag}
                          </span>
                        </span>
                        <span className="mt-1 block text-sm text-muted-foreground">{page.summary}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
                        <span className="flex w-20 justify-end">
                          {read.has(page.slug) ? (
                            <span className="flex items-center gap-1 text-emerald-400">
                              <Check className="size-3.5" /> Read
                            </span>
                          ) : (
                            <span>~{readingMinutes(page)} min read</span>
                          )}
                        </span>
                        <ArrowRight
                          className={cn(
                            "size-4 transition-transform group-hover:translate-x-0.5",
                            active ? "text-foreground" : "text-zinc-600",
                          )}
                          strokeWidth={active ? 2.75 : 2}
                        />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>

          {selected && (
            <div className="grid gap-6 lg:sticky lg:top-20">
              <section className="rounded-lg border border-zinc-800 bg-[#111] p-6">
                <h2 className="text-xl font-semibold">{selected.title}</h2>
                <ul className="mt-4 grid list-disc gap-2 pl-6">
                  {selected.rules.map((rule, i) => (
                    <li
                      key={rule.text}
                      className={cn(
                        "rounded-md px-2 py-1.5 transition-colors",
                        highlight?.slug === selected.slug && highlight.rule === i && "bg-emerald-500/15 ring-1 ring-emerald-500/60",
                      )}
                    >
                      {rule.text}
                      {rule.examples && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {rule.examples.map((example) => (
                            <GuidelineExampleBox key={example.text} example={example} />
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </section>

              <section>
                <h2 className="text-sm font-semibold">Annotation cheat sheet</h2>
                <p className="mt-1 text-xs text-muted-foreground">Click a box to see the rule behind it.</p>
                <div
                  className="mt-3 grid gap-3 rounded-md border border-slate-300 bg-slate-100 p-4 text-sm text-slate-900 shadow-sm"
                  style={{
                    backgroundImage: "repeating-linear-gradient(to bottom, transparent 0 31px, rgb(203 213 225) 31px 32px)",
                  }}
                >
                  {selected.cheatSheet.map((row) => (
                    <div key={row.boxes[0].text} className="flex flex-wrap items-center gap-2">
                      {row.field && <span>{row.field}</span>}
                      {row.boxes.map((box) => (
                        <button
                          key={box.text}
                          type="button"
                          onFocus={() => showRule({ slug: selected.slug, rule: row.rule })}
                          onClick={() => showRule({ slug: selected.slug, rule: row.rule })}
                          className="rounded-sm"
                        >
                          <GuidelineExampleBox example={box} className="font-mono" />
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{selected.legend}</p>
              </section>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
