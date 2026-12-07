import assert from "node:assert/strict";
import { describe, expect, it } from "vitest";
import { inferAnchor, score, TIE_PX } from "@/lib/crf-trainer/annotate/anchoring";

/**
 * SSR-import-safety, anchoring, rendering and report-escaping coverage for the
 * verbatim-ported vendor UI modules (06.1-03-PLAN.md Task 1). This surface is
 * server-rendered by Next.js (06.1-06 mounts it inside a client component, but
 * the module graph itself is imported during SSR) -- a module that touches the
 * DOM at import time (not just inside a called function) would crash the page,
 * so the import-safety test below dynamically imports every copied module in
 * vitest's node environment (no document, no window) and asserts it resolves
 * cleanly with its expected exports.
 *
 * The three inferAnchor tests are ported, not reinvented, from the vendor's
 * own extra_data/crf-system/annotation_trainer/tests/annotate.test.mjs (lines
 * 106-128): same names, same node:assert/strict assertions, `test(` -> `it(`.
 *
 * The vendor toolbar was ported to React in 06.1.1 (D-03), so its
 * SSR-import-safety case moved to the typed module's own test, in
 * tests/lib/crf-annotation-toolbar.test.ts.
 */

describe("lib/crf-trainer SSR import safety", () => {
  it("renderer.js imports cleanly and exports esc + renderForm", async () => {
    const mod = await import("@/lib/crf-trainer/crf/renderer.js");
    expect(typeof mod.esc).toBe("function");
    expect(typeof mod.renderForm).toBe("function");
  });

  it("geometry.js imports cleanly and exports buildSnapshot", async () => {
    const mod = await import("@/lib/crf-trainer/crf/geometry.js");
    expect(typeof mod.buildSnapshot).toBe("function");
  });

  it("layer.js imports cleanly and exports mountLayer", async () => {
    const mod = await import("@/lib/crf-trainer/annotate/layer.js");
    expect(typeof mod.mountLayer).toBe("function");
  });

  it("anchoring.js imports cleanly and exports inferAnchor", async () => {
    const mod = await import("@/lib/crf-trainer/annotate/anchoring.js");
    expect(typeof mod.inferAnchor).toBe("function");
  });

  it("report.js imports cleanly and exports renderReport", async () => {
    const mod = await import("@/lib/crf-trainer/ui/report.js");
    expect(typeof mod.renderReport).toBe("function");
  });
});

describe("inferAnchor (ported from vendor annotate.test.mjs)", () => {
  it("inferAnchor: aligned row wins over its neighbours; straddling two rows is ambiguous", () => {
    const rows = {
      A: { x: 100, y: 100, w: 800, h: 30 },
      B: { x: 100, y: 130, w: 800, h: 30 },
      C: { x: 100, y: 160, w: 800, h: 30 },
    };
    const inGutter = (y: number) => ({ x: 940, y, w: 100, h: 20 });
    const mid = inferAnchor(inGutter(105), rows); // inside row A only
    assert.equal(mid.best, "A");
    assert.deepEqual(mid.choices, ["A"]);
    const straddle = inferAnchor(inGutter(120), rows); // covers A and B equally
    assert.deepEqual(straddle.choices.sort(), ["A", "B"]);
  });

  it("inferAnchor: vertical alignment beats horizontal closeness", () => {
    const near = { x: 500, y: 300, w: 50, h: 30 }; // horizontally close, vertically far
    const level = { x: 100, y: 100, w: 300, h: 30 }; // far to the left but level with the note
    const r = inferAnchor({ x: 560, y: 105, w: 60, h: 20 }, { near, level });
    assert.equal(r.best, "level");
    assert.ok(
      score({ x: 560, y: 105, w: 60, h: 20 }, near) -
        score({ x: 560, y: 105, w: 60, h: 20 }, level) >
        TIE_PX
    );
  });

  it("inferAnchor returns no best when there are no eligible anchors", () => {
    assert.deepEqual(inferAnchor({ x: 0, y: 0, w: 10, h: 10 }, {}), { best: null, choices: [] });
  });
});

describe("renderForm (crf/renderer.js)", () => {
  it("renders anchors for the page, header band and field row, and escapes the title", async () => {
    const { renderForm } = await import("@/lib/crf-trainer/crf/renderer.js");
    const form = {
      formId: "X01",
      number: 1,
      title: "A <b> title",
      instructions: "Read me",
      header: ["SUBJECT_ID"],
      sections: [
        {
          type: "fieldTable",
          rows: [{ label: "Field one", anchorId: "X01_FIELD", input: { kind: "text" } }],
        },
      ],
    };
    const html = renderForm(form);
    expect(html).toContain('data-form-id="X01"');
    expect(html).toContain('data-anchor-id="X01_PAGE"');
    expect(html).toContain('data-anchor-id="X01_HDR_SUBJECT_ID"');
    expect(html).toContain('data-anchor-id="X01_FIELD"');
    expect(html).toContain("A &lt;b&gt; title");
  });
});

describe("renderReport (ui/report.js)", () => {
  function baseReport(overrides: Record<string, unknown> = {}) {
    return {
      score: { overall: 0, l1: 0, l2Hard: 0, l2SoftAndL3: 0 },
      mapping: [],
      conventions: [],
      layout: [],
      parseErrors: [],
      ...overrides,
    };
  }
  const rules = { rules: {} };

  it("shows the SME-review tag and 'Also acceptable' for a correct row carrying a multi-alternative entry", async () => {
    const { renderReport } = await import("@/lib/crf-trainer/ui/report.js");
    const row = {
      anchorId: "X01_FIELD",
      result: "correct",
      facts: [{ var: "SEX", value: "M" }],
      entry: {
        status: "SME_REVIEW",
        accept: [{ facts: [{ var: "SEX", value: "M" }] }, { facts: [{ var: "SEX", value: "MALE" }] }],
      },
    };
    const html = renderReport(baseReport({ mapping: [row] }), rules);
    expect(html).toContain('<span aria-hidden="true">✓</span> Correct answer, good job');
    expect(html).toContain("Also acceptable:");
  });

  it("adds neither the SME-review tag nor 'Also acceptable' for a wrong row with no entry", async () => {
    const { renderReport } = await import("@/lib/crf-trainer/ui/report.js");
    const row = { anchorId: "X01_OTHER", result: "wrong", facts: [] };
    const html = renderReport(baseReport({ mapping: [row] }), rules);
    expect(html).not.toContain("Correct answer, good job");
    expect(html).not.toContain("Also acceptable:");
  });

  it("hides the field id behind a '?' hint that reveals the plain field name", async () => {
    const { renderReport } = await import("@/lib/crf-trainer/ui/report.js");
    const row = { anchorId: "X01_FIELD", result: "missing", facts: [] };
    const html = renderReport(baseReport({ mapping: [row] }), { rules: {}, fieldNames: { X01_FIELD: "Field one" } });
    expect(html).toContain('<details class="rpt__hint"><summary title="Hint" aria-label="Hint">?</summary><span class="rpt__hint-text">Field one</span></details>');
    expect(html).not.toContain(">X01_FIELD<");
  });

  it("escapes a parse error's text instead of rendering it as markup", async () => {
    const { renderReport } = await import("@/lib/crf-trainer/ui/report.js");
    const parseError = {
      anchorId: "X01_FIELD",
      text: "<img src=x onerror=alert(1)>",
      error: "bad token",
    };
    const html = renderReport(baseReport({ parseErrors: [parseError] }), rules);
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).not.toContain("<img src=x");
  });

  it("shows a convention finding's rule reference text from rules.rules[id].ref", async () => {
    const { renderReport } = await import("@/lib/crf-trainer/ui/report.js");
    const finding = { id: "R-VAR-01", severity: "soft", message: "test message" };
    const html = renderReport(
      baseReport({ conventions: [finding] }),
      { rules: { "R-VAR-01": { ref: "MSG §3.1.2 #3" } } }
    );
    expect(html).toContain("MSG §3.1.2 #3");
  });

  it("shows the UI-SPEC empty-state copy for all three sections when mapping, conventions and layout are empty", async () => {
    const { renderReport } = await import("@/lib/crf-trainer/ui/report.js");
    const html = renderReport(baseReport(), rules);
    expect(html).toContain("Nothing to grade on this page — add annotations to see results.");
    expect(html).toContain("No convention findings — add annotations to see results.");
    expect(html).toContain("No layout findings — add annotations to see results.");
    expect(html).not.toContain("Nothing to grade on this page.");
    expect(html).not.toContain("No convention findings.");
    expect(html).not.toContain("No layout findings.");
  });

  it("renders a 'Why?' disclosure for a layout finding even though it has no ref (D-07)", async () => {
    const { renderReport } = await import("@/lib/crf-trainer/ui/report.js");
    const finding = { id: "L-OVER-01", severity: "soft", message: "m" };
    const html = renderReport(
      baseReport({ layout: [finding] }),
      { rules: { "L-OVER-01": { description: "Annotation rect overlaps CRF text rects." } } }
    );
    expect(html).toContain(
      '<details class="rpt__why"><summary>Why?</summary><p>Annotation rect overlaps CRF text rects.</p></details>'
    );
    expect(html).not.toContain("rpt__ref");
  });

  it("escapes a rule's description through esc(), the same as every other interpolated field (D-07)", async () => {
    const { renderReport } = await import("@/lib/crf-trainer/ui/report.js");
    const finding = { id: "R-DOM-01", severity: "hard", message: "m" };
    const html = renderReport(
      baseReport({ conventions: [finding] }),
      { rules: { "R-DOM-01": { description: "<img src=x onerror=alert(1)>" } } }
    );
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).not.toContain("<img src=x");
  });

  it("renders no 'Why?' disclosure for a finding whose id has no catalog entry (D-07)", async () => {
    const { renderReport } = await import("@/lib/crf-trainer/ui/report.js");
    const finding = { id: "R-UNKNOWN-01", severity: "hard", message: "m" };
    const html = renderReport(baseReport({ conventions: [finding] }), rules);
    expect(html).not.toContain("rpt__why");
  });

  it("renders no 'Why?' disclosure for a mapping (L1) row, even when the catalog has descriptions (D-07)", async () => {
    const { renderReport } = await import("@/lib/crf-trainer/ui/report.js");
    const row = { anchorId: "X01_FIELD", result: "wrong", facts: [] };
    const html = renderReport(
      baseReport({ mapping: [row] }),
      { rules: { "R-DOM-01": { description: "Every domain annotated on a page has its own domain label on that page." } } }
    );
    expect(html).not.toContain("rpt__why");
  });

  it("orders the 'Why?' disclosure before the 'Show on page' button (D-07, UI-SPEC markup order)", async () => {
    const { renderReport } = await import("@/lib/crf-trainer/ui/report.js");
    const finding = { id: "R-DOM-01", severity: "hard", message: "m", annId: "a_0001" };
    const html = renderReport(
      baseReport({ conventions: [finding] }),
      { rules: { "R-DOM-01": { description: "Every domain annotated on a page has its own domain label on that page." } } }
    );
    const whyIndex = html.indexOf('class="rpt__why"');
    const showIndex = html.indexOf('data-show-ann="a_0001"');
    expect(whyIndex).toBeGreaterThan(-1);
    expect(showIndex).toBeGreaterThan(-1);
    expect(whyIndex).toBeLessThan(showIndex);
  });
});
