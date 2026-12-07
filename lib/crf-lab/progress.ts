/**
 * Home page learning-path progress, kept in this browser only (no database).
 * Guidelines read marks live in guidelines.ts; this file adds the other two
 * unlock conditions: the how-to video watched to the end, and which guided
 * pages have had "Check answers" pressed.
 */
const VIDEO_KEY = "crf-lab:howto-video-watched";
const GUIDED_KEY = "crf-lab:guided-checked";

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/** Subscribe to progress changes (for useSyncExternalStore). */
export function subscribeProgress(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function loadVideoWatched(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(VIDEO_KEY) === "1";
  } catch {
    return false;
  }
}

export function markVideoWatched(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(VIDEO_KEY, "1");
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
