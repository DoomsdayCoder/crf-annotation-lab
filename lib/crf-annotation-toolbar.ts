/**
 * Typed port of the retired vendor toolbar.js's state model
 * (06.1.1 D-03/D-04). toolbar.js built its own DOM and held `armed`/`style`
 * as closure state; this module keeps the same constants, converters, and
 * four-method facade contract so lib/crf-trainer/annotate/layer.js (which
 * stays byte-identical) keeps working once the toolbar itself becomes a
 * React component (crf-toolbar.tsx) with state owned by CrfAnnotationPanel.
 *
 * Pure and client-safe: no "use client", no server-only import, and no
 * import from lib/crf-grading (tests/lib/crf-boundary.test.ts).
 */
import type { CrfAnnotationKind, CrfAnnotationStyle } from "@/lib/types/crf-annotation";

/** MSG recommended colour-blind-safe sequence, as "r,g,b" strings (the
 *  format stored in annotations) -- identical to toolbar.js's PALETTE and
 *  msg-rules.json's `palette`. */
export const CRF_PALETTE: readonly string[] = [
  "191,255,255",
  "255,255,150",
  "150,255,150",
  "255,190,155",
];

export const DEFAULT_CRF_STYLE: CrfAnnotationStyle = {
  fill: CRF_PALETTE[0],
  bold: false,
  border: "solid",
  fontSize: 12,
  textColor: "0,0,0",
};

export type CrfToolbarKind = "" | CrfAnnotationKind;

/** Two tools: Select, and Annotate, which replaces the old Domain /
 *  Variable / Note buttons. Annotate arms "variable" (any kind would do:
 *  layer.js only needs a non-empty kind to start a box); the real kind is
 *  set from the typed text by `crfKindFromText` when the box is saved. */
export const CRF_ANNOTATION_KINDS: readonly { kind: CrfToolbarKind; label: string }[] = [
  { kind: "", label: "Select" },
  { kind: "variable", label: "Annotate" },
];

/**
 * The kind an annotation's text implies, using the same text shapes the
 * grader's parser (lib/crf-grading/grader/parser.js) recognises -- that
 * file is server-only, so the few patterns needed are repeated here:
 *  - "CODE (Label)" with no "=" or "when"  -> domain, e.g. "DM (Demographics)"
 *  - prose the parser would call free text  -> note
 *  - anything else (variables, VAR = VALUE, "... in SUPPxx", RELREC,
 *    [NOT SUBMITTED], or a malformed attempt) -> variable
 */
export function crfKindFromText(text: string): CrfAnnotationKind {
  const norm = text.trim().replace(/\s+/g, " ");
  if (/^([^\s(]+)\s*\(([^()]+)\)$/.test(norm) && !/\s=\s/.test(norm) && !/\bwhen\b/i.test(norm)) {
    return "domain";
  }
  if (/^\[\s*not\s+submitted\s*\]$/i.test(norm)) return "variable";
  if (/^RELREC\b/i.test(norm)) return "variable";
  if (/^[A-Z0-9]+\.[A-Z0-9]+$/i.test(norm)) return "variable";
  if (/^\S+\s+in\s+\S+$/i.test(norm)) return "variable";
  if (/\s+when\s+/i.test(norm) || norm.includes("=")) return "variable";
  const tokens = norm
    .split(/\s*\/\s*|\s*,\s*|\s*;\s*|\s*&\s*|\s+and\s+/i)
    .map((t) => t.trim())
    .filter(Boolean);
  if (tokens.length > 1 || /^[A-Za-z][A-Za-z0-9]{0,10}$/.test(tokens[0] ?? "")) return "variable";
  return "note";
}

/**
 * The fields to change so an annotation's kind matches its text
 * (`crfKindFromText`), or null when it already does. A domain label anchors
 * to the page (`<formId>_PAGE`), as layer.js does for a Domain box; a box
 * that stops being a domain loses that page anchor so layer.js re-infers it.
 */
export function crfKindPatch(a: {
  formId: string;
  kind: CrfAnnotationKind;
  text: string;
}): { kind: CrfAnnotationKind; anchorId?: string | null; anchorMethod?: "page" | null } | null {
  const kind = crfKindFromText(a.text);
  if (kind === a.kind) return null;
  if (kind === "domain") return { kind, anchorId: `${a.formId}_PAGE`, anchorMethod: "page" };
  if (a.kind === "domain") return { kind, anchorId: null, anchorMethod: null };
  return { kind };
}

/** toolbar.js's rgbToHex (line 17), ported verbatim. */
export function rgbToHex(rgb: string): string {
  return (
    "#" +
    rgb
      .split(",")
      .map((n) => Number(n).toString(16).padStart(2, "0"))
      .join("")
  );
}

/** toolbar.js's hexToRgb (line 18), ported verbatim. */
export function hexToRgb(hex: string): string {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",");
}

/** toolbar.js's font-size clamp (lines 89-92): round, then accept only
 *  6-36 inclusive. `Number("")` is 0 and `Number("abc")` is NaN -- both
 *  fail the bounds check the same way the vendor's `n >= 6 && n <= 36`
 *  guard already did. */
export function parseCrfFontSize(raw: string): number | null {
  const n = Math.round(Number(raw));
  return n >= 6 && n <= 36 ? n : null;
}

/** The font sizes the toolbar's size Select offers (user's choice, 2026-12-07). */
export const CRF_FONT_SIZES: readonly number[] = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36];

export const CRF_FLASH_MS = 4000;

export interface CrfToolbarLive {
  armed: CrfToolbarKind;
  style: CrfAnnotationStyle;
}

/**
 * The exact four methods lib/crf-trainer/annotate/layer.js calls on its
 * `toolbar` option (verified by a full read of layer.js, 06.1.1-03-PLAN.md
 * context):
 *  - toolbar.style() -- line 181 (startDraft; read once at draft creation)
 *  - toolbar.armed() -- lines 378, 390 (blank-page pointerdown, Escape)
 *  - toolbar.setArmed('', true) -- lines 217, 390 (post-commit, Escape)
 *  - toolbar.flash(msg) -- lines 363, 365 (invalid leader-line drops)
 */
export interface CrfToolbarFacade {
  armed(): CrfToolbarKind;
  style(): CrfAnnotationStyle;
  setArmed(kind: CrfToolbarKind, notify?: boolean): void;
  flash(message: string): void;
}

/**
 * Builds the stable facade layer.js's `toolbar` option expects, backed by
 * a live ref CrfAnnotationPanel keeps current.
 *
 * `setArmed` writes `live.current` synchronously BEFORE calling
 * `hooks.syncLayers()` -- NOT after, via a `useEffect` mirror (RESEARCH.md
 * Pattern 2's defect note). layer.js's commit path calls
 * `toolbar.setArmed('', true)`, and the notify path immediately calls each
 * layer's `syncArmed()`, which re-reads `toolbar.armed()` synchronously, in
 * the same tick. An effect-synced mirror would still hold the previous
 * kind at that moment, leaving `.page.is-armed` (the crosshair cursor) on
 * after every commit. Writing the ref first is what keeps that read in
 * sync with the write that triggered it.
 */
export function createCrfToolbarFacade(
  live: { current: CrfToolbarLive },
  hooks: {
    onArmedChange(kind: CrfToolbarKind): void;
    syncLayers(): void;
    onFlash(message: string): void;
  }
): CrfToolbarFacade {
  return {
    armed() {
      return live.current.armed;
    },
    style() {
      return { ...live.current.style };
    },
    setArmed(kind, notify = false) {
      live.current = { ...live.current, armed: kind };
      hooks.onArmedChange(kind);
      if (notify) hooks.syncLayers();
    },
    flash(message) {
      hooks.onFlash(message);
    },
  };
}

/**
 * Port of toolbar.js's `setStyle()`: reflect a selected annotation's style
 * into the live ref without re-applying it, so the next NEW annotation
 * inherits that style. Takes no layers argument, so it can't call
 * `applyStyle` by construction (D-04). Plan 04 uses the return value to
 * drive the style controls.
 *
 * Deselecting (`annotation === null`) returns null and leaves `live`
 * untouched -- that matches vendor behavior: deselecting keeps the current
 * style.
 */
export function reflectCrfSelectionStyle(
  live: { current: CrfToolbarLive },
  annotation: { style?: Partial<CrfAnnotationStyle> } | null
): CrfAnnotationStyle | null {
  if (!annotation) return null;
  const reflected: CrfAnnotationStyle = { ...DEFAULT_CRF_STYLE, ...annotation.style };
  live.current = { ...live.current, style: reflected };
  return reflected;
}

/**
 * Port of toolbar.js's `set(patch)` (D-04). Merges `patch` into the live
 * style ref -- that merged style is what `facade.style()` hands to the NEXT
 * new annotation at draft creation (layer.js:181) -- then forwards each
 * layer's `applyStyle(patch)` the bare PATCH, never the merged style, so the
 * selected annotation (if any) is restyled with only the changed field. `applyStyle` is a no-op on a layer with nothing selected
 * (layer.js:433-435).
 */
export function applyCrfStylePatch(
  live: { current: CrfToolbarLive },
  patch: Partial<CrfAnnotationStyle>,
  layers: readonly { applyStyle(patch: Partial<CrfAnnotationStyle>): void }[]
): CrfAnnotationStyle {
  const next: CrfAnnotationStyle = { ...live.current.style, ...patch };
  live.current = { ...live.current, style: next };
  layers.forEach((l) => l.applyStyle(patch));
  return next;
}

/**
 * The exact nine `key` values lib/crf-trainer/annotate/layer.js's `onKey`
 * (layer.js:386-413) acts on, registered on `document` at the bubble phase
 * with no capture option (layer.js:414:
 * `document.addEventListener('keydown', onKey)`). Each maps to one of
 * onKey's branches:
 *  - "Escape" -- lines 387-392: closes the chooser, cancels a draft,
 *    disarms the toolbar, or deselects. Runs BEFORE onKey's
 *    input/textarea/select/contenteditable target guard (line 394), so it
 *    fires even with focus on a form control.
 *  - "Delete", "Backspace" -- lines 397-399: deletes the selected
 *    annotation.
 *  - "Enter", "F2" -- lines 400-402: opens the selected annotation's text
 *    editor.
 *  - "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight" -- lines 403-412:
 *    nudges the selected annotation. These four are the only key values
 *    `e.key.startsWith('Arrow')` can match in a standard KeyboardEvent, and
 *    are exactly the four keys of onKey's nudge step map.
 *
 * In the Next.js App Router the React root container is `document`
 * (node_modules/next/dist/client/app-index.js:33), and React's delegated
 * bubble keydown listener is registered there first, at hydration -- before
 * layer.js's and the panel's own `document` keydown listeners. So a React
 * `onKeyDown` handler that calls `event.nativeEvent.stopImmediatePropagation()`
 * stops EVERY later `document` keydown listener, layer.js's `onKey` and the
 * panel's own listener alike (see `isolateFromLayerShortcuts` below).
 */
export const CRF_LAYER_SHORTCUT_KEYS: ReadonlySet<string> = new Set([
  "Escape",
  "Enter",
  "F2",
  "Delete",
  "Backspace",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
]);

/**
 * Keyboard isolation for the Border style Select and the colour pickers (D-03/D-04). Base UI's
 * Select trigger and popup aren't native form controls, so layer.js's
 * document-level `onKey` (see `CRF_LAYER_SHORTCUT_KEYS` above) would
 * otherwise nudge, edit, delete or deselect the selected annotation while
 * the learner operates the Select.
 *
 * This handler is deliberately KEY-SCOPED, not a blanket stop. Calling
 * `stopImmediatePropagation()` unconditionally would also block the panel's
 * own `document` keydown listener (components/crf/crf-annotation-panel.tsx's
 * mount effect), which closes the report on Escape -- because that listener
 * sits on the same `document` node, registered AFTER layer.js's.
 *
 * There is deliberately NO `ctrlKey`/`metaKey` bypass (e.g. skipping every
 * event with a modifier held). layer.js's `onKey` never reads `ctrlKey`,
 * `metaKey` or `altKey` (only `shiftKey`, to change the nudge step), so a
 * modifier bypass would let Ctrl+ArrowDown nudge, and Ctrl/Cmd+Backspace or
 * Delete delete, the selected annotation while focus is on the Select.
 *
 * Base UI's own Escape dismissal still runs when a layer key is stopped,
 * because `useDismiss`'s `closeOnEscapeKeyDown` is ALSO merged as a React
 * prop `onKeyDown` on the same trigger and popup elements
 * (node_modules/@base-ui/react/select/root/SelectRoot.js:323-324), and Base
 * UI's `mergeProps` runs the user-supplied handler first, then its own
 * internal handlers (node_modules/@base-ui/react/merge-props/mergeProps.js:18).
 *
 * This handler must NEVER call `stopPropagation()`, `preventDefault()` or
 * `preventBaseUIHandler()`. `stopPropagation()` would stop React's
 * synthetic event from bubbling to ancestor handlers (unrelated to this
 * isolation goal); `preventDefault()` could suppress Base UI's own key
 * handling and would trip the panel's `defaultPrevented` guard for keys
 * that should keep working; and `preventBaseUIHandler()` would skip Base
 * UI's internal handlers (list navigation, typeahead, Escape dismissal)
 * outright.
 */
export function isolateFromLayerShortcuts(event: {
  key: string;
  nativeEvent: { stopImmediatePropagation(): void };
}): void {
  if (!CRF_LAYER_SHORTCUT_KEYS.has(event.key)) return;
  event.nativeEvent.stopImmediatePropagation();
}
