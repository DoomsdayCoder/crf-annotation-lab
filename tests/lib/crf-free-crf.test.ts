import { describe, expect, it } from "vitest";
import answerKey from "@/lib/crf-grading/data/answer-key.json";
import rules from "@/lib/crf-grading/data/msg-rules.json";
import formsData from "@/lib/crf-grading/data/forms.json";
import { gradeLabSubmission } from "@/lib/crf-lab/grade-submission";
import { FREE_CRF_FORM_IDS } from "@/lib/crf-lab/free-crf";

/**
 * The answer key of the free CRF must be solvable: annotating every field
 * the way the key says (one box per fact, correct style) scores 100 on every
 * page. This also proves each key entry is writable in the annotation syntax
 * the parser accepts.
 */
type Fact = { var: string; value?: string; ctx?: Record<string, string> };
type Entry = { domain: string | null; accept: Array<{ facts?: Fact[]; notSubmitted?: boolean }>; collected: boolean | null };
const key = answerKey as unknown as Record<string, Entry>;
const pageDomains = (answerKey as { _pageDomains: Record<string, string[]> })._pageDomains;

const DOMAIN_NAMES: Record<string, string> = {
  DS: "Disposition",
  IE: "Inclusion/Exclusion Criteria Not Met",
  DM: "Demographics",
  VS: "Vital Signs",
  MH: "Medical History",
  AE: "Adverse Events",
  CM: "Concomitant Medications",
};

function factText(f: Fact): string {
  let text = f.var;
  if (f.value) text += ` = ${f.value}`;
  if (f.ctx) text += ` when ${Object.entries(f.ctx).map(([k, v]) => `${k} = ${v}`).join(", ")}`;
  return text;
}

function perfectSubmission(formId: string) {
  const palette = rules.palette;
  const order = [...pageDomains[formId]];
  const keyEntries = Object.entries(key).filter(([a]) => a.startsWith(`${formId}_`));
  for (const [, e] of keyEntries) if (e.domain && !order.includes(e.domain)) order.push(e.domain);
  const fillOf = (d: string | null) => palette[Math.max(0, d ? order.indexOf(d) : 0)];
  const style = (d: string | null, patch: object = {}) => ({
    fill: fillOf(d),
    textColor: "0,0,0",
    bold: false,
    border: "solid",
    fontSize: 12,
    ...patch,
  });
  let n = 0;
  const box = (kind: string, text: string, anchorId: string, s: object) => ({
    id: `a_${formId}_${++n}`,
    formId,
    kind,
    text,
    anchorId,
    rect: { x: 10, y: 20 * n, w: 100, h: 18 },
    style: s,
  });
  const boxes = pageDomains[formId].map((d) =>
    box("domain", `${d} (${DOMAIN_NAMES[d]})`, `${formId}_PAGE`, style(d, { bold: true }))
  );
  for (const [anchorId, entry] of keyEntries) {
    const accept = entry.accept[0];
    if (accept.notSubmitted) {
      boxes.push(box("variable", "[NOT SUBMITTED]", anchorId, style(null)));
      continue;
    }
    for (const f of accept.facts ?? []) {
      boxes.push(
        box("variable", factText(f), anchorId, style(entry.domain, { border: entry.collected === false ? "dashed" : "solid" }))
      );
    }
  }
  return boxes;
}

describe("free CRF answer key", () => {
  it("has the cover plus ten pages from the reference CRF", () => {
    expect(FREE_CRF_FORM_IDS).toHaveLength(10);
    for (const id of FREE_CRF_FORM_IDS) {
      expect(formsData.forms.some((f) => f.formId === id)).toBe(true);
    }
  });

  it("scores 100 on every page when each field is annotated as the key says", () => {
    const forms = Object.fromEntries(FREE_CRF_FORM_IDS.map((id) => [id, perfectSubmission(id)]));
    const { score, reports } = gradeLabSubmission("free", { forms, geometry: {} });
    for (const r of reports) {
      expect(r.parseErrors, r.formId).toEqual([]);
      expect(r.conventions, r.formId).toEqual([]);
      expect(r.score.overall, r.formId).toBe(100);
    }
    expect(score).toBe(100);
  });

  it("scores a page with no annotations far below one that is annotated", () => {
    const { reports } = gradeLabSubmission("free", {
      forms: { P03: perfectSubmission("P03") },
      geometry: {},
    });
    const p03 = reports.find((r) => r.formId === "P03")!;
    const p04 = reports.find((r) => r.formId === "P04")!;
    expect(p03.score.overall).toBe(100);
    expect(p04.score.overall).toBe(0);
  });

  it("scores a blank page 0, not the default 5%, and the overall score is the mean of its pages", () => {
    const { reports, score } = gradeLabSubmission("free", {
      forms: { P03: perfectSubmission("P03") },
      geometry: {},
    });
    for (const r of reports.filter((x) => x.formId !== "P03")) {
      expect(r.score, r.formId).toMatchObject({ overall: 0, l1: 0, l2Hard: 0, l2SoftAndL3: 0 });
    }
    expect(score).toBe(10);
  });
});
