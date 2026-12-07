import { describe, expect, it } from "vitest";
import { buildCrfInspectorHtml } from "@/lib/crf-annotation-inspector";
import type { CrfReportView } from "@/lib/types/crf-annotation";

const REPORT: CrfReportView = {
  formId: "F08",
  score: { overall: 40, l1: 50, l2Hard: 0, l2SoftAndL3: 0, l1Total: 2 },
  mapping: [
    { anchorId: "F08_TIME", result: "missing", facts: [] },
    { anchorId: "F08_HEART_RATE", result: "correct", facts: [{ var: "VSORRES", special: null, value: null, ctx: null, supp: null }] },
  ],
  parseErrors: [],
  conventions: [{ id: "R-X", severity: "hard", message: "bad <b>", anchorId: "F08_TIME" }],
  layout: [],
};
const NAMES = { F08_TIME: "Time", F08_HEART_RATE: "Heart rate" };

describe("buildCrfInspectorHtml", () => {
  const html = buildCrfInspectorHtml(REPORT, {}, NAMES);

  it("shows the score bar, chips and mapped counter", () => {
    expect(html).toContain('<span class="insp__pct">40%</span>');
    expect(html).toContain('<span style="width:40%">');
    expect(html).toContain('<span class="insp__chip">Mapping 1/2</span>');
    expect(html).toContain('<span class="insp__chip">Conventions 1</span>');
    expect(html).toContain('<span class="insp__chip">Layout 0</span>');
    expect(html).not.toMatch(/L[123] /);
    expect(html).toContain("1 / 2 mapped");
  });

  it("has tabs with counts; Conventions turns red for a hard finding", () => {
    expect(html).toContain('data-tab="mapping" aria-selected="true">Mapping <span class="insp__count">2</span>');
    expect(html).toContain('Conventions <span class="insp__count insp__count--hard">1</span>');
    expect(html).toContain('data-panel="conventions" hidden');
  });

  it("has All / Missing / Mapped filter pills", () => {
    expect(html).toContain("All (2)");
    expect(html).toContain("Missing (1)");
    expect(html).toContain("Mapped (1)");
  });

  it("shows field names; the mapped value only on mapped rows; no ? hint", () => {
    expect(html).toContain('<div class="insp__label">Time</div></div>');
    expect(html).toContain('<div class="insp__label">Heart rate</div><div class="insp__got mono">VSORRES</div>');
    expect(html).not.toContain("rpt__hint");
    expect(html).not.toContain("MISSING");
  });

  it("escapes finding text and keeps the chosen tab and filter", () => {
    expect(html).toContain("bad &lt;b&gt;");
    const kept = buildCrfInspectorHtml(REPORT, {}, NAMES, { tab: "conventions", filter: "missing" });
    expect(kept).toContain('<div class="insp" data-filter="missing">');
    expect(kept).toContain('data-panel="mapping" hidden');
    expect(kept).toContain('data-filter="missing" aria-pressed="true"');
  });
});
