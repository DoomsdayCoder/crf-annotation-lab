import { describe, expect, it } from "vitest";
import { runFixtures } from "@/tests/fixtures/crf-grader.fixtures.js";
import key from "@/lib/crf-grading/data/answer-key.json";
import rules from "@/lib/crf-grading/data/msg-rules.json";

/**
 * Faithful-port proof for the verbatim grader copy (RESEARCH "Don't Hand-Roll",
 * D-04/D-05). This replaces the vendor's run-grader-tests.mjs Node runner:
 * instead of a standalone script that prints ok/FAIL lines, the vendor's own
 * 54 grader fixtures (tests/fixtures/crf-grader.fixtures.js, one import line
 * changed) run once here under vitest against the copied answer key and
 * rules, so every fixture becomes its own reportable test case.
 */

const results = runFixtures(key, rules);

describe("crf grader port (vendor fixtures)", () => {
  it("runs exactly 54 fixtures", () => {
    expect(results).toHaveLength(54);
  });

  it.each(results.map((r) => [r.name, r] as const))("%s", (_name, r) => {
    if (!r.pass) {
      const failing = r.asserts
        .filter((a: { ok: boolean; msg?: string }) => !a.ok)
        .map((a: { ok: boolean; msg?: string }) => a.msg)
        .join("; ");
      expect.fail(failing);
    }
    expect(r.pass).toBe(true);
  });

  it("'Form 3 perfect annotation scores 100%' reports overall 100", () => {
    const r = results.find((x) => x.name === "Form 3 perfect annotation scores 100%");
    expect(r).toBeDefined();
    expect(r?.report.score.overall).toBe(100);
  });
});
