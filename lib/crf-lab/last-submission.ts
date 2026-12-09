/**
 * The last graded submission, kept in this browser only (no database), so a
 * student who comes back sees their score and per-row results without
 * submitting again, and a submit with nothing changed is not graded again.
 *
 * Separate from lib/crf-lab/study.ts: that file keeps just the numbers the
 * results CSV needs; this one keeps what the panels need to redraw the grade.
 */
import type { GuidedBoxNote, GuidedBoxStatus } from "@/lib/crf-lab/guided";
import type { CrfReportView } from "@/lib/types/crf-annotation";

export const FREE_SUBMISSION_KEY = "crf-lab:last-submission:free";
export const guidedSubmissionKey = (formId: string) => `crf-lab:last-submission:guided:${formId}`;

function readJson(key: string): unknown {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the grade shows until the page is closed, nothing else.
  }
}

const isScore = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

// ---------- free mode ----------

export interface FreeSubmission {
  /** The annotations that were graded, as a string to compare against later. */
  signature: string;
  score: number;
  reports: CrfReportView[];
}

/** JSON with sorted keys, so the same annotations always give the same string. */
export function submissionSignature(forms: unknown): string {
  return JSON.stringify(forms, (_key, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : value
  );
}

export function saveFreeSubmission(submission: FreeSubmission): void {
  writeJson(FREE_SUBMISSION_KEY, submission);
}

/**
 * The saved free submission, or null when there is none or it no longer fits
 * the CRF (its pages differ from `formIds`, e.g. after the form was changed).
 */
export function loadFreeSubmission(formIds: readonly string[]): FreeSubmission | null {
  const raw = readJson(FREE_SUBMISSION_KEY) as Partial<FreeSubmission> | null;
  if (typeof raw !== "object" || raw === null) return null;
  if (typeof raw.signature !== "string" || !isScore(raw.score) || !Array.isArray(raw.reports)) return null;
  const saved = raw.reports.map((r) => (r as { formId?: unknown } | null)?.formId);
  if (saved.length !== formIds.length || formIds.some((id, i) => saved[i] !== id)) return null;
  return { signature: raw.signature, score: raw.score, reports: raw.reports as CrfReportView[] };
}

// ---------- guided mode ----------

export interface GuidedSubmission {
  score: number;
  /** What was typed in each filled box when it was checked (trimmed). */
  values: Record<string, string>;
  statuses: Record<string, GuidedBoxStatus>;
  /** Why each box isn't right; absent in saves made before the left panel explained results. */
  notes?: Record<string, GuidedBoxNote>;
}

/** The typed answers as they are graded: trimmed, empty boxes left out. */
export function guidedSubmittedValues(
  blanks: ReadonlyArray<{ id: string }>,
  values: Readonly<Record<string, string>>
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const b of blanks) {
    const text = (values[b.id] ?? "").trim();
    if (text) out[b.id] = text;
  }
  return out;
}

export function sameGuidedValues(
  a: Readonly<Record<string, string>>,
  b: Readonly<Record<string, string>>
): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
}

/**
 * The saved marks of the boxes that still hold what was checked. A box edited
 * since then loses its mark, the same as editing it right after a check does.
 */
export function guidedStatusesStillValid(
  blanks: ReadonlyArray<{ id: string }>,
  submitted: GuidedSubmission,
  values: Readonly<Record<string, string>>
): Record<string, GuidedBoxStatus> {
  const current = guidedSubmittedValues(blanks, values);
  const out: Record<string, GuidedBoxStatus> = {};
  for (const b of blanks) {
    const status = submitted.statuses[b.id];
    if (status && (current[b.id] ?? "") === (submitted.values[b.id] ?? "")) out[b.id] = status;
  }
  return out;
}

/** The saved notes of the boxes whose mark is still shown. */
export function guidedNotesStillValid(
  submitted: GuidedSubmission,
  statuses: Readonly<Record<string, GuidedBoxStatus>>
): Record<string, GuidedBoxNote> {
  return Object.fromEntries(Object.entries(submitted.notes ?? {}).filter(([id]) => id in statuses));
}

export function saveGuidedSubmission(formId: string, submission: GuidedSubmission): void {
  writeJson(guidedSubmissionKey(formId), submission);
}

export function clearGuidedSubmission(formId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(guidedSubmissionKey(formId));
  } catch {
    // Storage blocked: nothing was saved to clear.
  }
}

export function loadGuidedSubmission(formId: string): GuidedSubmission | null {
  const raw = readJson(guidedSubmissionKey(formId)) as Partial<GuidedSubmission> | null;
  if (typeof raw !== "object" || raw === null) return null;
  const { score, values, statuses, notes } = raw;
  if (!isScore(score)) return null;
  if (typeof values !== "object" || values === null || Array.isArray(values)) return null;
  if (typeof statuses !== "object" || statuses === null || Array.isArray(statuses)) return null;
  return {
    score,
    values: Object.fromEntries(Object.entries(values).filter(([, v]) => typeof v === "string")),
    statuses: statuses as Record<string, GuidedBoxStatus>,
    notes: readNotes(notes),
  };
}

/** The saved notes that still look like notes; anything else is dropped. */
function readNotes(raw: unknown): Record<string, GuidedBoxNote> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return {};
  const out: Record<string, GuidedBoxNote> = {};
  for (const [id, note] of Object.entries(raw)) {
    const n = note as Partial<GuidedBoxNote> | null;
    if (typeof n?.wrote !== "string" || typeof n.what !== "string") continue;
    out[id] = { wrote: n.wrote, what: n.what };
    for (const key of ["why", "ref", "fix"] as const) if (typeof n[key] === "string") out[id][key] = n[key];
  }
  return out;
}
