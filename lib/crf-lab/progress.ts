/**
 * Home page learning-path progress, kept in this browser only (no database).
 * Guidelines read marks live in guidelines.ts; this file adds the other two
 * unlock conditions: both how-to videos watched to the end, and which guided
 * pages have had "Check answers" pressed.
 */
export const HOWTO_VIDEO_IDS = ["guided", "free"] as const;
export type HowToVideoId = (typeof HOWTO_VIDEO_IDS)[number];

const VIDEO_KEY = "crf-lab:howto-video-watched";
const GUIDED_KEY = "crf-lab:guided-checked";

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/** Subscribe to progress changes (for useSyncExternalStore). */
export function subscribeProgress(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function loadVideosWatched(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(VIDEO_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** True once every how-to video has been watched to the end. */
export function loadVideoWatched(): boolean {
  const watched = loadVideosWatched();
  return HOWTO_VIDEO_IDS.every((id) => watched.includes(id));
}

/** Mark one how-to video watched; with no id, mark all of them. */
export function markVideoWatched(id?: HowToVideoId): void {
  if (typeof window === "undefined") return;
  try {
    const ids = id ? [...new Set([...loadVideosWatched(), id])] : [...HOWTO_VIDEO_IDS];
    window.localStorage.setItem(VIDEO_KEY, JSON.stringify(ids));
  } catch {
    // Storage blocked: progress is lost, nothing else.
  }
  notify();
}

export function loadGuidedChecked(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(GUIDED_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function markGuidedChecked(formId: string): void {
  if (typeof window === "undefined") return;
  try {
    const checked = loadGuidedChecked();
    if (!checked.includes(formId)) window.localStorage.setItem(GUIDED_KEY, JSON.stringify([...checked, formId]));
  } catch {
    // Storage blocked: progress is lost, nothing else.
  }
  notify();
}

/** Forget the video and guided marks (guideline read marks: resetReadGuidelines in guidelines.ts). */
export function resetProgress(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(VIDEO_KEY);
    window.localStorage.removeItem(GUIDED_KEY);
  } catch {
    // Storage blocked: nothing was saved anyway.
  }
  notify();
}
