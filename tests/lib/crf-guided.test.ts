import { describe, expect, it } from "vitest";
import answerKey from "@/lib/crf-grading/data/answer-key.json";
import { getCrfRuleRefs } from "@/lib/crf-grading/forms";
import { getCrfFieldNames, getGuidedBlanks } from "@/lib/crf-grading/guided";
import { gradeLabSubmission } from "@/lib/crf-lab/grade-submission";
import { CRF_LAB_PAGES } from "@/lib/crf-lab/pages";
import {
  GUIDED_BOX,
  guidedAnnotations,
  guidedNotes,
  guidedStatuses,
  layoutGuidedBoxes,
  parseGuidedDraft,
  type GuidedSlot,
} from "@/lib/crf-lab/guided";
import type { CrfGeometry, CrfGuidedBlank, CrfRect } from "@/lib/types/crf-annotation";

/** A correct answer for every box, keyed by blank id. */
const ANSWERS: Record<string, Record<string, string>> = {
  F01: {
    g_F01_PAGE_1: "DM (Demographics)",
    g_F01_PAGE_2: "DS (Disposition)",
    g_F01_HDR_SUBJECT_ID_1: "SUBJID",
    g_F01_HDR_SITE_NO_1: "SITEID",
    g_F01_HDR_VISIT_1: "VISIT",
    g_F01_HDR_VISIT_DATE_1: "[NOT SUBMITTED]",
    g_F01_SCREENING_ID_1: "[NOT SUBMITTED]",
    g_F01_COUNTRY_1: "COUNTRY",
    g_F01_ICF_SIGNED_1: "DSTERM / DSDECOD = INFORMED CONSENT OBTAINED",
    g_F01_ICF_SIGNED_2: "DSCAT = PROTOCOL MILESTONE",
    g_F01_ICF_DATE_1: "DSSTDTC",
    g_F01_ICF_DATE_2: "RFICDTC",
  },
  F03: {
    g_F03_PAGE_1: "DM (Demographics)",
    g_F03_HDR_SUBJECT_ID_1: "SUBJID",
    g_F03_HDR_SITE_NO_1: "SITEID",
    g_F03_HDR_VISIT_1: "VISIT",
    g_F03_HDR_VISIT_DATE_1: "[NOT SUBMITTED]",
    g_F03_BIRTH_MONTH_YEAR_1: "BRTHDTC",
    g_F03_AGE_AT_CONSENT_1: "AGE / AGEU",
    g_F03_AGE_GROUP_1: "[NOT SUBMITTED]",
    g_F03_SEX_1: "SEX",
    g_F03_ETHNICITY_1: "ETHNIC",
    g_F03_RACE_1: "RACE",
    g_F03_RACE_OTHER_SPECIFY_1: "RACEOTH in SUPPDM",
  },
  F08: {
    g_F08_PAGE_1: "VS (Vital Signs)",
    g_F08_HDR_SUBJECT_ID_1: "SUBJID",
    g_F08_HDR_SITE_NO_1: "SITEID",
    g_F08_HDR_VISIT_1: "VISIT",
    g_F08_HDR_VISIT_DATE_1: "[NOT SUBMITTED]",
    g_F08_TIMEPOINT_1: "VSTPT",
    g_F08_NOT_DONE_1: "VSSTAT = NOT DONE when VSTESTCD = VSALL",
    g_F08_DATE_PERFORMED_1: "VSDTC",
    g_F08_SYSTOLIC_BP_1: "VSORRES / VSORRESU when VSTESTCD = SYSBP",
    g_F08_DIASTOLIC_BP_1: "VSORRES / VSORRESU when VSTESTCD = DIABP",
    g_F08_HEART_RATE_1: "VSORRES / VSORRESU when VSTESTCD = PULSE",
    g_F08_TEMPERATURE_1: "VSORRES when VSTESTCD = TEMP",
    g_F08_TEMPERATURE_UNIT_1: "VSORRESU when VSTESTCD = TEMP",
    g_F08_RESP_RATE_1: "VSORRES when VSTESTCD = RESP",
  },
};

/** A landscape lab page like crf.css draws it: 160 px gutter, 960 px
 *  content (x 160-1120), 220 px right gutter. Header cells across the top,
 *  then one field row every 30 px with its label and input drawn on the
 *  left; the free space after them is the box slot. */
function fakePage(formId: string, blanks: readonly CrfGuidedBlank[]) {
  const anchors: Record<string, CrfRect> = {};
  const slots: Record<string, GuidedSlot> = {};
  const textRects: CrfRect[] = [{ x: 200, y: 24, w: 200, h: 24 }]; // title
  slots[`${formId}_PAGE`] = { x0: 410, x1: 1080, cy: 36 };
  const fieldIds = [...new Set(blanks.filter((b) => b.kind === "variable").map((b) => b.anchorId))];
  let header = 0;
  let row = 0;
  for (const id of fieldIds) {
    if (id.includes("_HDR_")) {
      const x = 200 + 220 * header++;
      anchors[id] = { x, y: 70, w: 220, h: 40 };
      textRects.push({ x: x + 6, y: 74, w: 80, h: 14 }, { x: x + 6, y: 92, w: 100, h: 14 });
      slots[id] = { x0: x + 96, x1: x + 214, cy: 81, h: 40 };
    } else {
      const y = 160 + 30 * row++;
      anchors[id] = { x: 200, y, w: 880, h: 26 };
      textRects.push({ x: 206, y: y + 6, w: 250, h: 14 }, { x: 560, y: y + 6, w: 130, h: 14 });
      slots[id] = { x0: 700, x1: 1074, cy: y + 13, h: 26 };
    }
  }
  const geometry: CrfGeometry = {
    page: { w: 1340, h: 816, contentBox: { x: 160, y: 0, w: 960, h: 816 } },
    anchors,
    textRects,
  };
  const rects = layoutGuidedBoxes(blanks, slots);
  return { slots, geometry: { [formId]: geometry }, rects };
}

describe("getCrfFieldNames", () => {
  it("maps field ids to plain names", () => {
    const names = getCrfFieldNames("F01");
    expect(names.F01_SCREENING_ID).toBe("Screening ID");
    expect(names.F01_HDR_SUBJECT_ID).toBe("Subject ID");
    expect(names.F01_ICF_DATE).toBe("Date of informed consent");
  });
});

describe("getGuidedBlanks", () => {
  it("gives every lab page one domain box per page domain, first", () => {
    for (const page of CRF_LAB_PAGES) {
      const blanks = getGuidedBlanks(page.formId);
      const domains = blanks.filter((b) => b.kind === "domain");
      expect(domains).toHaveLength(page.domains.length);
      expect(blanks.slice(0, domains.length)).toEqual(domains);
      for (const d of domains) {
        expect(d.anchorId).toBe(`${page.formId}_PAGE`);
        expect(d.style.bold).toBe(true);
      }
    }
  });

  it("covers every graded field of the page", () => {
    for (const page of CRF_LAB_PAGES) {
      const keyAnchors = Object.keys(answerKey).filter((k) => k.startsWith(`${page.formId}_`));
      const boxAnchors = new Set(getGuidedBlanks(page.formId).map((b) => b.anchorId));
      for (const anchor of keyAnchors) expect(boxAnchors.has(anchor)).toBe(true);
    }
  });

  it("matches the answer-key ids used by the correct-answer table", () => {
    for (const page of CRF_LAB_PAGES) {
      expect(getGuidedBlanks(page.formId).map((b) => b.id).sort()).toEqual(
        Object.keys(ANSWERS[page.formId])
          .concat(page.formId === "F08" ? ["g_F08_TIME_1"] : [])
          .sort()
      );
    }
  });

  it("splits answers that can't share one box", () => {
    const f01 = getGuidedBlanks("F01");
    expect(f01.filter((b) => b.anchorId === "F01_ICF_SIGNED")).toHaveLength(2);
    expect(f01.filter((b) => b.anchorId === "F01_ICF_DATE")).toHaveLength(2);
    expect(f01.filter((b) => b.anchorId === "F01_COUNTRY")).toHaveLength(1);
  });

  it("styles boxes by MSG: one colour per domain, dashed when not collected", () => {
    const f03 = getGuidedBlanks("F03");
    const age = f03.find((b) => b.anchorId === "F03_AGE_AT_CONSENT");
    const sex = f03.find((b) => b.anchorId === "F03_SEX");
    const label = f03.find((b) => b.kind === "domain");
    expect(age?.style.border).toBe("dashed");
    expect(sex?.style.border).toBe("solid");
    expect(sex?.style.fill).toBe(label?.style.fill);

    const f01 = getGuidedBlanks("F01");
    const dm = f01.find((b) => b.id === "g_F01_PAGE_1");
    const ds = f01.find((b) => b.id === "g_F01_PAGE_2");
    expect(dm?.style.fill).not.toBe(ds?.style.fill);
    expect(f01.find((b) => b.anchorId === "F01_ICF_SIGNED")?.style.fill).toBe(ds?.style.fill);
  });

  it("labels boxes with short field names only", () => {
    const labels = CRF_LAB_PAGES.flatMap((page) => getGuidedBlanks(page.formId).map((b) => b.label));
    for (const label of labels) {
      expect(label).not.toMatch(/[()?]/);
      expect(label.length).toBeLessThanOrEqual(40);
    }
    expect(getGuidedBlanks("F01").map((b) => b.label)).toEqual([
      "Demographics domain",
      "Disposition domain",
      "Subject ID",
      "Site No.",
      "Visit / Cycle",
      "Visit Date",
      "Screening ID",
      "Country of enrollment",
      "Informed consent signed – term",
      "Informed consent signed – category",
      "Date of informed consent – Disposition",
      "Date of informed consent – Demographics",
    ]);
  });

  it("names each page's domain boxes after their domain", () => {
    expect(getGuidedBlanks("F03")[0].label).toBe("Demographics domain");
    expect(getGuidedBlanks("F08")[0].label).toBe("Vital Signs domain");
  });

  it("never repeats a label on one page", () => {
    for (const page of CRF_LAB_PAGES) {
      const labels = getGuidedBlanks(page.formId).map((b) => b.label);
      expect(new Set(labels).size).toBe(labels.length);
    }
  });

  it("marks optional fields", () => {
    expect(getGuidedBlanks("F08").find((b) => b.anchorId === "F08_TIME")?.optional).toBe(true);
  });

  it("never carries an expected answer", () => {
    for (const page of CRF_LAB_PAGES) {
      // Only this page's own answers (the free CRF's keys share the file).
      const vars = new Set<string>();
      for (const [anchor, entry] of Object.entries(answerKey)) {
        if (!anchor.startsWith(`${page.formId}_`)) continue;
        for (const acc of (entry as { accept: Array<{ facts?: Array<{ var: string; value?: string }> }> }).accept) {
          for (const f of acc.facts ?? []) {
            vars.add(f.var);
            if (f.value) vars.add(f.value);
          }
        }
      }
      for (const b of getGuidedBlanks(page.formId)) {
        const json = JSON.stringify({ ...b, id: "", anchorId: "", label: "" });
        for (const v of vars) expect(json).not.toContain(v);
      }
    }
  });
});

describe("layoutGuidedBoxes", () => {
  it("puts every box beside its field, inside the form, never in a margin, without overlaps", () => {
    for (const page of CRF_LAB_PAGES) {
      const blanks = getGuidedBlanks(page.formId);
      const { slots, rects } = fakePage(page.formId, blanks);
      for (const b of blanks) {
        const r = rects[b.id];
        const slot = slots[b.anchorId];
        expect(r.x).toBeGreaterThanOrEqual(slot.x0);
        expect(r.x + r.w).toBeLessThanOrEqual(slot.x1);
        expect(r.x).toBeGreaterThanOrEqual(160);
        expect(r.x + r.w).toBeLessThanOrEqual(1120);
        expect(Math.abs(r.y + r.h / 2 - slot.cy)).toBeLessThanOrEqual(GUIDED_BOX.h);
      }
      const list = Object.values(rects);
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const [p, q] = [list[i], list[j]];
          const overlap = p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
          expect(overlap).toBe(false);
        }
      }
    }
  });

  it("puts several boxes for one field side by side when they fit, stacked when they don't", () => {
    const blanks = getGuidedBlanks("F01").filter((b) => b.anchorId === "F01_ICF_SIGNED");
    const wide = layoutGuidedBoxes(blanks, { F01_ICF_SIGNED: { x0: 500, x1: 1070, cy: 200, h: 46 } });
    expect(wide[blanks[0].id].y).toBe(wide[blanks[1].id].y);
    expect(wide[blanks[1].id].x).toBeGreaterThan(wide[blanks[0].id].x);
    const shortRow = layoutGuidedBoxes(blanks, { F01_ICF_SIGNED: { x0: 700, x1: 1070, cy: 200, h: 26 } });
    expect(shortRow[blanks[0].id].y).toBe(shortRow[blanks[1].id].y);
    const narrow = layoutGuidedBoxes(blanks, { F01_ICF_SIGNED: { x0: 700, x1: 1070, cy: 200, h: 46 } });
    expect(narrow[blanks[1].id].y).toBeGreaterThan(narrow[blanks[0].id].y);
    expect(narrow[blanks[0].id].x + narrow[blanks[0].id].w).toBeLessThanOrEqual(1070);
  });

  it("leaves out boxes whose field wasn't found on the page", () => {
    const blanks = getGuidedBlanks("F03");
    expect(layoutGuidedBoxes(blanks, {})).toEqual({});
  });
});

describe("guided answers through the real grader", () => {
  for (const page of CRF_LAB_PAGES) {
    it(`${page.formId}: all-correct boxes score 100% with no findings`, () => {
      const blanks = getGuidedBlanks(page.formId);
      const { geometry, rects } = fakePage(page.formId, blanks);
      const values = ANSWERS[page.formId];
      const annotations = guidedAnnotations(page.formId, blanks, values, rects);
      const result = gradeLabSubmission(page.formId, { forms: { [page.formId]: annotations }, geometry });
      const report = result.reports[0];
      expect(report.parseErrors).toEqual([]);
      expect(report.conventions).toEqual([]);
      expect(report.layout).toEqual([]);
      expect(result.score).toBe(100);

      const statuses = guidedStatuses(blanks, values, report, page.domains);
      for (const b of blanks) {
        expect(statuses[b.id]).toBe(b.optional && !values[b.id] ? "unchecked" : "correct");
      }
    });
  }

  it("marks wrong, partial, format and empty boxes", () => {
    const blanks = getGuidedBlanks("F08");
    const { geometry, rects } = fakePage("F08", blanks);
    const values = {
      ...ANSWERS.F08,
      g_F08_PAGE_1: "DM (Demographics)",
      g_F08_DATE_PERFORMED_1: "VSSTDTC",
      g_F08_SYSTOLIC_BP_1: "VSORRES when VSTESTCD = SYSBP",
      g_F08_DIASTOLIC_BP_1: "vsorres / vsorresu when VSTESTCD = DIABP",
      g_F08_RESP_RATE_1: "",
    };
    const annotations = guidedAnnotations("F08", blanks, values, rects);
    expect(annotations.some((a) => a.id === "g_F08_RESP_RATE_1")).toBe(false);
    const { reports } = gradeLabSubmission("F08", { forms: { F08: annotations }, geometry });
    const statuses = guidedStatuses(blanks, values, reports[0], ["VS"]);
    expect(statuses.g_F08_PAGE_1).toBe("wrong");
    expect(statuses.g_F08_DATE_PERFORMED_1).toBe("wrong");
    expect(statuses.g_F08_SYSTOLIC_BP_1).toBe("partial");
    expect(statuses.g_F08_DIASTOLIC_BP_1).toBe("format");
    expect(statuses.g_F08_RESP_RATE_1).toBe("empty");
    expect(statuses.g_F08_HEART_RATE_1).toBe("correct");
    expect(statuses.g_F08_TIME_1).toBe("unchecked");
  });
});

describe("guidedNotes", () => {
  function graded(values: Record<string, string>) {
    const blanks = getGuidedBlanks("F08");
    const { geometry, rects } = fakePage("F08", blanks);
    const annotations = guidedAnnotations("F08", blanks, values, rects);
    const { reports } = gradeLabSubmission("F08", { forms: { F08: annotations }, geometry });
    const statuses = guidedStatuses(blanks, values, reports[0], ["VS"]);
    return { blanks, statuses, notes: guidedNotes(blanks, values, reports[0], statuses, getCrfRuleRefs()) };
  }

  it("explains each box that isn't right and leaves the others out", () => {
    const { notes, statuses } = graded({
      ...ANSWERS.F08,
      g_F08_PAGE_1: "DM (Demographics)",
      g_F08_DATE_PERFORMED_1: "VSSTDTC",
      g_F08_SYSTOLIC_BP_1: "VSORRES when VSTESTCD = SYSBP",
      g_F08_DIASTOLIC_BP_1: "vsorres / vsorresu when VSTESTCD = DIABP",
      g_F08_RESP_RATE_1: "",
    });
    expect(statuses.g_F08_HEART_RATE_1).toBe("correct");
    expect(notes.g_F08_HEART_RATE_1).toBeUndefined();
    expect(notes.g_F08_TIME_1).toBeUndefined();

    expect(notes.g_F08_PAGE_1.wrote).toBe("DM (Demographics)");
    expect(notes.g_F08_PAGE_1.what).toBe("This isn't the domain for this label.");
    expect(notes.g_F08_DATE_PERFORMED_1.what).toContain("isn't what this field maps to");
    expect(notes.g_F08_SYSTOLIC_BP_1.what).toContain("Part of this field is right");
    expect(notes.g_F08_RESP_RATE_1).toMatchObject({ wrote: "", what: "Nothing is typed in this box." });

    const format = notes.g_F08_DIASTOLIC_BP_1;
    expect(format.what).toContain("capitals");
    expect(format.why).toBe(getCrfRuleRefs()["R-VAR-02"].description);
    expect(format.ref).toBe(getCrfRuleRefs()["R-VAR-02"].ref);
    expect(format.fix).toBe("Retype it in capitals.");
  });

  it("gives the grader's parse error as the fix", () => {
    const { notes } = graded({ ...ANSWERS.F08, g_F08_SYSTOLIC_BP_1: "VSORRES when VSTESTCD" });
    expect(notes.g_F08_SYSTOLIC_BP_1.what).toBe("The grader couldn't read this annotation.");
    expect(notes.g_F08_SYSTOLIC_BP_1.fix).toContain("when");
  });

  it("asks for capitals in a lower-case domain label and never states an expected answer", () => {
    const { notes } = graded({ ...ANSWERS.F08, g_F08_PAGE_1: "vs (Vital Signs)" });
    expect(notes.g_F08_PAGE_1.what).toContain("capitals");
    expect(notes.g_F08_PAGE_1.fix).toBe('Write it as "VS (Vital Signs)".');
  });
});

describe("parseGuidedDraft", () => {
  it("keeps only text for this page's boxes", () => {
    const blanks = getGuidedBlanks("F03");
    expect(
      parseGuidedDraft({ g_F03_SEX_1: "SEX", g_F08_PAGE_1: "VS (Vital Signs)", g_F03_RACE_1: 5 }, blanks)
    ).toEqual({ g_F03_SEX_1: "SEX" });
    expect(parseGuidedDraft("nope", blanks)).toEqual({});
    expect(parseGuidedDraft(null, blanks)).toEqual({});
  });
});
