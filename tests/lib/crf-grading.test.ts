import { describe, expect, it } from "vitest";
import {
  gradeCrfSubmission,
  overallCrfScore,
  toClientSafeCrfReport,
  toClientSafeMappingRow,
} from "@/lib/crf-grading/grade";
import { getCrfForms, getCrfRuleRefs } from "@/lib/crf-grading/forms";
import rulesData from "@/lib/crf-grading/data/msg-rules.json";
import type { CrfAnnotation, CrfReportView } from "@/lib/types/crf-annotation";

function baseStyle() {
  return { fill: "191,255,255", textColor: "0,0,0", bold: false, border: "solid" as const, fontSize: 12 };
}

let seq = 0;
function ann(opts: {
  anchorId: string | null;
  text: string;
  kind?: CrfAnnotation["kind"];
  formId?: string;
  anchorMethod?: CrfAnnotation["anchorMethod"];
  style?: Partial<CrfAnnotation["style"]>;
}): CrfAnnotation {
  seq += 1;
  const kind = opts.kind ?? "variable";
  return {
    id: `t_${seq}`,
    formId: opts.formId ?? "F03",
    kind,
    text: opts.text,
    anchorId: opts.anchorId,
    anchorMethod: opts.anchorMethod ?? (kind === "domain" ? "page" : "leader"),
    rect: { x: 10, y: 10 + seq * 22, w: 100, h: 20 },
    style: { ...baseStyle(), ...opts.style },
  };
}

const DM = "191,255,255";
const SV = "150,255,150";

/** Reproduces tests/fixtures/crf-grader.fixtures.js's form3Perfect() set
 *  (06.1-01 port), with each annotation's formId pinned to "F03" rather
 *  than the fixture helper's generic 'X' -- the full, correct annotation
 *  set that fixture asserts scores 100%. */
function form3PerfectAnnotations(): CrfAnnotation[] {
  return [
    ann({ anchorId: "F03_PAGE", kind: "domain", text: "DM (Demographics)", style: { bold: true, fill: DM } }),
    ann({ anchorId: "F03_HDR_SUBJECT_ID", text: "SUBJID", style: { fill: DM } }),
    ann({ anchorId: "F03_HDR_SITE_NO", text: "SITEID", style: { fill: DM } }),
    ann({ anchorId: "F03_HDR_VISIT", text: "VISIT", style: { fill: DM } }),
    ann({ anchorId: "F03_HDR_VISIT_DATE", text: "[NOT SUBMITTED]", style: { fill: SV } }),
    ann({ anchorId: "F03_BIRTH_MONTH_YEAR", text: "BRTHDTC", style: { fill: DM } }),
    ann({ anchorId: "F03_AGE_AT_CONSENT", text: "AGE / AGEU", style: { fill: DM, border: "dashed" } }),
    ann({ anchorId: "F03_AGE_GROUP", text: "[NOT SUBMITTED]" }),
    ann({ anchorId: "F03_SEX", text: "SEX", style: { fill: DM } }),
    ann({ anchorId: "F03_ETHNICITY", text: "ETHNIC", style: { fill: DM } }),
    ann({ anchorId: "F03_RACE__ASIAN", text: "RACE", style: { fill: DM } }),
    ann({
      anchorId: "F03_RACE",
      kind: "note",
      text: "If multiple selected, RACE = MULTIPLE; individual races in SUPPDM",
      style: { border: "dashed" },
    }),
    ann({ anchorId: "F03_RACE_OTHER_SPECIFY", text: "RACEOTH in SUPPDM", style: { fill: DM } }),
  ];
}

function fakeReport(overall: number): CrfReportView {
  return {
    formId: "F00",
    score: { overall, l1: overall, l2Hard: overall, l2SoftAndL3: overall, l1Total: 1 },
    mapping: [],
    parseErrors: [],
    conventions: [],
    layout: [],
  };
}

describe("answer key leak protection", () => {
  it("strips entry from every non-correct row and never serializes answer-key-only content", () => {
    const reports = gradeCrfSubmission({
      formIds: ["F03"],
      forms: { F03: [ann({ anchorId: "F03_SEX", text: "XXX" })] },
      geometry: {},
    });
    expect(reports).toHaveLength(1);
    for (const row of reports[0].mapping) {
      if (row.result !== "correct") {
        expect(Object.prototype.hasOwnProperty.call(row, "entry")).toBe(false);
      }
    }
    const serialized = JSON.stringify(reports);
    for (const leaked of ["BRTHDTC", "RACEOTH", "SUBJID", "SITEID", "SVSTDTC"]) {
      expect(serialized).not.toContain(leaked);
    }
    for (const key of ['"accept":', '"collected":', '"noteContains":', '"optional":']) {
      expect(serialized).not.toContain(key);
    }
  });

  it("keeps entry.status and entry.accept narrowed to a correctly-annotated row only", () => {
    const reports = gradeCrfSubmission({
      formIds: ["F03"],
      forms: { F03: [ann({ anchorId: "F03_SEX", text: "SEX" })] },
      geometry: {},
    });
    const row = reports[0].mapping.find((r) => r.anchorId === "F03_SEX");
    expect(row?.result).toBe("correct");
    expect(row?.entry).toBeDefined();
    expect(Object.keys(row!.entry!).sort()).toEqual(["accept", "status"]);
    expect(row!.entry!.status).toBe("DRAFT");
  });

  it("strips entry from an un-annotated optional anchor via toClientSafeMappingRow directly", () => {
    const row = toClientSafeMappingRow({
      anchorId: "X",
      result: "correct",
      facts: [],
      entry: {
        status: "DRAFT",
        accept: [{ facts: [{ var: "AAA" }] }],
        optional: true,
      },
    });
    expect(Object.prototype.hasOwnProperty.call(row, "entry")).toBe(false);
  });

  it("whitelists fact and finding fields, dropping internal plumbing (matched/via/domain/sourceId/sourceAst)", () => {
    const row = toClientSafeMappingRow({
      anchorId: "F03_SEX",
      result: "correct",
      via: "note",
      matched: { facts: [] },
      facts: [{ special: null, var: "SEX", value: null, ctx: null, supp: null, sourceId: "a1", sourceAst: {} }],
      entry: { status: "DRAFT", accept: [{ facts: [{ var: "SEX" }] }] },
    });
    expect(Object.keys(row)).not.toContain("matched");
    expect(Object.keys(row)).not.toContain("via");
    expect(row.facts[0]).toEqual({ special: null, var: "SEX", value: null, ctx: null, supp: null });

    const report = toClientSafeCrfReport({
      formId: "F03",
      score: { overall: 100, l1: 100, l2Hard: 100, l2SoftAndL3: 100, l1Total: 1 },
      mapping: [],
      parseErrors: [],
      conventions: [{ id: "R-DOM-01", severity: "hard", message: "msg", anchorId: "F03_PAGE", domain: "DM" }],
      layout: [],
    });
    expect(Object.keys(report.conventions[0])).not.toContain("domain");
  });
});

describe("formIds scope", () => {
  it("grades only the authored formIds, ignoring submitted keys outside that scope", () => {
    const reports = gradeCrfSubmission({
      formIds: ["F03"],
      forms: {
        F03: [ann({ anchorId: "F03_SEX", text: "SEX" })],
        F01: [ann({ anchorId: "F01_HDR_SUBJECT_ID", text: "SUBJID", formId: "F01" })],
        F08: [ann({ anchorId: "F08_HDR_SUBJECT_ID", text: "SUBJID", formId: "F08" })],
      },
      geometry: {},
    });
    expect(reports).toHaveLength(1);
    expect(reports[0].formId).toBe("F03");
  });
});

describe("perfect submission scoring", () => {
  it("scores 100 for the vendor's form3Perfect annotation set", () => {
    const reports = gradeCrfSubmission({
      formIds: ["F03"],
      forms: { F03: form3PerfectAnnotations() },
      geometry: {},
    });
    expect(reports[0].score.overall).toBe(100);
  });

  it("overallCrfScore averages and rounds to one decimal, 0 for an empty list", () => {
    expect(overallCrfScore([fakeReport(100), fakeReport(50)])).toBe(75);
    expect(overallCrfScore([])).toBe(0);
  });
});

describe("robustness", () => {
  it("ignores an annotation with a null anchorId instead of throwing", () => {
    expect(() =>
      gradeCrfSubmission({
        formIds: ["F03"],
        forms: { F03: [ann({ anchorId: null, text: "whatever" })] },
        geometry: {},
      })
    ).not.toThrow();
  });
});

describe("getCrfForms / getCrfRuleRefs", () => {
  it("returns a form by id with its number and title", () => {
    const [f03] = getCrfForms(["F03"]);
    expect(f03.formId).toBe("F03");
    expect(f03.number).toBe(3);
    expect(f03.title).toBe("Demographics");
  });

  it("keeps the given order across multiple ids", () => {
    const ordered = getCrfForms(["F03", "F01"]);
    expect(ordered.map((f) => f.formId)).toEqual(["F03", "F01"]);
  });

  it("throws naming the missing id for an unknown form", () => {
    expect(() => getCrfForms(["F99"])).toThrow(/F99/);
  });

  it("returns the rule reference map", () => {
    expect(getCrfRuleRefs()["R-DOM-01"]).toEqual({
      ref: "MSG §3.1.2 #1",
      description: "Every domain annotated on a page has its own domain label on that page.",
    });
  });

  it("returns no ref for a layout rule, only its description", () => {
    const entry = getCrfRuleRefs()["L-OVER-01"];
    expect(entry).toEqual({ description: "Annotation rect overlaps CRF text rects." });
    expect("ref" in entry).toBe(false);
  });

  it("covers every rule in msg-rules.json, no more and no fewer", () => {
    const catalog = getCrfRuleRefs();
    expect(Object.keys(catalog).sort()).toEqual(Object.keys(rulesData.rules).sort());
  });

  it("the rule catalog carries only ref and description, never scoring data (pre-submit payload boundary)", () => {
    const catalog = getCrfRuleRefs();
    for (const entry of Object.values(catalog)) {
      expect(Object.keys(entry).every((key) => key === "ref" || key === "description")).toBe(true);
      expect(typeof entry.description).toBe("string");
      expect(entry.description.length).toBeGreaterThan(0);
      expect(entry.ref === undefined || typeof entry.ref === "string").toBe(true);
    }

    const json = JSON.stringify(catalog);
    const forbiddenKeys = [
      "severity",
      "weights",
      "layout",
      "validDomains",
      "palette",
      "l1MappingPct",
      "overlapAreaPx",
      "nearMaxPx",
      "_pageDomains",
      "_consistencyGroups",
      "accept",
      "facts",
      "noteContains",
      "domain",
    ];
    for (const key of forbiddenKeys) {
      expect(json).not.toContain(`"${key}":`);
    }
  });
});
