/**
 * Pilot-study bookkeeping, kept in this browser only (no database, no login):
 * a random guest ID, the latest scores, and the feedback survey. The
 * "Download my results" button (components/study/) turns it into one CSV the
 * participant sends to the researcher.
 */
import {
  buildResultsCsv,
  resultsFileName,
  type StudyExport,
  type StudyResults,
  type StudySurvey,
} from "@/lib/crf-lab/results-csv";

export const GUEST_KEY = "crf-lab:guest-id";
export const RESULTS_KEY = "crf-lab:results";
export const SURVEY_KEY = "crf-lab:survey";

/** A Free submission scoring at least this overall percent opens the survey (once). */
export const SURVEY_MIN_SCORE = 20;

/** No 0/O or 1/I/L, so an ID read aloud or typed from a screenshot isn't mistaken. */
const ID_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function makeGuestId(random: () => number = Math.random): string {
  let code = "";
  for (let i = 0; i < 4; i++) code += ID_ALPHABET[Math.floor(random() * ID_ALPHABET.length)];
  return `Guest-${code}`;
}

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/** Subscribe to study changes (for useSyncExternalStore). */
export function subscribeStudy(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function read(key: string): unknown {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked or full: the choice lasts until the page is reloaded, nothing else.
  }
  notify();
}

const isScore = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

// Used only when storage is blocked, so one visit still keeps one ID.
let sessionGuestId: string | null = null;

/** The guest ID of this browser; made on first use and kept for good. */
export function getGuestId(): string {
  const saved = read(GUEST_KEY);
  if (typeof saved === "string" && /^Guest-[A-Z0-9]{4}$/.test(saved)) return saved;
  const id = sessionGuestId ?? makeGuestId();
  sessionGuestId = id;
  try {
    window.localStorage.setItem(GUEST_KEY, JSON.stringify(id));
  } catch {
    // Storage blocked: see sessionGuestId.
  }
  return id;
}

export function loadResults(): StudyResults {
  const raw = read(RESULTS_KEY) as { guided?: unknown; free?: unknown } | null;
  const results: StudyResults = { guided: {}, free: null };
  if (typeof raw !== "object" || raw === null) return results;
  if (typeof raw.guided === "object" && raw.guided !== null) {
    for (const [id, score] of Object.entries(raw.guided)) if (isScore(score)) results.guided[id] = score;
  }
  const free = raw.free as { score?: unknown; sections?: unknown } | null;
  if (free && isScore(free.score)) {
    const sections: Record<string, number> = {};
    if (typeof free.sections === "object" && free.sections !== null) {
      for (const [id, score] of Object.entries(free.sections)) if (isScore(score)) sections[id] = score;
    }
    results.free = { score: free.score, sections };
  }
  return results;
}

/** The latest "Check answers" score of a guided page. */
export function recordGuidedScore(formId: string, score: number): void {
  const results = loadResults();
  write(RESULTS_KEY, { ...results, guided: { ...results.guided, [formId]: score } });
}

/** The latest Submit of the free CRF: its score and each section's. */
export function recordFreeResult(free: { score: number; sections: Record<string, number> }): void {
  write(RESULTS_KEY, { ...loadResults(), free });
}

export function loadSurvey(): StudySurvey | null {
  const raw = read(SURVEY_KEY) as Partial<StudySurvey> | null;
  if (typeof raw !== "object" || raw === null) return null;
  if (!Number.isInteger(raw.rating) || raw.rating! < 1 || raw.rating! > 5) return null;
  return {
    rating: raw.rating!,
    liked: typeof raw.liked === "string" ? raw.liked : "",
    disliked: typeof raw.disliked === "string" ? raw.disliked : "",
  };
}

export function saveSurvey(survey: StudySurvey): void {
  write(SURVEY_KEY, survey);
}

/** Snapshots for useSyncExternalStore: primitives, so they are stable between reads. */
export const hasSurvey = (): boolean => loadSurvey() !== null;
export const hasResults = (): boolean => {
  const { guided, free } = loadResults();
  return free !== null || Object.keys(guided).length > 0;
};

/** The survey opens by itself once: after a Free submission scoring 20% or more. */
export function shouldAutoOpenSurvey(score: number): boolean {
  return score >= SURVEY_MIN_SCORE && !hasSurvey();
}

// Whether the survey dialog is showing; it lives in app/layout.tsx so any page can open it.
let surveyOpen = false;
export const isSurveyOpen = (): boolean => surveyOpen;
export function setSurveyOpen(open: boolean): void {
  surveyOpen = open;
  notify();
}

export function buildStudyExport(): StudyExport {
  return { guestId: getGuestId(), results: loadResults(), survey: loadSurvey() };
}

/** Saves the participant's results as one CSV file. */
export function downloadResults(): void {
  const data = buildStudyExport();
  const blob = new Blob([buildResultsCsv(data)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = resultsFileName(data.guestId);
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
