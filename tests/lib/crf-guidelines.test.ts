import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  getGuidelinePage,
  MSG_GUIDELINE_PAGES,
  readingMinutes,
} from "@/lib/crf-lab/guidelines";
import rules from "@/lib/crf-grading/data/msg-rules.json";

describe("MSG guideline pages", () => {
  it("have unique slugs that resolve", () => {
    const slugs = MSG_GUIDELINE_PAGES.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(getGuidelinePage(slug)?.slug).toBe(slug);
  });

  it("draw examples only in the grader's palette colours", () => {
    const fills = MSG_GUIDELINE_PAGES.flatMap((p) => p.rules.flatMap((r) => r.examples ?? [])).map((e) => e.fill);
    for (const fill of fills) expect(rules.palette).toContain(fill);
  });

  it("don't use the graded pages' domains in examples", () => {
    const text = MSG_GUIDELINE_PAGES.flatMap((p) => [
      ...p.rules.flatMap((r) => r.examples ?? []),
      ...p.cheatSheet.flatMap((row) => row.boxes),
    ]).map((e) => e.text).join(" ");
    expect(text).not.toMatch(/\b(DM|DS|VS)[A-Z]*\b/);
  });

  it("are linked from the home page", () => {
    expect(readFileSync("components/home/learning-path.tsx", "utf8")).toContain('href="/guidelines"');
  });

  it("give every page a reading time of at least a minute", () => {
    for (const page of MSG_GUIDELINE_PAGES) expect(readingMinutes(page)).toBeGreaterThanOrEqual(1);
  });

  it("point every cheat-sheet row at a rule of its own topic", () => {
    for (const page of MSG_GUIDELINE_PAGES) {
      expect(page.cheatSheet.length).toBeGreaterThan(0);
      for (const row of page.cheatSheet) expect(page.rules[row.rule]).toBeDefined();
    }
  });
});
