/**
 * Client-safe helpers for the guided (fill-in-the-blanks) mode: where the
 * locked boxes sit on the page, the localStorage draft of what was typed,
 * turning typed text into grader annotations, and reading a graded report
 * back as a status per box. Pure apart from the two storage functions; no
 * answer-key data here (the blanks come from lib/crf-grading/guided.ts on
 * the server and carry no expected text).
 */
import type {
  CrfAnnotation,
  CrfGuidedBlank,
  CrfRect,
  CrfReportView,
} from "@/lib/types/crf-annotation";

// ---------- layout ----------

export const GUIDED_BOX = { h: 20, gap: 6, minW: 72, maxW: 300, domainW: 170 } as const;

/**
 * The free space beside one field, in page coordinates: from just after the
 * field's own text or input (x0) to the edge of its cell (x1), centred on the
 * line the field is written on (cy). Measured in the browser by the panel.
 */
export interface GuidedSlot {
  x0: number;
  x1: number;
  cy: number;
  /** Height of the field's cell; stacked boxes must fit inside it. */
  h?: number;
}

/**
 * Places every box right next to its field, the way an annotated CRF does:
 * in the free space after the field's text or input, on the same line.
 * Several boxes for one field sit side by side, or stacked when the space is
 * too narrow. Domain labels go beside the page title. Never in a margin.
 */
export function layoutGuidedBoxes(
  blanks: readonly CrfGuidedBlank[],
  slots: Readonly<Record<string, GuidedSlot>>
): Record<string, CrfRect> {
  const rects: Record<string, CrfRect> = {};
  const byAnchor = new Map<string, CrfGuidedBlank[]>();
  for (const b of blanks) {
    const list = byAnchor.get(b.anchorId) ?? [];
    list.push(b);
    byAnchor.set(b.anchorId, list);
  }

  for (const [anchorId, group] of byAnchor) {
    const slot = slots[anchorId];
    if (!slot) continue;
    const { h, gap, minW, maxW, domainW } = GUIDED_BOX;
    const n = group.length;
    const space = slot.x1 - slot.x0;
    const isDomain = group[0].kind === "domain";
    const wantW = isDomain ? domainW : maxW;
    const sideBySide = (space - gap * (n - 1)) / n;
    const stackH = n * h + (n - 1) * 2;
    const canStack = slot.h !== undefined && stackH <= slot.h - 2;

    // Side by side unless the boxes would get narrow and the cell is tall
    // enough to stack them without spilling into the next row.
    if (n === 1 || sideBySide >= Math.min(wantW, 240) || !canStack) {
      const w = Math.max(minW, Math.min(wantW, n === 1 ? space : sideBySide));
      // A slot narrower than the smallest box still keeps the box inside the
      // cell: it ends at the cell edge rather than spilling past it.
      let x = n === 1 && space < minW ? slot.x1 - minW : slot.x0;
      for (const b of group) {
        rects[b.id] = { x, y: slot.cy - h / 2, w, h };
        x += w + gap;
      }
    } else {
      const w = Math.max(minW, Math.min(wantW, space));
      const top = slot.cy - stackH / 2;
      group.forEach((b, i) => {
        rects[b.id] = { x: slot.x0, y: top + i * (h + 2), w, h };
      });
    }
  }
  return rects;
}

// ---------- annotations sent to the grader ----------

/** One annotation per box the student typed in; empty boxes are left out. */
export function guidedAnnotations(
  formId: string,
  blanks: readonly CrfGuidedBlank[],
  values: Readonly<Record<string, string>>,
  rects: Readonly<Record<string, CrfRect>>
): CrfAnnotation[] {
  const out: CrfAnnotation[] = [];
  for (const b of blanks) {
    const text = (values[b.id] ?? "").replace(/\s+/g, " ").trim();
    const rect = rects[b.id];
    if (!text || !rect) continue;
    out.push({
      id: b.id,
      formId,
      kind: b.kind,
      text,
      anchorId: b.anchorId,
      anchorMethod: b.kind === "domain" ? "page" : "leader",
      rect: { ...rect },
      style: { ...b.style },
    });
  }
  return out;
}

// ---------- feedback ----------

export type GuidedBoxStatus = "correct" | "partial" | "wrong" | "format" | "empty" | "unchecked";

const DOMAIN_LABEL_RE = /^([A-Za-z][A-Za-z0-9]{1,7})\s*\((.+)\)$/;

/**
 * Reads a graded report back onto the boxes:
 * - correct: the field's mapping is right (and this box has no hard MSG finding),
 * - partial: some of the field's variables are right,
 * - wrong: wrong variable, or text the grader couldn't parse,
 * - format: right variable but an MSG convention is broken (e.g. lower case),
 * - empty: nothing typed, and the field needs an answer,
 * - unchecked: nothing typed in an optional field, or a later box of a
 *   field that was already answered correctly in its other boxes.
 * Domain labels are checked against the page's domains, in colour order.
 */
export function guidedStatuses(
  blanks: readonly CrfGuidedBlank[],
  values: Readonly<Record<string, string>>,
  report: CrfReportView,
  pageDomains: readonly string[]
): Record<string, GuidedBoxStatus> {
  const out: Record<string, GuidedBoxStatus> = {};
  const rowByAnchor = new Map(report.mapping.map((row) => [row.anchorId, row]));
  const parseErrorIds = new Set(report.parseErrors.map((e) => e.id));
  const hardIds = new Set(
    report.conventions.filter((f) => f.severity === "hard" && f.annId).map((f) => f.annId as string)
  );

  for (const b of blanks) {
    const text = (values[b.id] ?? "").trim();
    if (b.kind === "domain") {
      if (!text) {
        out[b.id] = "empty";
        continue;
      }
      const m = text.match(DOMAIN_LABEL_RE);
      const expected = pageDomains[b.part - 1];
      if (!m || parseErrorIds.has(b.id)) out[b.id] = "wrong";
      else if (m[1].toUpperCase() !== expected) out[b.id] = "wrong";
      else if (m[1] !== m[1].toUpperCase() || hardIds.has(b.id)) out[b.id] = "format";
      else out[b.id] = "correct";
      continue;
    }

    const row = rowByAnchor.get(b.anchorId);
    if (!text) {
      const siblingsTyped = blanks.some(
        (o) => o.anchorId === b.anchorId && o.id !== b.id && (values[o.id] ?? "").trim()
      );
      out[b.id] =
        b.optional || (siblingsTyped && row?.result === "correct") ? "unchecked" : "empty";
      continue;
    }
    if (parseErrorIds.has(b.id)) {
      out[b.id] = "wrong";
      continue;
    }
    switch (row?.result) {
      case "correct":
        out[b.id] = hardIds.has(b.id) ? "format" : "correct";
        break;
      case "partial":
        out[b.id] = "partial";
        break;
      default:
        out[b.id] = "wrong";
    }
  }
  return out;
}

// ---------- draft storage (browser only) ----------

const KEY_PREFIX = "crf-lab:guided:";

export function guidedDraftKey(formId: string): string {
  return `${KEY_PREFIX}${formId}`;
}

/** Keeps only string values for ids that are real blanks on this page. */
export function parseGuidedDraft(
  raw: unknown,
  blanks: readonly CrfGuidedBlank[]
): Record<string, string> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return {};
  const ids = new Set(blanks.map((b) => b.id));
  const out: Record<string, string> = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (ids.has(id) && typeof value === "string") out[id] = value.slice(0, 500);
  }
  return out;
}

export function loadGuidedDraft(
  formId: string,
  blanks: readonly CrfGuidedBlank[]
): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(guidedDraftKey(formId));
    return raw ? parseGuidedDraft(JSON.parse(raw), blanks) : {};
  } catch {
    return {};
  }
}

export function saveGuidedDraft(formId: string, values: Readonly<Record<string, string>>): void {
  if (typeof window === "undefined") return;
  try {
    const filled = Object.fromEntries(Object.entries(values).filter(([, v]) => v.trim()));
    if (Object.keys(filled).length === 0) window.localStorage.removeItem(guidedDraftKey(formId));
    else window.localStorage.setItem(guidedDraftKey(formId), JSON.stringify(filled));
  } catch {
    // Storage blocked or full: the page keeps working, only reload-survival is lost.
  }
}
