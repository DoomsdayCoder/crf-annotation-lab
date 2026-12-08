/**
 * Pure, client-safe CRF workspace helpers used by `CrfAnnotationPanel`
 * (app/course/_components/lesson/crf-annotation-panel.tsx) to narrow the
 * vendor store's exported forms down to the lesson's own forms.
 *
 * No `server-only` import and no `lib/crf-grading` import -- everything
 * here runs in the browser, operating only on the already-client-safe
 * `CrfAnnotationsByForm` shape (lib/types/crf-annotation.ts).
 */

import type { CrfAnnotationsByForm } from "@/lib/types/crf-annotation";

/**
 * Narrows a learner's full exported store (every form they have ever
 * touched, including one imported from a backup JSON file) down to only
 * the lesson's own authored `formIds`, dropping any form with an empty
 * annotation list. A learner who imports a backup containing other forms
 * is never refused client-side for it -- the server independently re-scopes
 * the submission to the same `formIds` list (06.1-04's
 * `validateCrfSubmission()`).
 */
export function pickLessonForms(
  all: CrfAnnotationsByForm,
  formIds: readonly string[]
): CrfAnnotationsByForm {
  const result: CrfAnnotationsByForm = {};
  for (const formId of formIds) {
    const list = all[formId];
    if (Array.isArray(list) && list.length > 0) {
      result[formId] = list;
    }
  }
  return result;
}
