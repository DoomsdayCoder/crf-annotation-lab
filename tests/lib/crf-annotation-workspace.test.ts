import { describe, expect, it } from "vitest";
import { pickLessonForms, buildCrfReportHtml, crfReportTitle } from "@/lib/crf-annotation-workspace";
import { renderReport } from "@/lib/crf-trainer/ui/report.js";
import { getCrfRuleRefs } from "@/lib/crf-grading/forms";
import type { CrfAnnotation, CrfReportView } from "@/lib/types/crf-annotation";

/**
 * Pure-helper coverage for lib/crf-annotation-workspace.ts (06.1-06 Task 2):
 * pickLessonForms()'s scope filter, buildCrfReportHtml()'s single-vs-multi
 * composition, and crfReportTitle()'s title copy.
 */

function buildAnnotation(overrides: Partial<CrfAnnotation> = {}): CrfAnnotation {
  return {
    id: "a_0001",
    formId: "F03",
    kind: "domain",
    text: "DM",
    anchorId: "F03_PAGE",
    anchorMethod: "page",
    rect: { x: 0, y: 0, w: 100, h: 20 },
    style: { fill: "191,255,255", textColor: "0,0,0", bold: false, border: "solid", fontSize: 12 },
    ...overrides,
  };
}

function buildReport(overrides: Partial<CrfReportView> = {}): CrfReportView {
  return {
    formId: "F03",
    score: { overall: 85, l1: 80, l2Hard: 90, l2SoftAndL3: 95, l1Total: 10 },
    mapping: [],
    parseErrors: [],
    conventions: [],
    layout: [],
    ...overrides,
  };
}

describe("pickLessonForms()", () => {
  it("keeps only the authored formIds whose list is non-empty", () => {
    const a = buildAnnotation();
    const b = buildAnnotation({ id: "a_0002", formId: "F01" });
    const result = pickLessonForms({ F03: [a], F01: [b], F08: [] }, ["F03"]);
    expect(result).toEqual({ F03: [a] });
  });

  it("returns {} for an empty forms object", () => {
    expect(pickLessonForms({}, ["F03"])).toEqual({});
  });
});

describe("buildCrfReportHtml()", () => {
  it("matches renderReport() directly for a single report, with no form header", () => {
    const report = buildReport({
      conventions: [{ id: "R-VAR-01", severity: "hard", message: "Bold the domain label" }],
    });
    const ruleRefs = {
      "R-VAR-01": {
        ref: "MSG §3.1.2 #3",
        description: "Variable annotations use black text, not bold.",
      },
    };
    const html = buildCrfReportHtml(
      [report],
      { F03: { number: 3, title: "Demographics" } },
      ruleRefs
    );
    const expected = renderReport(report, {
      rules: {
        "R-VAR-01": {
          ref: "MSG §3.1.2 #3",
          description: "Variable annotations use black text, not bold.",
        },
      },
    });
    expect(html).toBe(expected);
    expect(html).not.toContain("rpt__form-head");
    expect(html).toContain("MSG §3.1.2 #3");
  });

  it("prefixes each of several reports with an rpt__form-head row naming the form and its score", () => {
    const r1 = buildReport({ formId: "F03", score: { ...buildReport().score, overall: 70 } });
    const r2 = buildReport({ formId: "F01", score: { ...buildReport().score, overall: 90 } });
    const html = buildCrfReportHtml(
      [r1, r2],
      { F03: { number: 3, title: "Demographics" }, F01: { number: 1, title: "Site Info" } },
      {}
    );
    expect(html).toContain(
      '<div class="rpt__form-head"><span>Form 3: Demographics</span><span>70%</span></div>'
    );
    expect(html).toContain(
      '<div class="rpt__form-head"><span>Form 1: Site Info</span><span>90%</span></div>'
    );
  });

  it("escapes the form title in a multi-report header", () => {
    const r1 = buildReport({ formId: "F03" });
    const r2 = buildReport({ formId: "F01" });
    const html = buildCrfReportHtml(
      [r1, r2],
      { F03: { number: 3, title: "<script>" }, F01: { number: 1, title: "Site" } },
      {}
    );
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("returns an empty string for zero reports", () => {
    expect(buildCrfReportHtml([], {}, {})).toBe("");
  });
});

describe("buildCrfReportHtml() with the real rule catalog (D-07 tracer)", () => {
  it("renders a 'Why?' disclosure for both a convention (L2) and a layout (L3) finding, escaped through the real catalog", () => {
    const report = buildReport({
      conventions: [{ id: "R-DOM-02", severity: "hard", message: "Bold the domain label" }],
      layout: [{ id: "L-OVER-01", severity: "soft", message: "Overlaps CRF text", annId: "a_0001" }],
    });
    const html = buildCrfReportHtml([report], { F03: { number: 3, title: "Demographics" } }, getCrfRuleRefs());

    expect(html).toContain(
      '<details class="rpt__why"><summary>Why?</summary><p>Annotation rect overlaps CRF text rects.</p></details>'
    );
    expect(html).toContain(
      '<p>Domain label format is &quot;XX (Label)&quot; in bold black text.</p>'
    );
    expect(html).toContain("MSG §3.1.2 #2, #5");
    expect(html.split('class="rpt__why"').length - 1).toBe(2);
  });
});

describe("crfReportTitle()", () => {
  it("returns 'Form N: title' for a single report", () => {
    const report = buildReport({ formId: "F03" });
    expect(crfReportTitle([report], { F03: { number: 3, title: "Demographics" } }, 85)).toBe(
      "Form 3: Demographics"
    );
  });

  it("returns 'Submission report — <score>%' for several reports", () => {
    const r1 = buildReport({ formId: "F03" });
    const r2 = buildReport({ formId: "F01" });
    expect(
      crfReportTitle(
        [r1, r2],
        { F03: { number: 3, title: "Demographics" }, F01: { number: 1, title: "Site" } },
        82
      )
    ).toBe("Submission report — 82%");
  });
});
