import { NextResponse } from "next/server";
import { gradeLabSubmission, CrfGradeError } from "@/lib/crf-lab/grade-submission";
import { CRF_SUBMISSION_LIMITS } from "@/lib/crf-annotation-submission";

/**
 * Grades one lab page's annotations and returns the report. Stateless: no
 * login, nothing stored. Refusals: oversized body (413), non-JSON (400),
 * unknown page (404), malformed or blank submission (400).
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ formId: string }> }
) {
  const { formId } = await params;

  // Check the declared length first, then the real length -- a client can
  // omit or lie about content-length.
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > CRF_SUBMISSION_LIMITS.maxBodyChars) {
    return errorResponse("Submission is too large.", 413);
  }
  const raw = await request.text();
  if (raw.length > CRF_SUBMISSION_LIMITS.maxBodyChars) {
    return errorResponse("Submission is too large.", 413);
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return errorResponse("Request body must be JSON.", 400);
  }

  try {
    return NextResponse.json(gradeLabSubmission(formId, body));
  } catch (err) {
    if (err instanceof CrfGradeError) {
      switch (err.code) {
        case "UNKNOWN_PAGE":
          return errorResponse("CRF page not found.", 404);
        case "INVALID_SUBMISSION":
          return errorResponse("This submission isn't a valid annotation set.", 400);
        case "BLANK_SUBMISSION":
          return errorResponse(
            "You haven't placed any annotations yet — add at least one before submitting.",
            400
          );
      }
    }
    console.error("[api/crf/grade] failed:", err);
    return errorResponse("Couldn't grade your submission — try again.", 500);
  }
}

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}
