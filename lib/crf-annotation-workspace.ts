/**
 * Pure, client-safe CRF workspace helpers used by `CrfAnnotationPanel`
 * (app/course/_components/lesson/crf-annotation-panel.tsx) to turn the
 * vendor store's exported forms and the server's graded reports into the
 * markup the vendor-owned report body renders.
 *
 * No `server-only` import and no `lib/crf-grading` import -- everything
 * here runs in the browser, operating only on already-client-safe
 * `CrfReportView`/`CrfAnnotationsByForm` shapes (lib/types/crf-annotation.ts)
 * and the vendor's own pure renderer (lib/crf-trainer/ui/report.js).
 */

import { renderReport } from "@/lib/crf-trainer/ui/report.js";
import { esc } from "@/lib/crf-trainer/crf/renderer.js";
import type { CrfAnnotationsByForm, CrfReportView, CrfRuleCatalog } from "@/lib/types/crf-annotation";

/** Minimal per-form metadata `buildCrfReportHtml()`/`crfReportTitle()` need
 *  to label a report -- the same `{ number, title }` pair every `CrfFormData`
 *  entry carries, keyed by `formId`. */
export type CrfFormMeta = Readonly<Record<string, { number: number; title: string }>>;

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

/**
 * Builds the HTML the vendor-owned `.report-panel__body` renders. For a
 * single-form submission (the 06.1 pilot's only real case) this is exactly
 * the vendor's own `renderReport()` output, with no form header -- a
 * single-page submission never needs to say which form it is. For a future
 * multi-form lesson, each report is prefixed with a `rpt__form-head` row
 * naming the form ("Form N: title", escaped) and its own overall
 * percentage (main.js's `checkAllPilotForms()` precedent, lines 111-115).
 *
 * `ruleRefs` (an id -> `{ ref?, description }` catalog, `getCrfRuleRefs()`
 * on the server) is reshaped into the vendor rules catalog
 * `{ rules: { [id]: { ref, description } } }` `renderReport()` expects --
 * `description` feeds report.js's per-finding "Why?" disclosure (D-07).
 * `fieldNames` (anchor id -> plain field name) is what each row's "?" hint
 * reveals in place of the raw field id.
 */
export function buildCrfReportHtml(
  reports: readonly CrfReportView[],
  formsById: CrfFormMeta,
  ruleRefs: Readonly<CrfRuleCatalog>,
  fieldNames: Readonly<Record<string, string>> = {}
): string {
  const catalog = {
    fieldNames,
    rules: Object.fromEntries(
      Object.entries(ruleRefs).map(([id, rule]) => [
        id,
        { ref: rule.ref, description: rule.description },
      ])
    ),
  };

  if (reports.length <= 1) {
    const [only] = reports;
    return only ? renderReport(only, catalog) : "";
  }

  return reports
    .map((report) => {
      const meta = formsById[report.formId];
      const label = meta ? `Form ${meta.number}: ${esc(meta.title)}` : esc(report.formId);
      const head = `<div class="rpt__form-head"><span>${label}</span><span>${report.score.overall}%</span></div>`;
      return `${head}${renderReport(report, catalog)}`;
    })
    .join("");
}

/**
 * The report panel's title for a submission result: "Form N: title" for a
 * single-form submission, or "Submission report — <score>%" once more than
 * one form is graded in the same submission.
 */
export function crfReportTitle(
  reports: readonly CrfReportView[],
  formsById: CrfFormMeta,
  score: number
): string {
  if (reports.length === 1) {
    const [only] = reports;
    const meta = formsById[only.formId];
    return meta ? `Form ${meta.number}: ${meta.title}` : only.formId;
  }
  return `Submission report — ${score}%`;
}
