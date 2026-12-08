import { describe, expect, it } from "vitest";
import formsData from "@/lib/crf-grading/data/forms.json";
import answerKey from "@/lib/crf-grading/data/answer-key.json";
import { CRF_LAB_PAGES, getCrfLabPage } from "@/lib/crf-lab/pages";
import { CrfGradeError, gradeLabSubmission } from "@/lib/crf-lab/grade-submission";
import { parseDraft } from "@/lib/crf-lab/drafts";
import { FREE_CRF_FORM_IDS, FREE_CRF_SECTIONS, freeSectionOf } from "@/lib/crf-lab/free-crf";
import { DEMO_FREE_CRF, DEMO_GUIDED_PAGE } from "@/lib/crf-lab/demo";
import { POST } from "@/app/api/crf/[formId]/grade/route";

function annotation(overrides: Record<string, unknown> = {}) {
  return {
    id: "a_0001",
    formId: "F03",
    kind: "variable",
    text: "SEX",
    anchorId: "F03_SEX",
    rect: { x: 10, y: 10, w: 100, h: 20 },
    style: { fill: "191,255,255", textColor: "0,0,0", bold: false, border: "solid", fontSize: 12 },
    ...overrides,
  };
}

function geometry() {
  return {
    F03: {
      page: { w: 800, h: 1000, contentBox: { x: 0, y: 0, w: 800, h: 1000 } },
      anchors: { F03_SEX: { x: 10, y: 10, w: 100, h: 20 } },
      textRects: [{ x: 0, y: 0, w: 50, h: 10 }],
    },
  };
}

function p03Annotation(overrides: Record<string, unknown> = {}) {
  return annotation({ formId: "P03", anchorId: "P03_SEX", ...overrides });
}

function gradeRequest(formId: string, body: unknown) {
  return POST(
    new Request(`http://localhost/api/crf/${formId}/grade`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ formId }) }
  );
}

describe("lab scope", () => {
  const formIds = CRF_LAB_PAGES.map((page) => page.formId);

  it("ships exactly the chosen pages F01, F03 and F08", () => {
    expect(formIds).toEqual(["F01", "F03", "F08"]);
  });

  it("forms.json holds the guided pages, the ten pages of the free CRF and the hidden demo forms", () => {
    expect(formsData.forms.map((form) => form.formId)).toEqual([
      ...formIds,
      ...FREE_CRF_FORM_IDS,
      DEMO_GUIDED_PAGE.formId,
      ...DEMO_FREE_CRF.formIds,
    ]);
  });

  it("the free CRF's sections cover every page once, in order", () => {
    expect(FREE_CRF_SECTIONS.flatMap((s) => s.formIds)).toEqual([
      "P02", "P03", "P04", "P05", "P06", "P07", "P08", "P09", "P10", "P11",
    ]);
    expect(freeSectionOf("P08_AETERM")?.id).toBe("adverse-events");
    expect(freeSectionOf("F03_SEX")).toBeUndefined();
  });

  it("every free-CRF page has answer-key entries and page domains", () => {
    const pageDomains = (answerKey as { _pageDomains: Record<string, string[]> })._pageDomains;
    for (const formId of FREE_CRF_FORM_IDS) {
      expect(Object.keys(answerKey).some((key) => key.startsWith(`${formId}_`))).toBe(true);
      expect(pageDomains[formId].length).toBeGreaterThan(0);
    }
  });

  it("every lab page has answer-key entries and matching page domains", () => {
    const pageDomains = (answerKey as { _pageDomains: Record<string, string[]> })._pageDomains;
    for (const page of CRF_LAB_PAGES) {
      expect(Object.keys(answerKey).some((key) => key.startsWith(`${page.formId}_`))).toBe(true);
      expect(page.domains).toEqual(pageDomains[page.formId]);
    }
  });

  it("looks pages up by form id", () => {
    expect(getCrfLabPage("F03")?.title).toBe("Demographics");
    expect(getCrfLabPage("F02")).toBeUndefined();
  });
});

describe("gradeLabSubmission", () => {
  it("grades a valid submission without storing anything", () => {
    const result = gradeLabSubmission("F03", { forms: { F03: [annotation()] }, geometry: geometry() });
    expect(result.reports).toHaveLength(1);
    expect(result.reports[0].formId).toBe("F03");
    expect(typeof result.score).toBe("number");
  });

  it("refuses a page outside the lab", () => {
    expect(() => gradeLabSubmission("F02", {})).toThrow(CrfGradeError);
  });

  it("refuses a blank submission", () => {
    try {
      gradeLabSubmission("F03", { forms: { F03: [] }, geometry: geometry() });
      expect.unreachable();
    } catch (err) {
      expect((err as CrfGradeError).code).toBe("BLANK_SUBMISSION");
    }
  });
});

describe("POST /api/crf/[formId]/grade", () => {
  it("returns 200 with the report", async () => {
    const res = await gradeRequest("F03", { forms: { F03: [annotation()] }, geometry: geometry() });
    expect(res.status).toBe(200);
    expect((await res.json()).reports[0].formId).toBe("F03");
  });

  it("returns 404 for a page outside the lab", async () => {
    expect((await gradeRequest("F02", {})).status).toBe(404);
  });

  it("returns 400 for a non-JSON body", async () => {
    expect((await gradeRequest("F03", "not json")).status).toBe(400);
  });

  it("returns 400 for a blank submission", async () => {
    const res = await gradeRequest("F03", { forms: { F03: [] }, geometry: geometry() });
    expect(res.status).toBe(400);
  });
});

describe("the whole free CRF is graded together", () => {
  const p03 = p03Annotation;
  const geometryFor = (formId: string) => ({
    [formId]: {
      page: { w: 800, h: 1000, contentBox: { x: 0, y: 0, w: 800, h: 1000 } },
      anchors: { P03_SEX: { x: 10, y: 10, w: 100, h: 20 } },
      textRects: [{ x: 0, y: 0, w: 50, h: 10 }],
    },
  });

  it("returns one report per page and a mean score", () => {
    const result = gradeLabSubmission("free", { forms: { P03: [p03()] }, geometry: geometryFor("P03") });
    expect(result.reports.map((r) => r.formId)).toEqual([...FREE_CRF_FORM_IDS]);
    const sex = result.reports[1].mapping.find((r) => r.anchorId === "P03_SEX");
    expect(sex?.result).toBe("correct");
    const mean = result.reports.reduce((n, r) => n + r.score.overall, 0) / result.reports.length;
    expect(result.score).toBeCloseTo(mean, 1);
  });

  it("refuses a blank submission and a page outside the free CRF", async () => {
    expect(() => gradeLabSubmission("free", { forms: {}, geometry: {} })).toThrow(CrfGradeError);
    const res = await gradeRequest("free", { forms: { F03: [annotation()] }, geometry: geometry() });
    expect(res.status).toBe(400);
  });

  it("answers through the same endpoint", async () => {
    const res = await gradeRequest("free", { forms: { P03: [p03()] }, geometry: geometryFor("P03") });
    expect(res.status).toBe(200);
    expect((await res.json()).reports).toHaveLength(FREE_CRF_FORM_IDS.length);
  });
});

describe("parseDraft", () => {
  it("keeps valid annotations, each under its own page", () => {
    const raw = { P03: [p03Annotation()], P04: [p03Annotation({ formId: "P04", anchorId: "P04_HEIGHT" })] };
    expect(parseDraft(raw, FREE_CRF_FORM_IDS)).toEqual(raw);
  });

  it("drops invalid entries, other pages' annotations and unknown pages", () => {
    const raw = {
      P03: [p03Annotation(), { id: 1 }, p03Annotation({ formId: "P04" })],
      F03: [annotation()],
    };
    expect(parseDraft(raw, FREE_CRF_FORM_IDS)).toEqual({ P03: [p03Annotation()] });
  });

  it("returns null for junk", () => {
    expect(parseDraft(null, FREE_CRF_FORM_IDS)).toBeNull();
    expect(parseDraft([], FREE_CRF_FORM_IDS)).toBeNull();
    expect(parseDraft({ P03: "x" }, FREE_CRF_FORM_IDS)).toBeNull();
  });
});

describe("free-mode initial report (grading an empty page)", () => {
  it("lists every expected field as missing, with no answer-key details", async () => {
    const { gradeCrfSubmission } = await import("@/lib/crf-grading/grade");
    for (const formId of ["F01", "F03", "F08", ...FREE_CRF_FORM_IDS]) {
      const [empty] = gradeCrfSubmission({ formIds: [formId], forms: {}, geometry: {} });
      const missing = empty.mapping.filter((row) => row.result === "missing");
      expect(missing.length).toBeGreaterThan(0);
      for (const row of empty.mapping) {
        expect(row).not.toHaveProperty("entry");
        expect(row.facts).toEqual([]);
      }
    }
  });
});
