import { describe, expect, it } from "vitest";
import { buildCrfInspectorModel } from "@/lib/crf-annotation-inspector";
import { FREE_CRF_SECTIONS } from "@/lib/crf-lab/free-crf";
import type { CrfReportView } from "@/lib/types/crf-annotation";

const vs = (overall: number): CrfReportView => ({
  formId: "P04",
  score: { overall, l1: 50, l2Hard: 0, l2SoftAndL3: 0, l1Total: 2 },
  mapping: [
    { anchorId: "P04_TIME", result: "missing", facts: [] },
    { anchorId: "P04_HEART", result: "correct", facts: [{ var: "VSORRES", special: null, value: null, ctx: null, supp: null }] },
  ],
  parseErrors: [],
  conventions: [{ id: "R-X", severity: "hard", message: "bad", anchorId: "P04_TIME" }],
  layout: [],
});
const vs2: CrfReportView = {
  formId: "P05",
  score: { overall: 20, l1: 0, l2Hard: 0, l2SoftAndL3: 0, l1Total: 1 },
  mapping: [{ anchorId: "P05_TIME", result: "missing", facts: [] }],
  parseErrors: [],
  conventions: [],
  layout: [{ id: "L-OVL-01", severity: "soft", message: "overlap", annId: "a1" }],
};
const NAMES = { P04_TIME: "Time", P04_HEART: "Heart rate", P05_TIME: "Time" };

const model = buildCrfInspectorModel({
  reports: [vs(40), vs2],
  overall: 30,
  sections: FREE_CRF_SECTIONS,
  pageTitles: { P04: "Page 4: Vital Signs", P05: "Page 5: Vital Signs (Week 4)" },
  rules: { "R-X": { ref: "MSG 1", description: "because" } },
  fieldNames: NAMES,
});

describe("buildCrfInspectorModel", () => {
  it("has one group per CRF section, in order", () => {
    expect(model.groups.map((g) => g.id)).toEqual(FREE_CRF_SECTIONS.map((s) => s.id));
  });

  it("totals the chips and counters over every page", () => {
    expect(model.overall).toBe(30);
    expect(model.correct).toBe(1);
    expect(model.total).toBe(3);
    expect(model.mapped).toBe(1);
    expect(model.conventions).toBe(1);
    expect(model.layout).toBe(1);
    expect(model.hardConventions).toBe(true);
  });

  it("puts a continued page in its section and scores the section as the mean of its pages", () => {
    const group = model.groups.find((g) => g.id === "vital-signs")!;
    expect(group.pages.map((p) => p.formId)).toEqual(["P04", "P05"]);
    expect(group.score).toBe(30);
    expect(group.total).toBe(3);
    expect(group.mapped).toBe(1);
    expect(group.conventions).toBe(1);
    expect(group.layout).toBe(1);
  });

  it("shows field names; the mapped value only on mapped rows; missing rows first", () => {
    const [first, second] = model.groups.find((g) => g.id === "vital-signs")!.pages[0].rows;
    expect(first).toMatchObject({ name: "Time", status: "missing", got: "" });
    expect(second).toMatchObject({ name: "Heart rate", status: "mapped", got: "VSORRES" });
  });

  it("carries a finding's rule reference and reason, and where Locate goes", () => {
    const vsPage = model.groups.find((g) => g.id === "vital-signs")!.pages;
    expect(vsPage[0].conventions[0]).toMatchObject({ ref: "MSG 1", why: "because", showAnchor: "P04_TIME" });
    expect(vsPage[1].layout[0]).toMatchObject({ showAnn: "a1" });
  });

  it("does not list a missing domain label (R-DOM-01), only real convention faults", () => {
    const withMissing: CrfReportView = {
      ...vs(40),
      conventions: [
        { id: "R-DOM-01", severity: "hard", message: "No domain annotation for VS on this page.", anchorId: "P04_PAGE" },
        { id: "R-X", severity: "hard", message: "bad", anchorId: "P04_TIME" },
      ],
    };
    const m = buildCrfInspectorModel({
      reports: [withMissing],
      overall: 40,
      sections: FREE_CRF_SECTIONS,
      pageTitles: {},
      rules: {},
      fieldNames: NAMES,
    });
    const group = m.groups.find((g) => g.id === "vital-signs")!;
    expect(group.pages[0].conventions.map((f) => f.id)).toEqual(["R-X"]);
    expect(group.conventions).toBe(1);
    expect(m.conventions).toBe(1);
  });

  it("leaves a section with no report empty, at 0%", () => {
    const group = model.groups.find((g) => g.id === "enrollment")!;
    expect(group).toMatchObject({ score: 0, total: 0, pages: [] });
  });
});
