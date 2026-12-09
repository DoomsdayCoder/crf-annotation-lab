import { describe, expect, it } from "vitest";
import {
  crfPasteRect,
  crfShortcutFor,
  crfVisibleHeight,
  type CrfKeyEventLike,
} from "@/lib/crf-annotation-shortcuts";

/** A target whose closest() matches only the given selectors' words (e.g. "input"). */
const inside = (...tags: string[]) => ({
  closest: (selector: string) => (tags.some((t) => selector.includes(t)) ? {} : null),
});

function key(k: string, extra: Partial<CrfKeyEventLike> = {}): CrfKeyEventLike {
  return {
    key: k,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    target: inside(),
    ...extra,
  };
}

describe("crfShortcutFor", () => {
  it("A arms Annotate and V selects, in either letter case", () => {
    expect(crfShortcutFor(key("a"))).toBe("annotate");
    expect(crfShortcutFor(key("A"))).toBe("annotate");
    expect(crfShortcutFor(key("v"))).toBe("select");
  });

  it("Ctrl or Cmd with C / V copies and pastes", () => {
    expect(crfShortcutFor(key("c", { ctrlKey: true }))).toBe("copy");
    expect(crfShortcutFor(key("v", { ctrlKey: true }))).toBe("paste");
    expect(crfShortcutFor(key("c", { metaKey: true }))).toBe("copy");
    expect(crfShortcutFor(key("v", { metaKey: true }))).toBe("paste");
  });

  it("does nothing while typing in a box, field or control", () => {
    for (const tag of ["input", "textarea", "select", "contenteditable", "combobox", "listbox", "dialog"]) {
      expect(crfShortcutFor(key("a", { target: inside(tag) }))).toBeNull();
      expect(crfShortcutFor(key("v", { ctrlKey: true, target: inside(tag) }))).toBeNull();
    }
  });

  it("ignores other keys and other modifier combinations", () => {
    expect(crfShortcutFor(key("b"))).toBeNull();
    expect(crfShortcutFor(key("Enter"))).toBeNull();
    expect(crfShortcutFor(key("a", { ctrlKey: true }))).toBeNull();
    expect(crfShortcutFor(key("a", { altKey: true }))).toBeNull();
    expect(crfShortcutFor(key("A", { shiftKey: true }))).toBeNull();
    expect(crfShortcutFor(key("c"))).toBeNull();
    expect(crfShortcutFor(key("v", { ctrlKey: true, shiftKey: true }))).toBeNull();
  });

  it("works when the target has no closest() (document, window)", () => {
    expect(crfShortcutFor(key("a", { target: null }))).toBe("annotate");
    expect(crfShortcutFor(key("a", { target: {} }))).toBe("annotate");
  });
});

describe("crfPasteRect", () => {
  const page = { w: 800, h: 1000 };

  it("puts the left edge at the mouse and centres the box on it vertically", () => {
    expect(crfPasteRect({ w: 100, h: 20 }, { x: 300, y: 400 }, page)).toEqual({ x: 300, y: 390, w: 100, h: 20 });
  });

  it("keeps the box on the page and never resizes it", () => {
    expect(crfPasteRect({ w: 100, h: 20 }, { x: 790, y: 995 }, page)).toEqual({ x: 700, y: 980, w: 100, h: 20 });
    expect(crfPasteRect({ w: 100, h: 20 }, { x: -50, y: 2 }, page)).toEqual({ x: 0, y: 0, w: 100, h: 20 });
  });
});

describe("crfVisibleHeight", () => {
  const view = { top: 100, bottom: 700 };

  it("counts only the part of the page inside the visible area", () => {
    expect(crfVisibleHeight({ top: -300, bottom: 200 }, view)).toBe(100);
    expect(crfVisibleHeight({ top: 500, bottom: 1500 }, view)).toBe(200);
    expect(crfVisibleHeight({ top: 0, bottom: 1000 }, view)).toBe(600);
  });

  it("is 0 for a page fully out of view", () => {
    expect(crfVisibleHeight({ top: 800, bottom: 1800 }, view)).toBe(0);
    expect(crfVisibleHeight({ top: -900, bottom: 50 }, view)).toBe(0);
  });
});
