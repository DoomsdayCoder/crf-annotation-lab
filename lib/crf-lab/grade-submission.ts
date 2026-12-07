import "server-only";

import { gradeCrfSubmission, overallCrfScore } from "@/lib/crf-grading/grade";
import { validateCrfSubmission } from "@/lib/crf-grading/submission";
import { isBlankCrfSubmission } from "@/lib/crf-annotation-submission";
import { getCrfLabPage } from "@/lib/crf-lab/pages";
import type { CrfSubmitResponse } from "@/lib/types/crf-annotation";

/**
 * Stateless grading for one lab page: validate, refuse a blank submission,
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
  if (!getCrfLabPage(formId)) {
    throw new CrfGradeError("UNKNOWN_PAGE", `Not a lab page: ${formId}`);
  }

  const validation = validateCrfSubmission(submission, [formId]);
  if (!validation.ok) {
    throw new CrfGradeError("INVALID_SUBMISSION", `Invalid submission: ${validation.reason}`);
  }
  const { forms, geometry } = validation.value;

  if (isBlankCrfSubmission(forms)) {
    throw new CrfGradeError("BLANK_SUBMISSION", "Blank submission");
  }

  const reports = gradeCrfSubmission({ formIds: [formId], forms, geometry });
  return { score: overallCrfScore(reports), reports };
}
