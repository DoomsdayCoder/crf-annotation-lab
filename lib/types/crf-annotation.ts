/**
 * Client-safe CRF annotation, geometry, form and report types shared by the
 * CRF-annotation trainer's client UI and its server-only grading wrapper
 * (lib/crf-grading/grade.ts, lib/crf-grading/submission.ts).
 *
 * SDTM layer only -- no raw/EDC layer and no mode field exists anywhere in
 * this union (D-01, D-02). The "View" suffix marks a client-safe shape,
 * mirroring lib/types/quiz.ts's naming convention.
 */

export type CrfAnnotationKind = "domain" | "variable" | "note";

export interface CrfAnnotationStyle {
  fill: string;
  textColor: string;
  bold: boolean;
  border: "solid" | "dashed";
  fontSize: number;
}

export interface CrfRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type CrfAnchorMethod = "page" | "leader" | "nearest";

/** The vendor annotation store's record shape
 *  (lib/crf-trainer/annotate/store.js's isValidAnnotation()/exportAll()). */
export interface CrfAnnotation {
  id: string;
  formId: string;
  kind: CrfAnnotationKind;
  text: string;
  anchorId: string | null;
  anchorMethod?: CrfAnchorMethod | null;
  rect: CrfRect;
  style: CrfAnnotationStyle;
}

/** The vendor store's exportAll().forms shape -- also the persisted shape. */
export type CrfAnnotationsByForm = Record<string, CrfAnnotation[]>;

/** The vendor buildSnapshot().geometry shape -- client-measured, passed
 *  through as part of a submission for the soft (non-gating) L3 layout
 *  checks. */
export interface CrfGeometry {
  page: { w: number; h: number; contentBox: Partial<CrfRect> };
  anchors: Record<string, CrfRect>;
  textRects: CrfRect[];
}

export interface CrfSubmissionPayload {
  forms: CrfAnnotationsByForm;
  geometry: Record<string, CrfGeometry>;
}

/** One forms.json entry, passed opaque to the vendor renderer. Not secret
 *  (RESEARCH.md Architectural Responsibility Map) but resolved server-side
 *  so the 40-form file is only ever sent for an authored, accessible lesson. */
export interface CrfFormData {
  formId: string;
  number: number;
  title: string;
  [key: string]: unknown;
}

export interface CrfFactView {
  special: "notSubmitted" | "relrec" | null;
  var: string | null;
  value: string | null;
  ctx: Record<string, string> | null;
  supp: string | null;
}

export interface CrfAcceptView {
  notSubmitted?: true;
  facts?: Array<{ var: string; value?: string; supp?: string; ctx?: Record<string, string> }>;
}

export type CrfMappingResultView =
  | "correct"
  | "partial"
  | "wrong"
  | "missing"
  | "extra"
  | "inconsistent";

export interface CrfMappingRowView {
  anchorId: string;
  result: CrfMappingResultView;
  facts: CrfFactView[];
  /** Present ONLY on a correct row the learner actually annotated (see
   *  toClientSafeMappingRow() in lib/crf-grading/grade.ts) -- never on a
   *  wrong/missing/partial/extra/inconsistent row, and never on an
   *  un-annotated optional anchor the vendor grader marks "correct" by
   *  default. Narrowed to the non-sensitive status tag and the accepted
   *  fact-sets of the SAME answer the learner already gave -- the full
   *  answer-key entry (domain, collected, noteContains, optional, ...)
   *  never reaches this type. */
  entry?: { status: string | null; accept: CrfAcceptView[] };
}

export interface CrfFindingView {
  id: string;
  severity: "hard" | "soft";
  message: string;
  anchorId?: string;
  annId?: string;
}

export interface CrfParseErrorView {
  anchorId: string;
  id: string;
  text: string;
  error: string;
}

export interface CrfScoreView {
  overall: number;
  l1: number;
  l2Hard: number;
  l2SoftAndL3: number;
  l1Total: number;
}

export interface CrfReportView {
  formId: string;
  score: CrfScoreView;
  mapping: CrfMappingRowView[];
  parseErrors: CrfParseErrorView[];
  conventions: CrfFindingView[];
  layout: CrfFindingView[];
}

export interface CrfSubmitResponse {
  score: number;
  reports: CrfReportView[];
}

/** One rule's client-safe info: the rule id's MSG reference and its
 *  authored paraphrase (D-07). `ref` is absent for layout (L-*) rules,
 *  which have no published MSG section number. Neither field is
 *  answer-key data -- see "Payload boundary" in 06.1.1-01-PLAN.md. */
export interface CrfRuleInfo {
  ref?: string;
  description: string;
}

/** Rule id (e.g. "R-DOM-01" or "L-OVER-01") -> the info the client grading
 *  report needs to render a "Why?" disclosure on every L2/L3 finding row
 *  (D-07). */
export type CrfRuleCatalog = Record<string, CrfRuleInfo>;

/**
 * One pre-placed, locked box in the guided (fill-in-the-blanks) mode,
 * built server-side by lib/crf-grading/guided.ts. It carries the box's
 * anchor, kind, a human label and its MSG style, never the expected text.
 */
export interface CrfGuidedBlank {
  /** Stable id, also the annotation id sent to the grader. */
  id: string;
  kind: "domain" | "variable";
  /** `<formId>_PAGE` for domain labels, else the CRF field's anchor. */
  anchorId: string;
  /** Short name of the CRF field this box belongs to, e.g. "Sex at birth" or "Domain". */
  label: string;
  /** Box n of m on the same field (m > 1 when the answer needs several boxes). */
  part: number;
  parts: number;
  /** The grader accepts this field left empty. */
  optional: boolean;
  style: CrfAnnotationStyle;
}
