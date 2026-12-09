/**
 * Free-mode keyboard shortcuts and copy-paste of annotation boxes. Pure helpers so they can be
 * unit-tested in Node; CrfAnnotationPanel wires them to the document and the store.
 *
 *  - A  switch on Annotate (click the page, type, Enter)
 *  - V  switch back to Select
 *  - Ctrl/Cmd+C  copy the selected box
 *  - Ctrl/Cmd+V  paste it where the mouse is (or on the page in view)
 */
import type { CrfRect } from "@/lib/types/crf-annotation";

export type CrfShortcut = "annotate" | "select" | "copy" | "paste";

/** Anything the learner types or picks in: a shortcut must never fire from here. */
const TYPING_SELECTOR =
  'input, textarea, select, [contenteditable], [role="combobox"], [role="listbox"], [role="option"], [role="menu"], [role="dialog"], [data-slot="popover-content"], [data-slot="select-content"]';

export interface CrfKeyEventLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  target: unknown;
}

/** The shortcut a keydown stands for, or null when it is not one or the learner is typing. */
export function crfShortcutFor(e: CrfKeyEventLike): CrfShortcut | null {
  if (e.altKey || e.shiftKey) return null;
  const target = e.target as { closest?(selector: string): unknown } | null;
  if (target?.closest?.(TYPING_SELECTOR)) return null;
  const key = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (key === "c") return "copy";
    if (key === "v") return "paste";
    return null;
  }
  if (key === "a") return "annotate";
  if (key === "v") return "select";
  return null;
}

/**
 * Where a pasted box goes on a page of `page` size: left edge at the mouse, centred on it
 * vertically (the same as a new box), kept on the page. Size is unchanged.
 */
export function crfPasteRect(
  rect: Pick<CrfRect, "w" | "h">,
  at: { x: number; y: number },
  page: { w: number; h: number }
): CrfRect {
  const { w, h } = rect;
  return {
    x: Math.min(Math.max(at.x, 0), Math.max(page.w - w, 0)),
    y: Math.min(Math.max(at.y - h / 2, 0), Math.max(page.h - h, 0)),
    w,
    h,
  };
}

/** How many px of a page (top/bottom, viewport coordinates) lie inside the visible area. */
export function crfVisibleHeight(
  page: { top: number; bottom: number },
  view: { top: number; bottom: number }
): number {
  return Math.max(0, Math.min(page.bottom, view.bottom) - Math.max(page.top, view.top));
}
