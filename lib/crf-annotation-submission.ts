/**
 * Pure, client-and-server shared CRF submission helpers. No `server-only`
 * guard here: 06.1-06's client workspace calls isBlankCrfSubmission() too,
 * so client and server agree on the D-08 "blank submission" rule exactly --
 * never two independently-maintained copies of the same policy that could
 * drift apart.
 */

export const CRF_SUBMISSION_LIMITS = {
  maxBodyChars: 524288,
  maxAnnotationsPerForm: 200,
  maxTextLength: 500,
  maxIdLength: 64,
  maxAnchorIdLength: 128,
  maxGeometryAnchors: 1000,
  maxTextRects: 5000,
  maxCoordinate: 100000,
  minFontSize: 6,
  maxFontSize: 36,
} as const;

/**
 * D-08: "a fully blank submission (no annotation boxes placed at all) does
 * not count as complete." Any non-blank submission completes the lesson
 * regardless of score. A box whose only content is whitespace is treated
 * as not placed -- closing the direct-API loophole the vendor UI's own
 * empty-draft discard (layer.js's commit()) already prevents through
 * normal use. Any annotation kind (domain, variable, note) counts as
 * placed once it carries real text.
 */
export function isBlankCrfSubmission(
  forms: Readonly<Record<string, ReadonlyArray<{ text?: unknown }>>>
): boolean {
  for (const list of Object.values(forms)) {
    for (const annotation of list) {
      if (typeof annotation.text === "string" && annotation.text.trim().length > 0) {
        return false;
      }
    }
  }
  return true;
}
