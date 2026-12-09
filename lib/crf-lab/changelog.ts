/**
 * The "What's new" changelog. To announce a release, add an entry at the TOP of changelog.json
 * (newest first): the current version is simply the first entry. Everyone whose browser last
 * saw a different version gets the modal once, on whatever page they land on first
 * (components/site/whats-new-dialog.tsx); the navbar's "What's new" button reopens it.
 *
 * Inside a feature's title or text, put keys in square brackets: "press [Ctrl+C], then [Ctrl+V]"
 * shows key badges (a "+" splits one shortcut into several keys). `date` is YYYY-MM-DD.
 * `icon` is one of CHANGELOG_ICON_NAMES.
 */
import changelogData from "@/lib/crf-lab/changelog.json";

export const CHANGELOG_ICON_NAMES = [
  "keyboard",
  "copy",
  "rotate-ccw",
  "message-square-heart",
  "sparkles",
] as const;
export type ChangelogIconName = (typeof CHANGELOG_ICON_NAMES)[number];

export interface ChangelogFeature {
  icon: string;
  title: string;
  text: string;
}
export interface ChangelogRelease {
  version: string;
  date: string;
  features: ChangelogFeature[];
}

export const CHANGELOG: readonly ChangelogRelease[] = changelogData;

/** How many of the newest releases the modal shows; the rest stay in the file. */
export const CHANGELOG_SHOWN = 2;

export const LAST_SEEN_KEY = "crf-lab:changelog-seen";

/** The version of the newest release, or null when the file is empty. */
export function latestVersion(releases: readonly ChangelogRelease[] = CHANGELOG): string | null {
  return releases[0]?.version ?? null;
}

export function visibleReleases(
  releases: readonly ChangelogRelease[] = CHANGELOG,
  count: number = CHANGELOG_SHOWN
): ChangelogRelease[] {
  return releases.slice(0, count);
}

/** The modal opens by itself when the newest version is not the one this browser last saw. */
export function shouldShowChangelog(lastSeen: string | null, latest: string | null): boolean {
  return latest !== null && lastSeen !== latest;
}

export type RichSegment = { type: "text"; text: string } | { type: "keys"; keys: string[] };

/** Splits "press [Ctrl+C], then [V]" into text and key groups. Empty brackets stay as text. */
export function parseKeys(input: string): RichSegment[] {
  const segments: RichSegment[] = [];
  const push = (segment: RichSegment) => {
    const last = segments[segments.length - 1];
    if (segment.type === "text" && last?.type === "text") last.text += segment.text;
    else segments.push(segment);
  };
  let from = 0;
  for (const match of input.matchAll(/\[([^[\]]*)\]/g)) {
    const keys = match[1].split("+").map((k) => k.trim()).filter(Boolean);
    if (match.index > from) push({ type: "text", text: input.slice(from, match.index) });
    push(keys.length ? { type: "keys", keys } : { type: "text", text: match[0] });
    from = match.index + match[0].length;
  }
  if (from < input.length) push({ type: "text", text: input.slice(from) });
  return segments;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** "2026-12-09" -> "9 December 2026" (fixed English, so the server and browser agree). */
export function formatChangelogDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return iso;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}

// ---- Browser state: the last version seen, and whether the modal is showing ----

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export function subscribeChangelog(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function loadLastSeen(): string | null {
  try {
    return window.localStorage.getItem(LAST_SEEN_KEY);
  } catch {
    return null;
  }
}

export function saveLastSeen(version: string): void {
  try {
    window.localStorage.setItem(LAST_SEEN_KEY, version);
  } catch {
    // Storage blocked: the modal may show again on the next load, nothing else.
  }
}

let changelogOpen = false;
export const isChangelogOpen = (): boolean => changelogOpen;
export function setChangelogOpen(open: boolean): void {
  changelogOpen = open;
  notify();
}
