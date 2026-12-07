import { isValidAnnotation } from "@/lib/crf-trainer/annotate/store.js";
import type { CrfAnnotationsByForm } from "@/lib/types/crf-annotation";

/**
 * Browser-only draft storage: the lab has no database, so a page's
 * annotations are kept in localStorage under one key per form. Every read
 * re-validates each entry, so a hand-edited or stale value can't break
 * the workspace.
 */
const KEY_PREFIX = "crf-lab:annotations:";

export function draftKey(formId: string): string {
  return `${KEY_PREFIX}${formId}`;
}

export function loadDraft(formId: string): CrfAnnotationsByForm | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(draftKey(formId));
    if (!raw) return null;
    return parseDraft(JSON.parse(raw), formId);
  } catch {
    return null;
  }
}

export function saveDraft(formId: string, forms: CrfAnnotationsByForm): void {
  if (typeof window === "undefined") return;
  try {
    const list = forms[formId] ?? [];
    if (list.length === 0) window.localStorage.removeItem(draftKey(formId));
    else window.localStorage.setItem(draftKey(formId), JSON.stringify({ [formId]: list }));
  } catch {
    // Storage full or blocked (private mode): the workspace keeps working,
    // only the reload-survival is lost.
  }
}

/** Keeps only valid annotations that belong to `formId`. */
export function parseDraft(raw: unknown, formId: string): CrfAnnotationsByForm | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const value = (raw as Record<string, unknown>)[formId];
  if (!Array.isArray(value)) return null;
  const valid = value.filter(
    (entry) => isValidAnnotation(entry) && (entry as { formId?: unknown }).formId === formId
  );
  return valid.length > 0 ? { [formId]: valid as CrfAnnotationsByForm[string] } : null;
}
