import { describe, expect, it } from "vitest";
import { isBlankCrfSubmission } from "@/lib/crf-annotation-submission";
import { validateCrfSubmission } from "@/lib/crf-grading/submission";

function baseStyle() {
  return { fill: "191,255,255", textColor: "0,0,0", bold: false, border: "solid" as const, fontSize: 12 };
}

function validAnnotation(overrides: Record<string, unknown> = {}) {
  return {
    id: "a_0001",
    formId: "F03",
    kind: "variable",
    text: "SEX",
    anchorId: "F03_SEX",
    rect: { x: 10, y: 10, w: 100, h: 20 },
    style: baseStyle(),
    ...overrides,
  };
}

function validGeometry() {
  return {
    page: { w: 800, h: 1000, contentBox: { x: 0, y: 0, w: 800, h: 1000 } },
    anchors: { F03_SEX: { x: 10, y: 10, w: 100, h: 20 } },
    textRects: [{ x: 0, y: 0, w: 50, h: 10 }],
  };
}

describe("blank submission (D-08)", () => {
  it("an empty forms object is blank", () => {
    expect(isBlankCrfSubmission({})).toBe(true);
  });

  it("a form with an empty annotation list is blank", () => {
    expect(isBlankCrfSubmission({ F03: [] })).toBe(true);
  });

  it("a whitespace-only annotation text is blank", () => {
    expect(isBlankCrfSubmission({ F03: [{ text: "   " }] })).toBe(true);
  });

  it("a single domain box with text is not blank", () => {
    expect(isBlankCrfSubmission({ F03: [{ text: "DM (Demographics)" }] })).toBe(false);
  });

  it("a single note with text is not blank", () => {
    expect(isBlankCrfSubmission({ F03: [{ text: "some note" }] })).toBe(false);
  });
});

describe("validateCrfSubmission", () => {
  it("accepts a well-formed payload and normalizes it, dropping extra properties", () => {
    const result = validateCrfSubmission(
      {
        forms: {
          F03: [
            {
              ...validAnnotation({ id: "a_0001", anchorId: "F03_SEX", text: "SEX" }),
              evil: 1,
              style: { ...baseStyle(), evil: 1 },
            },
            validAnnotation({ id: "a_0002", anchorId: "F03_ETHNICITY", text: "ETHNIC" }),
          ],
        },
        geometry: { F03: validGeometry() },
      },
      ["F03"]
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.forms.F03).toHaveLength(2);
    expect(Object.keys(result.value.forms.F03[0])).not.toContain("evil");
    expect(Object.keys(result.value.forms.F03[0].style)).not.toContain("evil");
    expect(result.value.forms.F03[0]).toEqual({
      id: "a_0001",
      formId: "F03",
      kind: "variable",
      text: "SEX",
      anchorId: "F03_SEX",
      rect: { x: 10, y: 10, w: 100, h: 20 },
      style: baseStyle(),
    });
  });

  it("geometry is optional -- a payload with forms only normalizes to an empty geometry object", () => {
    const result = validateCrfSubmission({ forms: { F03: [validAnnotation()] } }, ["F03"]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.geometry).toEqual({});
  });

  describe("formIds scope", () => {
    it.each(["F01", "__proto__", "constructor"])("rejects a forms key outside the allowed list: %s", (key) => {
      const result = validateCrfSubmission({ forms: { [key]: [] } }, ["F03"]);
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.reason).toContain(key);
    });

    it("rejects a geometry key outside the allowed list", () => {
      const result = validateCrfSubmission(
        { forms: { F03: [] }, geometry: { F01: validGeometry() } },
        ["F03"]
      );
      expect(result.ok).toBe(false);
    });
  });

  describe("rejected annotations", () => {
    const cases: Array<[string, Record<string, unknown>]> = [
      ["formId differs from its key", { formId: "F01" }],
      ["kind box", { kind: "box" }],
      ["text not a string", { text: 123 }],
      ["text over 500 chars", { text: "x".repeat(501) }],
      ["anchorId over 128 chars", { anchorId: "x".repeat(129) }],
      ["anchorMethod teleport", { anchorMethod: "teleport" }],
      ["rect.x Infinity", { rect: { x: Infinity, y: 0, w: 1, h: 1 } }],
      ["rect.x NaN", { rect: { x: NaN, y: 0, w: 1, h: 1 } }],
      ["rect value above 100000", { rect: { x: 100001, y: 0, w: 1, h: 1 } }],
      ["style.bold not boolean", { style: { ...baseStyle(), bold: "yes" } }],
      ["style.border dotted", { style: { ...baseStyle(), border: "dotted" } }],
      ["style.fill red", { style: { ...baseStyle(), fill: "red" } }],
      ["style.fill out of range", { style: { ...baseStyle(), fill: "300,0,0" } }],
      ["style.fontSize too small", { style: { ...baseStyle(), fontSize: 5 } }],
      ["style.fontSize too large", { style: { ...baseStyle(), fontSize: 37 } }],
      ["style.fontSize NaN", { style: { ...baseStyle(), fontSize: NaN } }],
      ["id over 64 chars", { id: "x".repeat(65) }],
    ];
    for (const [name, override] of cases) {
      it(`rejects: ${name}`, () => {
        const result = validateCrfSubmission({ forms: { F03: [validAnnotation(override)] } }, ["F03"]);
        expect(result.ok).toBe(false);
      });
    }

    it("rejects more than 200 annotations in one form", () => {
      const list = Array.from({ length: 201 }, (_, i) => validAnnotation({ id: `a_${i}`, anchorId: null }));
      const result = validateCrfSubmission({ forms: { F03: list } }, ["F03"]);
      expect(result.ok).toBe(false);
    });
  });

  describe("rejected bodies", () => {
    const cases: Array<[string, unknown]> = [
      ["null", null],
      ["an array", []],
      ["a string", "nope"],
      ["forms is an array", { forms: [] }],
      ["forms is null", { forms: null }],
      ["no forms field", {}],
    ];
    for (const [name, body] of cases) {
      it(`rejects: ${name}`, () => {
        expect(validateCrfSubmission(body, ["F03"]).ok).toBe(false);
      });
    }
  });

  describe("rejected geometry", () => {
    it("page.w negative is rejected", () => {
      const geom = { ...validGeometry(), page: { ...validGeometry().page, w: -1 } };
      const result = validateCrfSubmission({ forms: { F03: [] }, geometry: { F03: geom } }, ["F03"]);
      expect(result.ok).toBe(false);
    });

    it("page.w non-finite is rejected", () => {
      const geom = { ...validGeometry(), page: { ...validGeometry().page, w: Infinity } };
      const result = validateCrfSubmission({ forms: { F03: [] }, geometry: { F03: geom } }, ["F03"]);
      expect(result.ok).toBe(false);
    });

    it("anchors with more than 1000 entries is rejected", () => {
      const anchors: Record<string, unknown> = {};
      for (let i = 0; i < 1001; i++) anchors[`a_${i}`] = { x: 0, y: 0, w: 1, h: 1 };
      const geom = { ...validGeometry(), anchors };
      const result = validateCrfSubmission({ forms: { F03: [] }, geometry: { F03: geom } }, ["F03"]);
      expect(result.ok).toBe(false);
    });

    it("textRects with more than 5000 entries is rejected", () => {
      const textRects = Array.from({ length: 5001 }, () => ({ x: 0, y: 0, w: 1, h: 1 }));
      const geom = { ...validGeometry(), textRects };
      const result = validateCrfSubmission({ forms: { F03: [] }, geometry: { F03: geom } }, ["F03"]);
      expect(result.ok).toBe(false);
    });

    it("a textRect missing h is rejected", () => {
      const geom = { ...validGeometry(), textRects: [{ x: 0, y: 0, w: 1 }] };
      const result = validateCrfSubmission({ forms: { F03: [] }, geometry: { F03: geom } }, ["F03"]);
      expect(result.ok).toBe(false);
    });
  });
});
