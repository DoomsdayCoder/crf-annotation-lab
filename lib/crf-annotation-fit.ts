// Free mode: after an annotation's text is edited, the box fits it. The width fits the text on
// one line (so it grows and shrinks as text is added or deleted), and the height is read from a
// hidden copy of the box, so a box that was taller shrinks back.

export const FIT_MIN_W = 36;
export const FIT_MIN_H = 22;
// Left/right padding (4px each) + border (1px each) + a little slack, as vendor layer.js uses.
const FIT_PAD_X = 14;

/** Box width for `text`; `measure` returns the pixel width of a string in the box's font. */
export function annotationFitWidth(text: string, measure: (s: string) => number): number {
  return Math.max(FIT_MIN_W, Math.ceil(measure(text)) + FIT_PAD_X);
}

interface FitAnnotation {
  text: string;
  style: { bold: boolean; fontSize: number; border?: string };
}

/**
 * Width and height for an annotation box on `pageEl`. The height is read from a hidden copy
 * of the box at that width, so it matches what the browser really wraps.
 */
export function fitAnnotationBox(
  pageEl: HTMLElement,
  ann: FitAnnotation
): { w: number; h: number } {
  const layer = pageEl.querySelector<HTMLElement>(".ann-layer") ?? pageEl;
  const probe = document.createElement("div");
  probe.className = "ann";
  Object.assign(probe.style, {
    visibility: "hidden",
    pointerEvents: "none",
    height: "auto",
    fontWeight: ann.style.bold ? "700" : "400",
    fontSize: `${ann.style.fontSize}px`,
  });
  const body = document.createElement("div");
  body.className = "ann__text";
  body.textContent = ann.text;
  probe.append(body);
  layer.append(probe);
  try {
    const ctx = document.createElement("canvas").getContext("2d");
    const font = getComputedStyle(probe);
    if (ctx) ctx.font = `${font.fontWeight} ${font.fontSize} ${font.fontFamily}`;
    const w = annotationFitWidth(ann.text, (s) => (ctx ? ctx.measureText(s).width : s.length * 7));
    probe.style.width = `${w}px`;
    return { w, h: Math.max(FIT_MIN_H, Math.ceil(probe.offsetHeight)) };
  } finally {
    probe.remove();
  }
}
