"use client";

import { Button } from "@/components/ui/button";
import ColorPicker01 from "@/components/shadcn-studio/color-picker/color-picker-01";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CRF_ANNOTATION_KINDS,
  CRF_FONT_SIZES,
  CRF_PALETTE,
  hexToRgb,
  isolateFromLayerShortcuts,
  parseCrfFontSize,
  rgbToHex,
  type CrfToolbarKind,
} from "@/lib/crf-annotation-toolbar";
import type { CrfAnnotationStyle } from "@/lib/types/crf-annotation";

/** The Border style control's two options (D-03/D-04), vendor order
 *  (Solid before Dashed, matching the retired toolbar.js native select). */
const CRF_BORDER_ITEMS = [
  { label: "Solid", value: "solid" },
  { label: "Dashed", value: "dashed" },
] as const;

/**
 * Replaces the vendor `createToolbar()` DOM (D-03): a controlled,
 * presentational component whose state lives in `CrfAnnotationPanel`
 * (D-04). CrfToolbar itself calls no hooks -- tests/lib/crf-toolbar.test.ts
 * calls it as a plain function to get its element tree, which only works
 * while it stays hook-free. Child components (the font-size Select, the
 * colour pickers) are referenced here only as JSX element descriptors,
 * never invoked directly.
 */
export interface CrfToolbarProps {
  armedKind: CrfToolbarKind;
  hasSelection: boolean;
  flashMessage: string;
  style: CrfAnnotationStyle;
  onArm(kind: CrfToolbarKind): void;
  onDelete(): void;
  onStylePatch(patch: Partial<CrfAnnotationStyle>): void;
}

/**
 * Font-size control: a Select of common sizes (CRF_FONT_SIZES). A selected
 * annotation whose size isn't in the list (e.g. from an older draft) still
 * shows its size, added to the list. Keyboard isolation as for the Border
 * style Select.
 */
function CrfFontSizeSelect({
  value,
  onCommit,
}: {
  value: number;
  onCommit(fontSize: number): void;
}) {
  const sizes = CRF_FONT_SIZES.includes(value)
    ? CRF_FONT_SIZES
    : [...CRF_FONT_SIZES, value].sort((x, y) => x - y);
  const items = sizes.map((n) => ({ label: String(n), value: String(n) }));

  return (
    <Select
      items={items}
      value={String(value)}
      onValueChange={(next) => {
        const n = parseCrfFontSize(String(next ?? ""));
        if (n !== null) onCommit(n);
      }}
    >
      <SelectTrigger
        size="sm"
        aria-label="Font size"
        title="Font size (pt)"
        className="h-7 text-xs"
        onKeyDown={isolateFromLayerShortcuts}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent onKeyDown={isolateFromLayerShortcuts}>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value} className="text-xs">
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function CrfToolbar({
  armedKind,
  hasSelection,
  flashMessage,
  style,
  onArm,
  onDelete,
  onStylePatch,
}: CrfToolbarProps) {
  return (
    <div
      data-slot="crf-toolbar"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2"
    >
      <div
        role="group"
        aria-label="Annotation type"
        className="flex items-center gap-1 border-r border-border pr-4 last-of-type:border-r-0 last-of-type:pr-0"
      >
        {CRF_ANNOTATION_KINDS.map(({ kind, label }) => (
          <Button
            key={label}
            type="button"
            size="sm"
            className="h-7 font-normal"
            variant={armedKind === kind ? "default" : "outline"}
            aria-pressed={armedKind === kind}
            title={kind ? "Annotate (A)" : "Select (V)"}
            onClick={() => onArm(kind)}
          >
            {label}
          </Button>
        ))}
      </div>

      <div
        role="group"
        aria-label="Fill colour"
        className="flex items-center gap-1 border-r border-border pr-4 last-of-type:border-r-0 last-of-type:pr-0"
      >
        <ColorPicker01
          label="Fill colour"
          text="Fill"
          value={rgbToHex(style.fill)}
          onValueChange={(hex) => onStylePatch({ fill: hexToRgb(hex) })}
          initialSaved={CRF_PALETTE.map(rgbToHex)}
          onKeyDown={isolateFromLayerShortcuts}
        />
      </div>

      <div
        role="group"
        aria-label="Text"
        className="flex items-center gap-1 border-r border-border pr-4 last-of-type:border-r-0 last-of-type:pr-0"
      >
        <ColorPicker01
          label="Text colour"
          text="Font"
          value={rgbToHex(style.textColor)}
          onValueChange={(hex) => onStylePatch({ textColor: hexToRgb(hex) })}
          onKeyDown={isolateFromLayerShortcuts}
        />
        <Button
          type="button"
          size="sm"
          className="h-7 w-7 p-0"
          variant={style.bold ? "default" : "outline"}
          aria-pressed={style.bold}
          aria-label="Bold"
          title="Bold"
          onClick={() => onStylePatch({ bold: !style.bold })}
        >
          <span className="font-semibold">B</span>
        </Button>
        {/* Border style (D-03/D-04): a shadcn Select, not a native <select>.
            Base UI's trigger/popup aren't native form controls, so
            layer.js's document-level keyboard shortcuts would otherwise act
            on the selected annotation while this Select has focus.
            `isolateFromLayerShortcuts`, shared by identity across both the
            trigger and the popup, stops exactly the keys layer.js's old
            native select used to swallow for free -- and nothing else. */}
        <Select
          items={CRF_BORDER_ITEMS}
          value={style.border}
          onValueChange={(value) => {
            if (value === "solid" || value === "dashed") onStylePatch({ border: value });
          }}
        >
          <SelectTrigger
            size="sm"
            aria-label="Border style"
            className="h-7 text-xs"
            onKeyDown={isolateFromLayerShortcuts}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent onKeyDown={isolateFromLayerShortcuts}>
            {CRF_BORDER_ITEMS.map((item) => (
              <SelectItem key={item.value} value={item.value} className="text-xs">
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <CrfFontSizeSelect
          value={style.fontSize}
          onCommit={(fontSize) => onStylePatch({ fontSize })}
        />
      </div>

      <div
        role="group"
        aria-label="Edit"
        className="flex items-center gap-1 border-r border-border pr-4 last-of-type:border-r-0 last-of-type:pr-0"
      >
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 font-normal"
          title="Delete selected (Del)"
          disabled={!hasSelection}
          onClick={onDelete}
        >
          Delete
        </Button>
      </div>

      <span role="status" aria-live="polite" className="text-xs text-warning">
        {flashMessage}
      </span>
    </div>
  );
}
