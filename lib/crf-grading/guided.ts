import "server-only";

import formsData from "./data/forms.json";
import rulesData from "./data/msg-rules.json";
import { getCrfKeyOutline } from "./grade";
import type { CrfAnnotationStyle, CrfGuidedBlank } from "@/lib/types/crf-annotation";

/**
 * Guided (fill-in-the-blanks) mode: the boxes a student fills in for one
 * lab page. Built from the answer key's STRUCTURE only (getCrfKeyOutline):
 * one domain-label box per page domain, and per graded field as many
 * variable boxes as its answer needs. Each box already carries a correct
 * MSG style (fill colour per domain, bold domain labels, dashed border for
 * data that isn't collected), so the student practises the annotation
 * text itself. The expected text never leaves the server; the existing
 * grader checks what the student typed.
 */

const HEADER_LABELS: Record<string, string> = {
  SUBJECT_ID: "Subject ID",
  SITE_NO: "Site No.",
  VISIT: "Visit / Cycle",
  VISIT_DATE: "Visit Date",
};

interface FormRow {
  anchorId?: string;
  label?: string;
}

function fieldLabels(formId: string): Map<string, string> {
  const labels = new Map<string, string>();
  const form = (formsData.forms as Array<{ formId: string; sections: Array<{ rows?: FormRow[] | number; columns?: Array<{ anchorId?: string; header?: string }> }> }>).find(
    (f) => f.formId === formId
  );
  if (!form) return labels;
  for (const [key, label] of Object.entries(HEADER_LABELS)) labels.set(`${formId}_HDR_${key}`, label);
  for (const section of form.sections) {
    // A log table's `rows` is a count, not a list of fields.
    for (const row of Array.isArray(section.rows) ? section.rows : []) {
      if (row.anchorId && row.label) labels.set(row.anchorId, row.label);
    }
    for (const col of section.columns ?? []) {
      if (col.anchorId && col.header) labels.set(col.anchorId, col.header);
    }
  }
  return labels;
}

const BLACK = "0,0,0";

/** Where the form's own wording is too long for the box list. */
const SHORT_LABELS: Record<string, string> = {
  F01_ICF_SIGNED: "Informed consent signed",
  F01_ICF_DATE: "Date of informed consent",
  F03_RACE_OTHER_SPECIFY: "Race, other",
};

/** What each box of a several-box field is for, in box order. */
const PART_LABELS: Record<string, string[]> = {
  F01_ICF_SIGNED: ["Informed consent signed – term", "Informed consent signed – category"],
  F01_ICF_DATE: ["Date of informed consent – Disposition", "Date of informed consent – Demographics"],
};

/** Plain names of the lab's domains, for the domain-label boxes. */
const DOMAIN_NAMES: Record<string, string> = {
  DM: "Demographics",
  DS: "Disposition",
  VS: "Vital Signs",
  SV: "Subject Visits",
};

/** Short field name for the box list: the form's label without its
 *  bracketed help text ("(MMM-YYYY)", "(select all that apply)") or a
 *  trailing question mark. */
export function shortFieldLabel(anchorId: string, label: string): string {
  if (SHORT_LABELS[anchorId]) return SHORT_LABELS[anchorId];
  return label.replace(/\s*\([^)]*\)/g, "").replace(/\?\s*$/, "").replace(/\s+/g, " ").trim() || label;
}

/** Plain field names by anchor id ("F01_SCREENING_ID" -> "Screening ID"),
 *  for the "?" hint on each result row. Same names as the guided box list. */
export function getCrfFieldNames(formId: string): Record<string, string> {
  return Object.fromEntries(
    [...fieldLabels(formId)].map(([anchorId, label]) => [anchorId, shortFieldLabel(anchorId, label)])
  );
}

export function getGuidedBlanks(formId: string): CrfGuidedBlank[] {
  const outline = getCrfKeyOutline(formId);
  const palette = rulesData.palette;

  // One fill per domain: the page's own domains first (the order of the
  // MSG colour sequence), then any other domain a field belongs to (SV).
  const domainOrder = [...outline.pageDomains];
  for (const a of outline.anchors) {
    if (a.domain && !domainOrder.includes(a.domain)) domainOrder.push(a.domain);
  }
  const fillFor = (domain: string | null): string => {
    const i = domain ? domainOrder.indexOf(domain) : 0;
    return palette[Math.max(0, i) % palette.length];
  };
  const style = (domain: string | null, patch: Partial<CrfAnnotationStyle>): CrfAnnotationStyle => ({
    fill: fillFor(domain),
    textColor: BLACK,
    bold: false,
    border: "solid",
    fontSize: 12,
    ...patch,
  });

  const labels = fieldLabels(formId);
  const blanks: CrfGuidedBlank[] = [];

  outline.pageDomains.forEach((domain, i) => {
    blanks.push({
      id: `g_${formId}_PAGE_${i + 1}`,
      kind: "domain",
      anchorId: `${formId}_PAGE`,
      // Guided mode names the domain the label box is for; the student
      // writes it in MSG form, e.g. "DM (Demographics)".
      label: `${DOMAIN_NAMES[domain] ?? domain} domain`,
      part: i + 1,
      parts: outline.pageDomains.length,
      optional: false,
      style: style(domain, { bold: true }),
    });
  });

  for (const a of outline.anchors) {
    const name = shortFieldLabel(a.anchorId, labels.get(a.anchorId) ?? a.anchorId);
    for (let part = 1; part <= a.boxes; part++) {
      blanks.push({
        id: `g_${a.anchorId}_${part}`,
        kind: "variable",
        anchorId: a.anchorId,
        label: a.boxes > 1 ? PART_LABELS[a.anchorId]?.[part - 1] ?? `${name} – part ${part}` : name,
        part,
        parts: a.boxes,
        optional: a.optional,
        style: style(a.domain, { border: a.collected === false ? "dashed" : "solid" }),
      });
    }
  }
  return blanks;
}
