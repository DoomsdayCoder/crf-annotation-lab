import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  CRF_ANNOTATION_KINDS,
  CRF_LAYER_SHORTCUT_KEYS,
  CRF_PALETTE,
  DEFAULT_CRF_STYLE,
  applyCrfStylePatch,
  createCrfToolbarFacade,
  crfKindFromText,
  crfKindPatch,
  hexToRgb,
  isolateFromLayerShortcuts,
  parseCrfFontSize,
  reflectCrfSelectionStyle,
  rgbToHex,
  type CrfToolbarKind,
  type CrfToolbarLive,
} from "@/lib/crf-annotation-toolbar";

/**
 * SSR import-safety, facade contract, selection-reflection and converter
 * coverage for the typed toolbar model (06.1.1 D-03/D-04). The first
 * describe replaces the retired vendor toolbar.js import-safety case in
 * tests/lib/crf-trainer-ui.test.ts, which 06.1.1-05 deletes once the
 * vendor module itself is retired. Plans 04 and 06 extend this file's
 * export-list assertion as they add helpers (fill/text colour, border
 * style).
 */
describe("SSR import safety", () => {
  it("imports cleanly without a DOM and exports the toolbar model", async () => {
    const mod = await import("@/lib/crf-annotation-toolbar");
    expect(Array.isArray(mod.CRF_PALETTE)).toBe(true);
    expect(mod.CRF_PALETTE).toHaveLength(4);
    expect(typeof mod.DEFAULT_CRF_STYLE).toBe("object");
    expect(Array.isArray(mod.CRF_ANNOTATION_KINDS)).toBe(true);
    expect(mod.CRF_ANNOTATION_KINDS).toHaveLength(2);
    expect(mod.CRF_FLASH_MS).toBe(4000);
    expect(typeof mod.rgbToHex).toBe("function");
    expect(typeof mod.hexToRgb).toBe("function");
    expect(typeof mod.parseCrfFontSize).toBe("function");
    expect(typeof mod.createCrfToolbarFacade).toBe("function");
    expect(typeof mod.reflectCrfSelectionStyle).toBe("function");
    expect(typeof mod.applyCrfStylePatch).toBe("function");
    expect(typeof mod.isolateFromLayerShortcuts).toBe("function");
    expect(mod.CRF_LAYER_SHORTCUT_KEYS).toBeInstanceOf(Set);
    expect(mod.CRF_LAYER_SHORTCUT_KEYS.size).toBe(9);
  });
});

function makeLive(initial: CrfToolbarLive): { current: CrfToolbarLive } {
  return { current: initial };
}

describe("createCrfToolbarFacade", () => {
  it("armed() returns live.current.armed", () => {
    const live = makeLive({ armed: "variable", style: DEFAULT_CRF_STYLE });
    const facade = createCrfToolbarFacade(live, {
      onArmedChange: vi.fn(),
      syncLayers: vi.fn(),
      onFlash: vi.fn(),
    });
    expect(facade.armed()).toBe("variable");
  });

  it("style() returns a copy: mutating it leaves live.current.style unchanged", () => {
    const live = makeLive({ armed: "", style: { ...DEFAULT_CRF_STYLE } });
    const facade = createCrfToolbarFacade(live, {
      onArmedChange: vi.fn(),
      syncLayers: vi.fn(),
      onFlash: vi.fn(),
    });
    const style = facade.style();
    style.bold = true;
    style.fill = "0,0,0";
    expect(live.current.style.bold).toBe(false);
    expect(live.current.style.fill).toBe(DEFAULT_CRF_STYLE.fill);
  });

  it("write-before-sync: setArmed(kind, true) writes live.current BEFORE calling syncLayers, which calls syncLayers exactly once", () => {
    const live = makeLive({ armed: "domain", style: DEFAULT_CRF_STYLE });
    const seenDuringSync: CrfToolbarKind[] = [];
    const onArmedChange = vi.fn();
    const syncLayers = vi.fn(() => {
      seenDuringSync.push(facade.armed());
    });
    const facade = createCrfToolbarFacade(live, {
      onArmedChange,
      syncLayers,
      onFlash: vi.fn(),
    });

    facade.setArmed("", true);

    expect(syncLayers).toHaveBeenCalledTimes(1);
    expect(seenDuringSync).toEqual([""]);
    expect(onArmedChange).toHaveBeenCalledWith("");
    expect(facade.armed()).toBe("");
  });

  it("setArmed(kind) with notify omitted updates armed(), calls onArmedChange, and never calls syncLayers", () => {
    const live = makeLive({ armed: "", style: DEFAULT_CRF_STYLE });
    const onArmedChange = vi.fn();
    const syncLayers = vi.fn();
    const facade = createCrfToolbarFacade(live, { onArmedChange, syncLayers, onFlash: vi.fn() });

    facade.setArmed("variable");

    expect(facade.armed()).toBe("variable");
    expect(onArmedChange).toHaveBeenCalledWith("variable");
    expect(syncLayers).not.toHaveBeenCalled();
  });

  it("flash(message) calls onFlash with the same string", () => {
    const live = makeLive({ armed: "", style: DEFAULT_CRF_STYLE });
    const onFlash = vi.fn();
    const facade = createCrfToolbarFacade(live, {
      onArmedChange: vi.fn(),
      syncLayers: vi.fn(),
      onFlash,
    });

    facade.flash("Drop the handle on a CRF field, option or column heading.");

    expect(onFlash).toHaveBeenCalledWith(
      "Drop the handle on a CRF field, option or column heading."
    );
  });
});

describe("reflectCrfSelectionStyle", () => {
  it("reflects a selected annotation's style into the live ref and returns it, leaving armed unchanged", () => {
    const live = makeLive({ armed: "variable", style: DEFAULT_CRF_STYLE });
    const facade = createCrfToolbarFacade(live, {
      onArmedChange: vi.fn(),
      syncLayers: vi.fn(),
      onFlash: vi.fn(),
    });

    const reflected = reflectCrfSelectionStyle(live, {
      style: { bold: true, fill: "255,255,150" },
    });

    const expected = { ...DEFAULT_CRF_STYLE, bold: true, fill: "255,255,150" };
    expect(reflected).toEqual(expected);
    expect(facade.style()).toEqual(expected);
    expect(live.current.armed).toBe("variable");
  });

  it("returns null and leaves live untouched for a null annotation (deselecting)", () => {
    const initial: CrfToolbarLive = { armed: "note", style: DEFAULT_CRF_STYLE };
    const live = makeLive(initial);

    const reflected = reflectCrfSelectionStyle(live, null);

    expect(reflected).toBeNull();
    expect(live.current).toBe(initial);
  });
});

describe("applyCrfStylePatch (D-04)", () => {
  function makeLayers() {
    return [{ applyStyle: vi.fn() }, { applyStyle: vi.fn() }];
  }

  it("(i) merges the patch into live.current.style, returns the merged style, and leaves armed unchanged", () => {
    const live = makeLive({ armed: "domain", style: { ...DEFAULT_CRF_STYLE } });
    const layers = makeLayers();

    const result = applyCrfStylePatch(live, { bold: true }, layers);

    const expected = { ...DEFAULT_CRF_STYLE, bold: true };
    expect(result).toEqual(expected);
    const facade = createCrfToolbarFacade(live, {
      onArmedChange: vi.fn(),
      syncLayers: vi.fn(),
      onFlash: vi.fn(),
    });
    expect(facade.style()).toEqual(expected);
    expect(live.current.armed).toBe("domain");
  });

  it("(ii) forwards the bare patch to each layer's applyStyle exactly once, never the merged style", () => {
    const live = makeLive({ armed: "", style: { ...DEFAULT_CRF_STYLE } });
    const layers = makeLayers();

    applyCrfStylePatch(live, { bold: true }, layers);

    for (const layer of layers) {
      expect(layer.applyStyle).toHaveBeenCalledTimes(1);
      expect(layer.applyStyle).toHaveBeenCalledWith({ bold: true });
    }
  });

  it("(iii) a second call keeps prior patched fields and merges the new one", () => {
    const live = makeLive({ armed: "", style: { ...DEFAULT_CRF_STYLE } });
    const layers = makeLayers();

    applyCrfStylePatch(live, { bold: true }, layers);
    const result = applyCrfStylePatch(live, { fontSize: 14 }, layers);

    expect(result).toEqual({ ...DEFAULT_CRF_STYLE, bold: true, fontSize: 14 });
  });

  it("(iv) with layers empty, it still updates live and returns the merged style", () => {
    const live = makeLive({ armed: "", style: { ...DEFAULT_CRF_STYLE } });

    const result = applyCrfStylePatch(live, { textColor: "255,0,0" }, []);

    expect(result).toEqual({ ...DEFAULT_CRF_STYLE, textColor: "255,0,0" });
    expect(live.current.style).toEqual({ ...DEFAULT_CRF_STYLE, textColor: "255,0,0" });
  });
});

describe("rgbToHex / hexToRgb", () => {
  it('rgbToHex("191,255,255") is "#bfffff"', () => {
    expect(rgbToHex("191,255,255")).toBe("#bfffff");
  });

  it('hexToRgb("#bfffff") is "191,255,255"', () => {
    expect(hexToRgb("#bfffff")).toBe("191,255,255");
  });

  it("every CRF_PALETTE entry round-trips through rgbToHex/hexToRgb", () => {
    for (const rgb of CRF_PALETTE) {
      expect(hexToRgb(rgbToHex(rgb))).toBe(rgb);
    }
  });
});

describe("parseCrfFontSize", () => {
  it.each([
    ["14", 14],
    ["12.6", 13],
    ["6", 6],
    ["36", 36],
    ["5", null],
    ["37", null],
    ["", null],
    ["abc", null],
  ])("parseCrfFontSize(%s) is %s", (raw, expected) => {
    expect(parseCrfFontSize(raw)).toBe(expected);
  });
});

describe("CRF_ANNOTATION_KINDS", () => {
  it("is Select and Annotate, in that order", () => {
    expect(CRF_ANNOTATION_KINDS.map((k) => k.label)).toEqual(["Select", "Annotate"]);
    expect(CRF_ANNOTATION_KINDS.map((k) => k.kind)).toEqual(["", "variable"]);
  });
});

describe("crfKindFromText (one Annotate tool)", () => {
  it.each([
    ["DM (Demographics)", "domain"],
    ["VS (Vital Signs)", "domain"],
    ["BRTHDTC", "variable"],
    ["SEX", "variable"],
    ["VSORRES when VSTESTCD = SYSBP", "variable"],
    ["DSDECOD = INFORMED CONSENT OBTAINED", "variable"],
    ["RACEOTH in SUPPDM", "variable"],
    ["[NOT SUBMITTED]", "variable"],
    ["AGE / AGEU", "variable"],
    ["Derived from the date of birth", "note"],
    ["Collected in SV (Subject Visits)", "note"],
  ])("%s is a %s", (text, kind) => {
    expect(crfKindFromText(text)).toBe(kind);
  });

  it("crfKindPatch anchors a new domain label to the page and clears it when it stops being one", () => {
    expect(crfKindPatch({ formId: "F03", kind: "variable", text: "DM (Demographics)" })).toEqual({
      kind: "domain",
      anchorId: "F03_PAGE",
      anchorMethod: "page",
    });
    expect(crfKindPatch({ formId: "F03", kind: "domain", text: "SEX" })).toEqual({
      kind: "variable",
      anchorId: null,
      anchorMethod: null,
    });
    expect(crfKindPatch({ formId: "F03", kind: "variable", text: "Not collected" })).toEqual({
      kind: "note",
    });
    expect(crfKindPatch({ formId: "F03", kind: "variable", text: "SEX" })).toBeNull();
  });
});

/**
 * Select keyboard isolation (06.1.1-06 D-03/D-04). layer.js's `onKey`
 * listens on `document` at the bubble phase with no capture option, so a
 * React `onKeyDown` handler that calls `nativeEvent.stopImmediatePropagation()`
 * stops every later `document` keydown listener -- layer.js's `onKey` AND
 * the panel's undo/redo listener alike. `isolateFromLayerShortcuts` is
 * therefore key-scoped: it must stop exactly the nine keys in
 * `CRF_LAYER_SHORTCUT_KEYS`, and nothing else -- undo/redo keys included.
 */
type FakeEventMods = { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean };

function fake(key: string, mods: FakeEventMods = {}) {
  return {
    key,
    ...mods,
    nativeEvent: {
      stopImmediatePropagation: vi.fn(),
      stopPropagation: vi.fn(),
      preventDefault: vi.fn(),
    },
    stopPropagation: vi.fn(),
    preventDefault: vi.fn(),
    preventBaseUIHandler: vi.fn(),
  };
}

type FakeEvent = ReturnType<typeof fake>;

/** Sums the call counts of every spy EXCEPT nativeEvent.stopImmediatePropagation. */
function otherSpyCalls(event: FakeEvent): number {
  return (
    event.nativeEvent.stopPropagation.mock.calls.length +
    event.nativeEvent.preventDefault.mock.calls.length +
    event.stopPropagation.mock.calls.length +
    event.preventDefault.mock.calls.length +
    event.preventBaseUIHandler.mock.calls.length
  );
}

describe("isolateFromLayerShortcuts (Select keyboard isolation)", () => {
  it("(i) CRF_LAYER_SHORTCUT_KEYS is exactly the nine keys layer.js's onKey acts on", () => {
    expect([...CRF_LAYER_SHORTCUT_KEYS].sort()).toEqual(
      [
        "Escape",
        "Enter",
        "F2",
        "Delete",
        "Backspace",
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
      ].sort()
    );

    // Source pin: layer.js is byte-identical to the vendor original
    // (cmp-gated elsewhere) -- this documents where the set comes from.
    const layerSrc = readFileSync(
      resolve(process.cwd(), "lib/crf-trainer/annotate/layer.js"),
      "utf8"
    );
    expect(layerSrc).toContain("e.key === 'Escape'");
    expect(layerSrc).toContain("e.key === 'Delete' || e.key === 'Backspace'");
    expect(layerSrc).toContain("e.key === 'Enter' || e.key === 'F2'");
    expect(layerSrc).toContain("e.key.startsWith('Arrow')");
  });

  it("(ii) each of the nine layer keys calls nativeEvent.stopImmediatePropagation once, and no other spy", () => {
    for (const key of CRF_LAYER_SHORTCUT_KEYS) {
      const event = fake(key);
      isolateFromLayerShortcuts(event);
      expect(event.nativeEvent.stopImmediatePropagation).toHaveBeenCalledTimes(1);
      expect(otherSpyCalls(event)).toBe(0);
    }
  });

  it("(iii) modified layer keys are still stopped -- layer.js's onKey ignores modifiers", () => {
    for (const [key, mods] of [
      ["ArrowDown", { ctrlKey: true }],
      ["Backspace", { metaKey: true }],
      ["Delete", { ctrlKey: true }],
    ] as const) {
      const event = fake(key, mods);
      isolateFromLayerShortcuts(event);
      expect(event.nativeEvent.stopImmediatePropagation).toHaveBeenCalledTimes(1);
      expect(otherSpyCalls(event)).toBe(0);
    }
  });

  it("lets Ctrl+Z, Cmd+Z, Ctrl+Shift+Z and Ctrl+Y through to the panel's undo listener", () => {
    // Regression test for the superseded unconditional handler, which
    // stopped every key -- swallowing Ctrl+Z whenever focus was on the
    // Border trigger, since Base UI returns focus there after a mouse
    // selection.
    for (const [key, mods] of [
      ["z", { ctrlKey: true }],
      ["z", { metaKey: true }],
      ["Z", { ctrlKey: true, shiftKey: true }],
      ["y", { ctrlKey: true }],
    ] as const) {
      const event = fake(key, mods);
      isolateFromLayerShortcuts(event);
      expect(event.nativeEvent.stopImmediatePropagation).not.toHaveBeenCalled();
      expect(otherSpyCalls(event)).toBe(0);
    }
  });

  it("(v) other keys (Tab, Home, End, Space, typeahead letters) pass through untouched", () => {
    for (const key of ["Tab", "Home", "End", " ", "s"]) {
      const event = fake(key);
      isolateFromLayerShortcuts(event);
      expect(event.nativeEvent.stopImmediatePropagation).not.toHaveBeenCalled();
      expect(otherSpyCalls(event)).toBe(0);
    }
  });

  it("(vi) real dispatch order on a shared EventTarget: layer keys stop a later listener, undo/redo keys reach it", () => {
    // Node has EventTarget and Event natively -- no jsdom needed. Node's
    // Event carries no `key`, so a closure variable stands in for it.
    const target = new EventTarget();
    let currentKey = "";

    // Listener A: the handler under test, registered first.
    target.addEventListener("keydown", (e) => {
      isolateFromLayerShortcuts({ key: currentKey, nativeEvent: e as unknown as FakeEvent["nativeEvent"] });
    });

    // Listener B: stands in for layer.js's onKey and the panel's undo
    // listener, registered after A -- exactly like document's real
    // listener order (React root first, then layer.js, then the panel).
    const listenerB = vi.fn();
    target.addEventListener("keydown", listenerB);

    currentKey = "ArrowDown";
    target.dispatchEvent(new Event("keydown"));
    expect(listenerB).toHaveBeenCalledTimes(0);

    currentKey = "z";
    target.dispatchEvent(new Event("keydown"));
    expect(listenerB).toHaveBeenCalledTimes(1);
  });
});
