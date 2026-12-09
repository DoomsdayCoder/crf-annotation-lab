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
  CrfRuleCatalog,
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

// ---------- feedback text ----------

/** Why a box isn't right, in words, for the guided left panel. */
export interface GuidedBoxNote {
  /** What was typed in the box. */
  wrote: string;
  /** What is wrong. */
  what: string;
  /** The MSG rule behind it, in the project's own paraphrase. */
  why?: string;
  /** The rule's MSG reference, e.g. "MSG §3.1.2 #5". */
  ref?: string;
  /** What to change. */
  fix?: string;
}

/** What to change for the format rules a student can break in a typed box. */
const RULE_FIX: Record<string, string> = {
  "R-VAR-02": "Retype it in capitals.",
  "R-SEP-01": 'Put " / " between the variables.',
  "R-NS-01": "Write exactly [NOT SUBMITTED].",
};

/**
 * Words for every box that isn't right (wrong, partial, format, empty),
 * built only from what the grading report already holds: the grader's own
 * messages and rule paraphrases. The expected answer is never revealed.
 */
export function guidedNotes(
  blanks: readonly CrfGuidedBlank[],
  values: Readonly<Record<string, string>>,
  report: CrfReportView,
  statuses: Readonly<Record<string, GuidedBoxStatus>>,
  rules: Readonly<CrfRuleCatalog>
): Record<string, GuidedBoxNote> {
  const out: Record<string, GuidedBoxNote> = {};
  const parseErrors = new Map(report.parseErrors.map((e) => [e.id, e]));
  const hardByBox = new Map(
    report.conventions.filter((f) => f.severity === "hard" && f.annId).map((f) => [f.annId as string, f])
  );
  const rule = (id: string) => ({ why: rules[id]?.description, ref: rules[id]?.ref });

  for (const b of blanks) {
    const status = statuses[b.id];
    const wrote = (values[b.id] ?? "").trim();
    if (status === "empty") {
      out[b.id] = {
        wrote,
        what: "Nothing is typed in this box.",
        fix: "Type this field's annotation in its box on the page.",
      };
    } else if (status === "partial") {
      out[b.id] = {
        wrote,
        what: "Part of this field is right, but not all of it.",
        fix: 'Check for a variable that is missing or wrong. Separate several variables with " / ".',
      };
    } else if (status === "format") {
      const finding = hardByBox.get(b.id);
      const label = b.kind === "domain" ? wrote.match(DOMAIN_LABEL_RE) : null;
      if (finding) {
        out[b.id] = { wrote, what: finding.message, ...rule(finding.id), fix: RULE_FIX[finding.id] };
      } else if (label) {
        out[b.id] = {
          wrote,
          what: `"${wrote}": the domain code must be in capitals.`,
          ...rule("R-DOM-02"),
          fix: `Write it as "${label[1].toUpperCase()} (${label[2]})".`,
        };
      }
    } else if (status === "wrong") {
      const parseError = parseErrors.get(b.id);
      if (parseError) {
        out[b.id] = { wrote, what: "The grader couldn't read this annotation.", fix: parseError.error };
      } else if (b.kind === "domain") {
        out[b.id] = {
          wrote,
          what: DOMAIN_LABEL_RE.test(wrote)
            ? "This isn't the domain for this label."
            : 'Domain labels are written as "XX (Label)".',
          ...rule("R-DOM-02"),
          fix: `Write the domain's code, then its name in brackets, like "XX (Label)".`,
        };
      } else {
        out[b.id] = {
          wrote,
          what: "This isn't what this field maps to.",
          fix: "Re-read the field on the CRF and think about which SDTM variable it is collected into.",
        };
      }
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
