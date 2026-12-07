import { isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "@/components/ui/button";
import ColorPicker01 from "@/components/shadcn-studio/color-picker/color-picker-01";
import { Select, SelectContent, SelectTrigger } from "@/components/ui/select";
import { CrfToolbar, type CrfToolbarProps } from "@/components/crf/crf-toolbar";
import {
  CRF_ANNOTATION_KINDS,
  CRF_FONT_SIZES,
  DEFAULT_CRF_STYLE,
  isolateFromLayerShortcuts,
} from "@/lib/crf-annotation-toolbar";

/**
 * Node-only element-tree tests of CrfToolbar's control-to-callback wiring
 * (D-03/D-04). The file calls `CrfToolbar(props)` as a plain function to
 * get its element tree -- that works only while CrfToolbar itself calls no
 * hooks. Hook-bearing children, such as plan 04's font-size input
 * component, stay unrendered element descriptors; this file never calls
 * them, since collectElements() below only recurses into plain children,
 * never into a child component's own render output.
 */

/** Flattens arrays and, for each isValidElement(node), pushes it and
 *  recurses into node.props.children. Never invokes a child component. */
function collectElements(node: ReactNode): ReactElement[] {
  const out: ReactElement[] = [];
  const visit = (n: ReactNode): void => {
    if (Array.isArray(n)) {
      n.forEach(visit);
      return;
    }
    if (!isValidElement(n)) return;
    out.push(n);
    const children = (n.props as { children?: ReactNode }).children;
    if (children !== undefined) visit(children);
  };
  visit(node);
  return out;
}

/** Returns the single element whose type is Button (imported from
 *  @/components/ui/button) and whose props.children === label. */
function buttonLabelled(elements: ReactElement[], label: string): ReactElement {
  const matches = elements.filter(
    (el) => el.type === Button && (el.props as { children?: ReactNode }).children === label
  );
  if (matches.length !== 1) {
    throw new Error(
      `expected exactly one Button with children === ${JSON.stringify(label)}, found ${matches.length}`
    );
  }
  return matches[0];
}

function baseProps(): CrfToolbarProps {
  return {
    armedKind: "",
    hasSelection: false,
    flashMessage: "",
    style: DEFAULT_CRF_STYLE,
    onArm: vi.fn(),
    onDelete: vi.fn(),
    onStylePatch: vi.fn(),
  };
}

/** Returns the single Color Picker 1 element (never rendered here) whose
 *  label matches. */
function colorPickerLabelled(elements: ReactElement[], label: string): ReactElement {
  const matches = elements.filter(
    (el) => el.type === ColorPicker01 && (el.props as { label?: string }).label === label
  );
  if (matches.length !== 1) {
    throw new Error(
      `expected exactly one colour picker labelled ${JSON.stringify(label)}, found ${matches.length}`
    );
  }
  return matches[0];
}

/** Returns the single Button element whose aria-label matches (the Bold
 *  toggle has no string children, so buttonLabelled() can't find it). */
function buttonAriaLabelled(elements: ReactElement[], label: string): ReactElement {
  const matches = elements.filter(
    (el) => el.type === Button && (el.props as { "aria-label"?: string })["aria-label"] === label
  );
  if (matches.length !== 1) {
    throw new Error(
      `expected exactly one Button aria-labelled ${JSON.stringify(label)}, found ${matches.length}`
    );
  }
  return matches[0];
}

/** Returns the single element descriptor whose props carry both `onCommit`
 *  and a numeric `value` -- the internal font-size input component, never
 *  rendered/invoked here (see module doc comment). */
function fontSizeInputElement(elements: ReactElement[]): ReactElement {
  const matches = elements.filter((el) => {
    const props = el.props as Record<string, unknown>;
    return typeof props.onCommit === "function" && typeof props.value === "number";
  });
  if (matches.length !== 1) {
    throw new Error(`expected exactly one font-size input element, found ${matches.length}`);
  }
  return matches[0];
}

describe("CrfToolbar -- control-to-callback wiring (D-03/D-04)", () => {
  it("(a) each Annotation type button's onClick calls onArm exactly once with its own kind, and no other callback", () => {
    for (const { kind, label } of CRF_ANNOTATION_KINDS) {
      const props = baseProps();
      const elements = collectElements(CrfToolbar(props));
      const button = buttonLabelled(elements, label);

      (button.props as { onClick: () => void }).onClick();

      expect(props.onArm).toHaveBeenCalledTimes(1);
      expect(props.onArm).toHaveBeenCalledWith(kind);
      expect(props.onDelete).not.toHaveBeenCalled();
    }
  });

  it("(b) exactly the armed kind's button is aria-pressed/default, the other is unpressed/outline", () => {
    for (const { kind: armedKind } of CRF_ANNOTATION_KINDS) {
      const elements = collectElements(CrfToolbar({ ...baseProps(), armedKind }));
      for (const { kind, label } of CRF_ANNOTATION_KINDS) {
        const button = buttonLabelled(elements, label);
        const props = button.props as { "aria-pressed": boolean; variant: string };
        if (kind === armedKind) {
          expect(props["aria-pressed"]).toBe(true);
          expect(props.variant).toBe("default");
        } else {
          expect(props["aria-pressed"]).toBe(false);
          expect(props.variant).toBe("outline");
        }
      }
    }
  });

  it("(c) there are only two tools, Select and Annotate", () => {
    expect(CRF_ANNOTATION_KINDS.map((k) => k.label)).toEqual(["Select", "Annotate"]);
  });

  it("(d) Delete calls onDelete and is enabled only with a selection; there is no Undo or Redo", () => {
    const props = baseProps();
    const elements = collectElements(CrfToolbar(props));
    expect((buttonLabelled(elements, "Delete").props as { disabled: boolean }).disabled).toBe(true);
    (buttonLabelled(elements, "Delete").props as { onClick: () => void }).onClick();
    expect(props.onDelete).toHaveBeenCalledTimes(1);

    const withSelection = collectElements(CrfToolbar({ ...baseProps(), hasSelection: true }));
    expect(
      (buttonLabelled(withSelection, "Delete").props as { disabled: boolean }).disabled
    ).toBe(false);

    const labels = elements
      .map((el) => (el.props as { children?: ReactNode }).children)
      .filter((c): c is string => typeof c === "string");
    expect(labels).not.toContain("Undo");
    expect(labels).not.toContain("Redo");
  });

  it("(e) the status element's children equal the flash message", () => {
    const message = "Drop the handle on a CRF field, option or column heading.";
    const elements = collectElements(CrfToolbar({ ...baseProps(), flashMessage: message }));
    const status = elements.find((el) => (el.props as { role?: string }).role === "status");
    if (!status) throw new Error("no element with role=status found");
    expect((status.props as { children: string }).children).toBe(message);
  });

  it("(f) renders no Export/Import affordance and no file input", () => {
    const elements = collectElements(CrfToolbar(baseProps()));
    const stringChildren = elements
      .map((el) => (el.props as { children?: ReactNode }).children)
      .filter((c): c is string => typeof c === "string");

    expect(stringChildren).not.toContain("Export");
    expect(stringChildren).not.toContain("Import");
    expect(elements.some((el) => (el.props as { type?: string }).type === "file")).toBe(false);
  });
});

/**
 * Closes the checker's Nyquist gap for the Fill colour and Text controls
 * (D-03/D-04). 06.1.1-06 later adds a Border Select case to this describe.
 */
describe("CrfToolbar -- style controls wiring (D-03/D-04)", () => {
  it("(a) the Fill colour picker shows style.fill, starts with the MSG palette saved, and patches hexToRgb", () => {
    const props = baseProps();
    const elements = collectElements(CrfToolbar({ ...props, style: { ...DEFAULT_CRF_STYLE } }));
    const fill = colorPickerLabelled(elements, "Fill colour").props as {
      value: string;
      initialSaved: string[];
      onValueChange: (hex: string) => void;
      onKeyDown: unknown;
    };
    expect(fill.value).toBe("#bfffff");
    expect(fill.initialSaved).toEqual(["#bfffff", "#ffff96", "#96ff96", "#ffbe9b"]);
    expect(fill.onKeyDown).toBe(isolateFromLayerShortcuts);
    fill.onValueChange("#FF0000");
    expect(props.onStylePatch).toHaveBeenCalledWith({ fill: "255,0,0" });
  });

  it("(b) the Text colour picker shows style.textColor and patches hexToRgb", () => {
    const props = baseProps();
    const elements = collectElements(CrfToolbar({ ...props, style: { ...DEFAULT_CRF_STYLE } }));
    const text = colorPickerLabelled(elements, "Text colour").props as {
      value: string;
      onValueChange: (hex: string) => void;
      onKeyDown: unknown;
    };
    expect(text.value).toBe("#000000");
    expect(text.onKeyDown).toBe(isolateFromLayerShortcuts);
    text.onValueChange("#FF0000");
    expect(props.onStylePatch).toHaveBeenCalledWith({ textColor: "255,0,0" });
  });

  it("(b2) each colour picker's trigger card shows its text: Fill, Font", () => {
    const elements = collectElements(CrfToolbar(baseProps()));
    expect((colorPickerLabelled(elements, "Fill colour").props as { text: string }).text).toBe("Fill");
    expect((colorPickerLabelled(elements, "Text colour").props as { text: string }).text).toBe("Font");
  });

  it("(c) Bold reflects style.bold (variant/aria-pressed) and toggles it on click", () => {
    const offProps = baseProps();
    const off = collectElements(
      CrfToolbar({ ...offProps, style: { ...DEFAULT_CRF_STYLE, bold: false } })
    );
    const boldOff = buttonAriaLabelled(off, "Bold");
    expect((boldOff.props as { variant: string }).variant).toBe("outline");
    expect((boldOff.props as { "aria-pressed": boolean })["aria-pressed"]).toBe(false);
    (boldOff.props as { onClick: () => void }).onClick();
    expect(offProps.onStylePatch).toHaveBeenCalledWith({ bold: true });

    const onProps = baseProps();
    const on = collectElements(
      CrfToolbar({ ...onProps, style: { ...DEFAULT_CRF_STYLE, bold: true } })
    );
    const boldOn = buttonAriaLabelled(on, "Bold");
    expect((boldOn.props as { variant: string }).variant).toBe("default");
    expect((boldOn.props as { "aria-pressed": boolean })["aria-pressed"]).toBe(true);
    (boldOn.props as { onClick: () => void }).onClick();
    expect(onProps.onStylePatch).toHaveBeenCalledWith({ bold: false });
  });

  it("(d) the font-size input element receives style.fontSize, and onCommit patches { fontSize }", () => {
    const props = baseProps();
    const elements = collectElements(
      CrfToolbar({ ...props, style: { ...DEFAULT_CRF_STYLE, fontSize: 12 } })
    );
    const fontSizeEl = fontSizeInputElement(elements);
    expect((fontSizeEl.props as { value: number }).value).toBe(12);
    (fontSizeEl.props as { onCommit: (n: number) => void }).onCommit(14);
    expect(props.onStylePatch).toHaveBeenCalledWith({ fontSize: 14 });
  });

  it("(e) the size list is 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36", () => {
    expect(CRF_FONT_SIZES).toEqual([8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36]);
  });
});

/** Returns the single element whose type === `type`, by referential
 *  identity (imported from @/components/ui/select). */
function elementOfType(elements: ReactElement[], type: unknown): ReactElement {
  const matches = elements.filter((el) => el.type === type);
  if (matches.length !== 1) {
    throw new Error(`expected exactly one element of the given type, found ${matches.length}`);
  }
  return matches[0];
}

/**
 * Locks the Border style Select's keyboard isolation and style binding
 * (06.1.1-06 D-03/D-04). CrfToolbar is still called as a plain hook-free
 * function, and collectElements() never invokes child components, so the
 * Select's parts (SelectTrigger, SelectContent) appear here as unrendered
 * element descriptors -- the same approach plan 03/04 established.
 */
describe("Border style Select wiring (D-03/D-04)", () => {
  it("(a) isolateFromLayerShortcuts is wired by identity onto both SelectTrigger and SelectContent", () => {
    const elements = collectElements(CrfToolbar(baseProps()));

    const trigger = elementOfType(elements, SelectTrigger);
    const content = elementOfType(elements, SelectContent);

    expect((trigger.props as { onKeyDown: unknown }).onKeyDown).toBe(isolateFromLayerShortcuts);
    expect((content.props as { onKeyDown: unknown }).onKeyDown).toBe(isolateFromLayerShortcuts);
  });

  it("(b) the Select binds to style.border and patches only 'solid' or 'dashed'", () => {
    const solidProps = baseProps();
    const solidElements = collectElements(
      CrfToolbar({ ...solidProps, style: { ...DEFAULT_CRF_STYLE, border: "solid" } })
    );
    const solidSelect = elementOfType(solidElements, Select);
    expect((solidSelect.props as { value: string }).value).toBe("solid");

    const dashedProps = baseProps();
    const dashedElements = collectElements(
      CrfToolbar({ ...dashedProps, style: { ...DEFAULT_CRF_STYLE, border: "dashed" } })
    );
    const dashedSelect = elementOfType(dashedElements, Select);
    expect((dashedSelect.props as { value: string }).value).toBe("dashed");

    const onValueChange = (dashedSelect.props as { onValueChange: (v: unknown) => void })
      .onValueChange;

    onValueChange("dashed");
    expect(dashedProps.onStylePatch).toHaveBeenCalledTimes(1);
    expect(dashedProps.onStylePatch).toHaveBeenCalledWith({ border: "dashed" });

    onValueChange("bogus");
    onValueChange(null);
    expect(dashedProps.onStylePatch).toHaveBeenCalledTimes(1);
  });

  it("(c) the Select sits after Bold and before the font-size input (vendor order)", () => {
    const elements = collectElements(CrfToolbar(baseProps()));
    const bold = buttonAriaLabelled(elements, "Bold");
    const select = elementOfType(elements, Select);
    const fontSizeEl = fontSizeInputElement(elements);

    const boldIdx = elements.indexOf(bold);
    const selectIdx = elements.indexOf(select);
    const fontSizeIdx = elements.indexOf(fontSizeEl);

    expect(selectIdx).toBeGreaterThan(boldIdx);
    expect(fontSizeIdx).toBeGreaterThan(selectIdx);
  });
});
