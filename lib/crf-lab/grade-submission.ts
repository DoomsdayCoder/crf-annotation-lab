import "server-only";

import { gradeCrfSubmission, overallCrfScore } from "@/lib/crf-grading/grade";
import { validateCrfSubmission } from "@/lib/crf-grading/submission";
import { isBlankCrfSubmission } from "@/lib/crf-annotation-submission";
import { FREE_CRF_FORM_IDS, FREE_CRF_ID } from "@/lib/crf-lab/free-crf";
import { demoFormIds } from "@/lib/crf-lab/demo";
import { getCrfLabPage } from "@/lib/crf-lab/pages";
import type { CrfSubmitResponse } from "@/lib/types/crf-annotation";

/**
 * Stateless grading for one guided page or the whole free CRF: validate, refuse a blank submission,
 * grade, return the client-safe report. Nothing is stored -- the lab has no
 * database; the learner's draft lives in browser localStorage.
 */
export type CrfGradeErrorCode = "UNKNOWN_PAGE" | "INVALID_SUBMISSION" | "BLANK_SUBMISSION";

export class CrfGradeError extends Error {
  readonly code: CrfGradeErrorCode;

  constructor(code: CrfGradeErrorCode, message: string) {
    super(message);
    this.name = "CrfGradeError";
    this.code = code;
  }
}

export function gradeLabSubmission(formId: string, submission: unknown): CrfSubmitResponse {
  // "free" is the whole multi-page free CRF; any other id is one guided page.
  // The hidden demo forms (lib/crf-lab/demo.ts) are graded the same way.
  const demo = demoFormIds(formId);
  const formIds = demo ?? (formId === FREE_CRF_ID ? FREE_CRF_FORM_IDS : [formId]);
  if (!demo && formId !== FREE_CRF_ID && !getCrfLabPage(formId)) {
    throw new CrfGradeError("UNKNOWN_PAGE", `Not a lab page: ${formId}`);
  }

  const validation = validateCrfSubmission(submission, formIds);
  if (!validation.ok) {
    throw new CrfGradeError("INVALID_SUBMISSION", `Invalid submission: ${validation.reason}`);
  }
  const { forms, geometry } = validation.value;

  if (isBlankCrfSubmission(forms)) {
    throw new CrfGradeError("BLANK_SUBMISSION", "Blank submission");
  }

  const reports = gradeCrfSubmission({ formIds, forms, geometry });
  return { score: overallCrfScore(reports), reports };
}
