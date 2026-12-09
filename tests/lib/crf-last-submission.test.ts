import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearGuidedSubmission,
  guidedNotesStillValid,
  guidedSubmissionKey,
  guidedStatusesStillValid,
  guidedSubmittedValues,
  loadFreeSubmission,
  loadGuidedSubmission,
  sameGuidedValues,
  saveFreeSubmission,
  saveGuidedSubmission,
  submissionSignature,
} from "@/lib/crf-lab/last-submission";
import type { CrfReportView } from "@/lib/types/crf-annotation";

function stubStorage() {
  const data = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    },
  });
}

const report = (formId: string) => ({ formId, mapping: [] }) as unknown as CrfReportView;

describe("free submission", () => {
  beforeEach(stubStorage);
  afterEach(() => vi.unstubAllGlobals());

  it("gives the same signature whatever the key order", () => {
    const a = { P02: [{ id: "a_1", text: "DM", rect: { x: 1, y: 2 } }] };
    const b = { P02: [{ rect: { y: 2, x: 1 }, text: "DM", id: "a_1" }] };
    expect(submissionSignature(a)).toBe(submissionSignature(b));
  });

  it("gives a different signature once an annotation changes", () => {
    const a = { P02: [{ id: "a_1", text: "DM" }] };
    const b = { P02: [{ id: "a_1", text: "AE" }] };
    expect(submissionSignature(a)).not.toBe(submissionSignature(b));
  });

  it("is restored on revisit", () => {
    const saved = { signature: "s", score: 61.5, reports: [report("P02"), report("P03")] };
    saveFreeSubmission(saved);
    expect(loadFreeSubmission(["P02", "P03"])).toEqual(saved);
  });

  it("is dropped when the CRF's pages are no longer the same", () => {
    saveFreeSubmission({ signature: "s", score: 61.5, reports: [report("P02")] });
    expect(loadFreeSubmission(["P02", "P03"])).toBeNull();
  });

  it("is null when nothing is saved", () => {
    expect(loadFreeSubmission(["P02"])).toBeNull();
  });
});

describe("guided submission", () => {
  beforeEach(stubStorage);
  afterEach(() => vi.unstubAllGlobals());

  const blanks = [{ id: "b1" }, { id: "b2" }, { id: "b3" }];
  const checked = {
    score: 50,
    values: { b1: "DM", b2: "AGE" },
    statuses: { b1: "correct", b2: "wrong", b3: "empty" } as const,
    notes: {
      b2: { wrote: "AGE", what: "This isn't what this field maps to.", fix: "Re-read the field." },
      b3: { wrote: "", what: "Nothing is typed in this box." },
    },
  };

  it("compares trimmed answers and ignores empty boxes", () => {
    const submitted = guidedSubmittedValues(blanks, { b1: " DM ", b2: "AGE", b3: "  " });
    expect(submitted).toEqual({ b1: "DM", b2: "AGE" });
    expect(sameGuidedValues(submitted, checked.values)).toBe(true);
    expect(sameGuidedValues({ ...submitted, b2: "AGEU" }, checked.values)).toBe(false);
    expect(sameGuidedValues({ b1: "DM" }, checked.values)).toBe(false);
  });

  it("keeps the marks of boxes that still hold what was checked", () => {
    expect(guidedStatusesStillValid(blanks, checked, { b1: "DM", b2: "AGE" })).toEqual(checked.statuses);
  });

  it("drops the mark of a box edited since the check", () => {
    const kept = guidedStatusesStillValid(blanks, checked, { b1: "DM", b2: "SEX" });
    expect(kept).toEqual({ b1: "correct", b3: "empty" });
  });

  it("drops the mark of a box that was filled in since the check", () => {
    const kept = guidedStatusesStillValid(blanks, checked, { b1: "DM", b2: "AGE", b3: "X" });
    expect(kept).toEqual({ b1: "correct", b2: "wrong" });
  });

  it("keeps the notes of the boxes whose mark is still shown", () => {
    const kept = guidedStatusesStillValid(blanks, checked, { b1: "DM", b2: "SEX" });
    expect(Object.keys(guidedNotesStillValid(checked, kept))).toEqual(["b3"]);
  });

  it("loads a save made before notes existed, without notes", () => {
    window.localStorage.setItem(
      guidedSubmissionKey("F01"),
      JSON.stringify({ score: 50, values: { b1: "DM" }, statuses: { b1: "correct" } })
    );
    expect(loadGuidedSubmission("F01")).toEqual({
      score: 50,
      values: { b1: "DM" },
      statuses: { b1: "correct" },
      notes: {},
    });
  });

  it("drops saved notes that are not notes", () => {
    window.localStorage.setItem(
      guidedSubmissionKey("F01"),
      JSON.stringify({ ...checked, notes: { b1: "oops", b2: { wrote: 1 }, b3: checked.notes.b3 } })
    );
    expect(loadGuidedSubmission("F01")?.notes).toEqual({ b3: checked.notes.b3 });
  });

  it("is restored on revisit and gone after clearing", () => {
    saveGuidedSubmission("F01", checked);
    expect(loadGuidedSubmission("F01")).toEqual(checked);
    expect(loadGuidedSubmission("F03")).toBeNull();
    clearGuidedSubmission("F01");
    expect(loadGuidedSubmission("F01")).toBeNull();
  });
});
