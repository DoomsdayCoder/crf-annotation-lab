"use client";

import { useEffect, useSyncExternalStore, type ComponentType } from "react";
import {
  CopyIcon,
  KeyboardIcon,
  MessageSquareHeartIcon,
  RocketIcon,
  RotateCcwIcon,
  SparklesIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import {
  formatChangelogDate,
  isChangelogOpen,
  latestVersion,
  loadLastSeen,
  parseKeys,
  saveLastSeen,
  setChangelogOpen,
  shouldShowChangelog,
  subscribeChangelog,
  visibleReleases,
  type ChangelogIconName,
} from "@/lib/crf-lab/changelog";

const ICONS: Record<ChangelogIconName, ComponentType<{ className?: string }>> = {
  keyboard: KeyboardIcon,
  copy: CopyIcon,
  "rotate-ccw": RotateCcwIcon,
  "message-square-heart": MessageSquareHeartIcon,
  sparkles: SparklesIcon,
};

const Key = ({ children }: { children: string }) => (
  <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-b-2 border-border bg-muted px-1.5 align-middle font-mono text-[11px] font-semibold text-foreground">
    {children}
  </kbd>
);

/** Text with its [Key] parts shown as key badges. */
function RichText({ value }: { value: string }) {
  return (
    <>
      {parseKeys(value).map((segment, i) =>
        segment.type === "text" ? (
          <span key={i}>{segment.text}</span>
        ) : (
          <span key={i} className="mx-0.5 inline-flex items-center gap-0.5 whitespace-nowrap">
            {segment.keys.map((key, k) => (
              <span key={k} className="inline-flex items-center gap-0.5">
                {k > 0 && <span className="text-xs text-muted-foreground">+</span>}
                <Key>{key}</Key>
              </span>
            ))}
          </span>
        )
      )}
    </>
  );
}

/** Header art: sparkles, rings and a squiggle in the theme's pop colours. */
function HeaderArt() {
  return (
    <svg aria-hidden viewBox="0 0 420 120" className="pointer-events-none absolute inset-0 size-full" preserveAspectRatio="xMaxYMid slice">
      <circle cx="372" cy="22" r="46" fill="none" stroke="var(--pop-magenta)" strokeWidth="2" opacity="0.5" />
      <circle cx="372" cy="22" r="28" fill="none" stroke="var(--pop-orange)" strokeWidth="2" opacity="0.5" />
      <path d="M300 96c18-18 34 18 52 0s34 18 52 0" fill="none" stroke="var(--pop-cyan)" strokeWidth="3" strokeLinecap="round" opacity="0.6" />
      <path d="M268 28l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="var(--pop-yellow)" />
      <path d="M392 78l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="var(--pop-magenta)" />
      <circle cx="330" cy="36" r="4" fill="var(--pop-orange)" />
      <circle cx="244" cy="86" r="3" fill="var(--pop-cyan)" />
      <rect x="308" y="62" width="9" height="9" rx="2" fill="var(--pop-yellow)" transform="rotate(20 312 66)" />
    </svg>
  );
}

/**
 * The "What's new" changelog (lib/crf-lab/changelog.json). Mounted once in app/layout.tsx so it
 * can open on any page: by itself when this browser has not seen the newest version, and from
 * the navbar's "What's new" button. Closing it, by "Got it" or otherwise, saves the version.
 */
export function WhatsNewDialog() {
  const open = useSyncExternalStore(subscribeChangelog, isChangelogOpen, () => false);

  useEffect(() => {
    if (shouldShowChangelog(loadLastSeen(), latestVersion())) setChangelogOpen(true);
  }, []);

  function onOpenChange(next: boolean) {
    if (!next) {
      const version = latestVersion();
      if (version) saveLastSeen(version);
    }
    setChangelogOpen(next);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg gap-0 overflow-hidden p-0">
        <div className="relative flex items-center gap-3 overflow-hidden border-b border-border bg-[linear-gradient(120deg,color-mix(in_srgb,var(--pop-magenta)_22%,transparent),color-mix(in_srgb,var(--pop-orange)_14%,transparent)_60%,transparent)] px-5 py-5">
          <HeaderArt />
          <div className="relative flex size-12 shrink-0 items-center justify-center rounded-xl bg-[image:var(--theme-gradient)] text-white shadow-md ring-1 ring-white/20">
            <RocketIcon className="size-6" />
          </div>
          <div className="relative flex flex-col gap-0.5">
            <DialogTitle className="text-lg">What&apos;s new</DialogTitle>
            <DialogDescription>Fresh changes to the CRF Annotation Lab.</DialogDescription>
          </div>
        </div>

        <div className="flex max-h-[55vh] flex-col gap-3 overflow-y-auto p-5">
          {visibleReleases().map((release, index) => (
            <section key={release.version} className="flex flex-col gap-3 rounded-lg border border-border bg-muted/40 p-3.5">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold">v{release.version}</h3>
                <span className="text-xs text-muted-foreground">{formatChangelogDate(release.date)}</span>
                {index === 0 && (
                  <span className="ml-auto rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold tracking-wide text-primary-foreground uppercase">
                    Latest
                  </span>
                )}
              </div>
              <ul className="flex flex-col gap-3">
                {release.features.map((feature, i) => {
                  const Icon = ICONS[feature.icon as ChangelogIconName] ?? SparklesIcon;
                  return (
                    <li key={i} className="flex gap-2.5">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary">
                        <Icon className="size-4" />
                      </span>
                      <div className="flex flex-col gap-0.5">
                        <p className="text-sm font-medium">
                          <RichText value={feature.title} />
                        </p>
                        <p className="text-xs text-muted-foreground">
                          <RichText value={feature.text} />
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>

        <DialogFooter className="border-t border-border px-5 py-3">
          <Button type="button" onClick={() => onOpenChange(false)}>
            Got it
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
