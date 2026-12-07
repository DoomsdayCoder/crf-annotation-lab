import "server-only";

import { isValidAnnotation } from "@/lib/crf-trainer/annotate/store.js";
import { CRF_SUBMISSION_LIMITS } from "@/lib/crf-annotation-submission";
import type {
  CrfAnnotation,
  CrfAnnotationStyle,
  CrfGeometry,
  CrfRect,
  CrfSubmissionPayload,
} from "@/lib/types/crf-annotation";

/**
 * Server-only submission payload validator/normalizer. Reuses the vendor's
 * own, already-tested isValidAnnotation() shape check (RESEARCH Security
 * Domain V5) as the first per-annotation gate, then narrows further with
 * CRF_SUBMISSION_LIMITS and rebuilds a NORMALIZED copy field by field --
 * never the input object -- so only known fields are ever graded or
 * persisted. Scopes forms/geometry keys to the lesson's authored formIds
 * by exact membership, never `in` on a plain object (so "__proto__" /
 * "constructor" keys can never slip through -- D-06, RESEARCH Pitfall 3's
 * server-side half).
 *
 * No blank check here -- the caller applies isBlankCrfSubmission() to the
 * normalized forms (06.1-04); "invalid" and "blank" stay distinct refusals.
 */

export type CrfSubmissionValidation =
  | { ok: true; value: CrfSubmissionPayload }
  | { ok: false; reason: string };

function fail(reason: string): CrfSubmissionValidation {
  return { ok: false, reason };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAllowedKey(key: string, allowedFormIds: readonly string[]): boolean {
  return allowedFormIds.some((id) => id === key);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isFiniteCoordinate(value: unknown): value is number {
  return isFiniteNumber(value) && Math.abs(value) <= CRF_SUBMISSION_LIMITS.maxCoordinate;
}

function normalizeRect(rect: unknown): CrfRect | null {
  if (!isPlainObject(rect)) return null;
  const { x, y, w, h } = rect;
  if (![x, y, w, h].every(isFiniteCoordinate)) return null;
  return { x: x as number, y: y as number, w: w as number, h: h as number };
}

function isRgbTriplet(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const parts = value.split(",");
  if (parts.length !== 3) return false;
  return parts.every((part) => {
    const n = Number(part);
    return part !== "" && part.trim() === part && Number.isInteger(n) && n >= 0 && n <= 255;
  });
}

function normalizeStyle(style: unknown): CrfAnnotationStyle | null {
  if (!isPlainObject(style)) return null;
  const { fill, textColor, bold, border, fontSize } = style;
  if (!isRgbTriplet(fill) || !isRgbTriplet(textColor)) return null;
  if (typeof bold !== "boolean") return null;
  if (border !== "solid" && border !== "dashed") return null;
  if (
    !isFiniteNumber(fontSize) ||
    fontSize < CRF_SUBMISSION_LIMITS.minFontSize ||
    fontSize > CRF_SUBMISSION_LIMITS.maxFontSize
  ) {
    return null;
  }
  return { fill, textColor, bold, border, fontSize };
}

function normalizeAnnotation(raw: unknown, formId: string): CrfAnnotation | null {
  if (!isValidAnnotation(raw)) return null;
  const a = raw as Record<string, unknown>;
  if (a.formId !== formId) return null;
  if (typeof a.id !== "string" || a.id.length > CRF_SUBMISSION_LIMITS.maxIdLength) return null;
  if (typeof a.text !== "string" || a.text.length > CRF_SUBMISSION_LIMITS.maxTextLength) return null;
  if (a.anchorId !== null) {
    if (typeof a.anchorId !== "string" || a.anchorId.length > CRF_SUBMISSION_LIMITS.maxAnchorIdLength) {
      return null;
    }
  }
  const anchorMethod = a.anchorMethod;
  if (
    anchorMethod !== undefined &&
    anchorMethod !== null &&
    anchorMethod !== "page" &&
    anchorMethod !== "leader" &&
    anchorMethod !== "nearest"
  ) {
    return null;
  }
  const rect = normalizeRect(a.rect);
  if (!rect) return null;
  const style = normalizeStyle(a.style);
  if (!style) return null;

  const annotation: CrfAnnotation = {
    id: a.id,
    formId: a.formId as string,
    kind: a.kind as CrfAnnotation["kind"],
    text: a.text,
    anchorId: a.anchorId as string | null,
    rect,
    style,
  };
  if (
    Object.prototype.hasOwnProperty.call(a, "anchorMethod") &&
    (anchorMethod === "page" || anchorMethod === "leader" || anchorMethod === "nearest" || anchorMethod === null)
  ) {
    annotation.anchorMethod = anchorMethod as CrfAnnotation["anchorMethod"];
  }
  return annotation;
}

function normalizeGeometry(raw: unknown): CrfGeometry | null {
  if (!isPlainObject(raw)) return null;
  const { page, anchors, textRects } = raw;

  if (!isPlainObject(page)) return null;
  const { w, h, contentBox } = page;
  if (!isFiniteNumber(w) || w < 0 || !isFiniteNumber(h) || h < 0) return null;
  const normalizedContentBox: Partial<CrfRect> = {};
  if (contentBox !== undefined) {
    if (!isPlainObject(contentBox)) return null;
    for (const key of ["x", "y", "w", "h"] as const) {
      if (contentBox[key] !== undefined) {
        if (!isFiniteNumber(contentBox[key])) return null;
        normalizedContentBox[key] = contentBox[key] as number;
      }
    }
  }

  if (!isPlainObject(anchors)) return null;
  const anchorEntries = Object.entries(anchors);
  if (anchorEntries.length > CRF_SUBMISSION_LIMITS.maxGeometryAnchors) return null;
  const normalizedAnchors: Record<string, CrfRect> = {};
  for (const [anchorId, rect] of anchorEntries) {
    if (anchorId.length > CRF_SUBMISSION_LIMITS.maxAnchorIdLength) return null;
    const normalizedRect = normalizeRect(rect);
    if (!normalizedRect) return null;
    normalizedAnchors[anchorId] = normalizedRect;
  }

  if (!Array.isArray(textRects) || textRects.length > CRF_SUBMISSION_LIMITS.maxTextRects) return null;
  const normalizedTextRects: CrfRect[] = [];
  for (const rect of textRects) {
    const normalizedRect = normalizeRect(rect);
    if (!normalizedRect) return null;
    normalizedTextRects.push(normalizedRect);
  }

  return {
    page: { w, h, contentBox: normalizedContentBox },
    anchors: normalizedAnchors,
    textRects: normalizedTextRects,
  };
}

export function validateCrfSubmission(
  body: unknown,
  allowedFormIds: readonly string[]
): CrfSubmissionValidation {
  if (!isPlainObject(body)) return fail("body must be a plain object");
  const rawForms = body.forms;
  if (!isPlainObject(rawForms)) return fail("forms must be a plain object");
  const rawGeometry = body.geometry;
  if (rawGeometry !== undefined && !isPlainObject(rawGeometry)) {
    return fail("geometry must be a plain object");
  }

  const normalizedForms: CrfSubmissionPayload["forms"] = {};
  for (const key of Object.keys(rawForms)) {
    if (!isAllowedKey(key, allowedFormIds)) return fail(`unknown form id: ${key}`);
    const list = rawForms[key];
    if (!Array.isArray(list) || list.length > CRF_SUBMISSION_LIMITS.maxAnnotationsPerForm) {
      return fail(`form ${key}: expected an annotation list within the size limit`);
    }
    const normalizedList: CrfAnnotation[] = [];
    for (const raw of list) {
      const annotation = normalizeAnnotation(raw, key);
      if (!annotation) return fail(`form ${key}: invalid annotation`);
      normalizedList.push(annotation);
    }
    normalizedForms[key] = normalizedList;
  }

  const normalizedGeometry: CrfSubmissionPayload["geometry"] = {};
  if (isPlainObject(rawGeometry)) {
    for (const key of Object.keys(rawGeometry)) {
      if (!isAllowedKey(key, allowedFormIds)) return fail(`unknown geometry form id: ${key}`);
      const geometry = normalizeGeometry(rawGeometry[key]);
      if (!geometry) return fail(`geometry ${key}: malformed`);
      normalizedGeometry[key] = geometry;
    }
  }

  return { ok: true, value: { forms: normalizedForms, geometry: normalizedGeometry } };
}
