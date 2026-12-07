import { describe, expect, it } from "vitest";
import { NEAR_FIELD_PX, placementFix } from "@/lib/crf-lab/placement";
import type { CrfRect } from "@/lib/types/crf-annotation";

const CONTENT: CrfRect = { x: 160, y: 0, w: 960, h: 816 };
const ANCHORS: Record<string, CrfRect> = {
  F03_SEX: { x: 200, y: 300, w: 880, h: 26 },
  F03_HDR_SITE_NO: { x: 420, y: 70, w: 220, h: 40 },
};

function box(overrides: Partial<{ kind: "domain" | "variable" | "note"; anchorId: string | null; rect: CrfRect }>) {
  return { kind: "variable" as const, anchorId: "F03_SEX", rect: { x: 700, y: 302, w: 60, h: 22 }, ...overrides };
}

describe("placementFix", () => {
  it("leaves a box that already sits beside its field alone", () => {
    expect(placementFix(box({}), ANCHORS, CONTENT, "F03_PAGE")).toBeNull();
  });

  it("pulls a box out of the right margin back into the form", () => {
    const fix = placementFix(box({ rect: { x: 1150, y: 302, w: 60, h: 22 } }), ANCHORS, CONTENT, "F03_PAGE");
    expect(fix).not.toBeNull();
    expect(fix!.x + 60).toBeLessThanOrEqual(CONTENT.x + CONTENT.w);
    expect(fix!.y).toBe(302);
  });

  it("pulls a box out of the left margin", () => {
    const fix = placementFix(box({ rect: { x: 20, y: 302, w: 60, h: 22 } }), ANCHORS, CONTENT, "F03_PAGE");
    expect(fix!.x).toBeGreaterThanOrEqual(CONTENT.x);
  });

  it("moves a box that is far above or below its field back next to it", () => {
    const below = placementFix(box({ rect: { x: 700, y: 600, w: 60, h: 22 } }), ANCHORS, CONTENT, "F03_PAGE");
    expect(below).toEqual({ x: 700, y: 300 + 26 + NEAR_FIELD_PX });
    const above = placementFix(box({ rect: { x: 700, y: 100, w: 60, h: 22 } }), ANCHORS, CONTENT, "F03_PAGE");
    expect(above).toEqual({ x: 700, y: 300 - NEAR_FIELD_PX - 22 });
  });

  it("keeps a header-cell box next to its cell", () => {
    const fix = placementFix(
      box({ anchorId: "F03_HDR_SITE_NO", rect: { x: 1000, y: 80, w: 60, h: 22 } }),
      ANCHORS,
      CONTENT,
      "F03_PAGE"
    );
    expect(fix).toEqual({ x: 420 + 220 + NEAR_FIELD_PX, y: 80 });
  });

  it("only keeps domain labels and unlinked boxes inside the form", () => {
    const domain = box({ kind: "domain", anchorId: "F03_PAGE", rect: { x: 600, y: 10, w: 120, h: 22 } });
    expect(placementFix(domain, ANCHORS, CONTENT, "F03_PAGE")).toBeNull();
    const domainInMargin = { ...domain, rect: { x: 1180, y: 10, w: 120, h: 22 } };
    expect(placementFix(domainInMargin, ANCHORS, CONTENT, "F03_PAGE")!.x).toBe(CONTENT.x + CONTENT.w - 4 - 120);
    const unlinked = box({ anchorId: null, rect: { x: 600, y: 700, w: 60, h: 22 } });
    expect(placementFix(unlinked, ANCHORS, CONTENT, "F03_PAGE")).toBeNull();
  });
});
