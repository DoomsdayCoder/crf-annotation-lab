import { isValidAnnotation } from "@/lib/crf-trainer/annotate/store.js";
import { FREE_CRF } from "@/lib/crf-lab/free-crf";
import type { CrfAnnotationsByForm } from "@/lib/types/crf-annotation";

/**
 * Browser-only draft storage: the lab has no database, so the free CRF's
 * annotations (every page together) are kept in localStorage under one key.
 * Every read re-validates each entry, so a hand-edited or stale value can't
 * break the workspace.
 */
export const FREE_DRAFT_KEY = FREE_CRF.draftKey;

export function loadDraft(
  key: string = FREE_DRAFT_KEY,
  formIds: readonly string[] = FREE_CRF.formIds
): CrfAnnotationsByForm | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return parseDraft(JSON.parse(raw), formIds);
  } catch {
    return null;
  }
}

export function saveDraft(
  forms: CrfAnnotationsByForm,
  key: string = FREE_DRAFT_KEY,
  formIds: readonly string[] = FREE_CRF.formIds
): void {
  if (typeof window === "undefined") return;
  try {
    const kept: CrfAnnotationsByForm = {};
    for (const formId of formIds) {
      if ((forms[formId] ?? []).length > 0) kept[formId] = forms[formId];
    }
    if (Object.keys(kept).length === 0) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(kept));
  } catch {
    // Storage full or blocked (private mode): the workspace keeps working,
    // only the reload-survival is lost.
  }
}

/** Keeps only valid annotations, each under the form it belongs to. */
export function parseDraft(raw: unknown, formIds: readonly string[]): CrfAnnotationsByForm | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const result: CrfAnnotationsByForm = {};
  for (const formId of formIds) {
    const value = (raw as Record<string, unknown>)[formId];
    if (!Array.isArray(value)) continue;
    const valid = value.filter(
      (entry) => isValidAnnotation(entry) && (entry as { formId?: unknown }).formId === formId
    );
    if (valid.length > 0) result[formId] = valid as CrfAnnotationsByForm[string];
  }
  return Object.keys(result).length > 0 ? result : null;
}
