/**
 * Free-mode placement rule: an annotation sits next to the field it
 * describes, the way an annotated CRF is drawn, never in the page's side
 * margins. Pure function on page-coordinate rects so it can be unit-tested;
 * CrfAnnotationPanel applies it after every drop, nudge or new box.
 */
import type { CrfAnnotation, CrfRect } from "@/lib/types/crf-annotation";

/** How far (px) a box may sit from the edge of its field. */
export const NEAR_FIELD_PX = 24;
/** Inner margin kept from the edge of the CRF content area. */
export const CONTENT_INSET_PX = 4;

const clamp = (v: number, lo: number, hi: number) => (lo > hi ? lo : Math.min(Math.max(v, lo), hi));

/**
 * Where `a` has to move so it is (1) inside the CRF content area, not in a
 * margin, and (2) for a field annotation, within NEAR_FIELD_PX of its
 * field's edge. Returns null when it is already fine. Domain labels and
 * boxes not yet linked to a field only have to stay inside the content.
 */
export function placementFix(
  a: Pick<CrfAnnotation, "kind" | "anchorId" | "rect">,
  anchors: Readonly<Record<string, CrfRect>>,
  content: CrfRect,
  pageAnchorId: string
): { x: number; y: number } | null {
  const { w, h } = a.rect;
  let { x, y } = a.rect;

  const field = a.kind !== "domain" && a.anchorId && a.anchorId !== pageAnchorId ? anchors[a.anchorId] : undefined;
  if (field) {
    x = clamp(x, field.x - NEAR_FIELD_PX - w, field.x + field.w + NEAR_FIELD_PX);
    y = clamp(y, field.y - NEAR_FIELD_PX - h, field.y + field.h + NEAR_FIELD_PX);
  }

  const inset = CONTENT_INSET_PX;
  x = clamp(x, content.x + inset, content.x + content.w - inset - w);
  y = clamp(y, content.y + inset, content.y + content.h - inset - h);

  if (Math.abs(x - a.rect.x) < 0.5 && Math.abs(y - a.rect.y) < 0.5) return null;
  return { x, y };
}
