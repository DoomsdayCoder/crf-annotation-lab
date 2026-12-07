import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createStore } from "@/lib/crf-trainer/annotate/store.js";

/**
 * Faithful-port proof for the verbatim annotation store copy (D-04/D-05
 * posture extended to the store; RESEARCH "Don't Hand-Roll"). Ports the
 * vendor's seven store cases from
 * extra_data/crf-system/annotation_trainer/tests/annotate.test.mjs
 * (lines 19-104) into vitest, unchanged in assertion content, using the
 * vendor's own `node:assert/strict` calls and fakeStorage/ann helpers
 * verbatim. The three inferAnchor cases (lines 106-128) are ported by
 * 06.1-03 alongside the anchoring module.
 */

const fakeStorage = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => {
      m.set(k, v);
    },
    removeItem: (k: string) => {
      m.delete(k);
    },
    clear: () => m.clear(),
    key: (index: number) => Array.from(m.keys())[index] ?? null,
    get length() {
      return m.size;
    },
    m,
  };
};

const ann = (over: Record<string, unknown> = {}) => ({
  formId: "F03",
  kind: "variable",
  text: "BRTHDTC",
  anchorId: "F03_BIRTH_MONTH_YEAR",
  anchorMethod: "leader",
  rect: { x: 10, y: 20, w: 80, h: 22 },
  style: { fill: "191,255,255", bold: false, border: "solid", fontSize: 12, textColor: "0,0,0" },
  ...over,
});

describe("crf trainer store port (vendor cases)", () => {
  it("add assigns sequential ids and update merges rect/style", () => {
    const s = createStore(null);
    const a = s.add(ann());
    const b = s.add(ann({ text: "SEX" }));
    assert.equal(a.id, "a_0001");
    assert.equal(b.id, "a_0002");
    s.update(a.id, { rect: { x: 99 }, style: { bold: true } });
    assert.deepEqual(s.get(a.id).rect, { x: 99, y: 20, w: 80, h: 22 });
    assert.equal(s.get(a.id).style.bold, true);
    assert.equal(s.get(a.id).style.fill, "191,255,255");
  });

  it("has no undo/redo history", () => {
    const s = createStore(null) as Record<string, unknown>;
    for (const name of ["undo", "redo", "canUndo", "canRedo"]) assert.equal(s[name], undefined);
  });

  it("autosave writes per form and a new store restores it after reload", () => {
    const st = fakeStorage();
    const s = createStore(st);
    s.change(() => s.add(ann()));
    s.flush();
    assert.ok(st.m.has("acrf-trainer:v1:F03"));
    const s2 = createStore(st);
    s2.load(["F03", "F08"]);
    assert.equal(s2.list("F03").length, 1);
    assert.equal(s2.list("F03")[0].anchorId, "F03_BIRTH_MONTH_YEAR");
    const c = s2.add(ann({ text: "SEX" }));
    assert.equal(c.id, "a_0002", "ids continue after reload");
  });

  it("load ignores corrupt or foreign entries", () => {
    const st = fakeStorage();
    st.setItem("acrf-trainer:v1:F03", "{not json");
    st.setItem("acrf-trainer:v1:F08", JSON.stringify([ann({ formId: "F03" }), { nope: 1 }]));
    const s = createStore(st);
    s.load(["F03", "F08"]);
    assert.equal(s.list("F03").length, 0);
    assert.equal(s.list("F08").length, 0);
  });

  it("export then import round-trips and rejects bad files", () => {
    const s = createStore(null);
    s.change(() => {
      s.add(ann());
      s.add(ann({ formId: "F08", anchorId: "F08_SYSTOLIC_BP", id: undefined }));
    });
    const dump = JSON.parse(JSON.stringify(s.exportAll()));
    assert.equal(dump.version, 1);
    assert.deepEqual(Object.keys(dump.forms).sort(), ["F03", "F08"]);
    const t = createStore(null);
    assert.equal(t.importAll(dump), 2);
    assert.equal(t.list("F08")[0].anchorId, "F08_SYSTOLIC_BP");
    assert.throws(() => t.importAll({ version: 2, forms: {} }), /not an annotation export/);
    assert.throws(() => t.importAll({ version: 1, forms: { F03: [{ id: "x" }] } }), /invalid or missing/);
    assert.throws(
      () => t.importAll({ version: 1, forms: { F03: [ann({ formId: "F08" })] } }),
      /invalid or missing/,
    );
  });
});
