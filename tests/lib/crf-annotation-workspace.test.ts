import { describe, expect, it } from "vitest";
import { pickLessonForms } from "@/lib/crf-annotation-workspace";
import type { CrfAnnotation } from "@/lib/types/crf-annotation";

/**
 * Pure-helper coverage for lib/crf-annotation-workspace.ts (06.1-06 Task 2):
 * pickLessonForms()'s scope filter.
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
