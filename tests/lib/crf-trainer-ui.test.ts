import assert from "node:assert/strict";
import { describe, expect, it } from "vitest";
import { inferAnchor, score, TIE_PX } from "@/lib/crf-trainer/annotate/anchoring";

/**
 * SSR-import-safety, anchoring and rendering coverage for the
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

  it("report.js imports cleanly and exports factText + acceptText", async () => {
    const mod = await import("@/lib/crf-trainer/ui/report.js");
    expect(typeof mod.factText).toBe("function");
    expect(typeof mod.acceptText).toBe("function");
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
