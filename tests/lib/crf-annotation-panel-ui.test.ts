import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CrfAnnotationPanel } from "@/components/crf/crf-annotation-panel";
import type { CrfFormData } from "@/lib/types/crf-annotation";

/**
 * Initial-render markup coverage for CrfAnnotationPanel (D-03, D-06, D-08,
 * D-09), per the same node-environment, no-jsdom constraint
 * tests/lib/slide-deck-viewer-ui.test.ts established -- effects never run
 * under renderToStaticMarkup, so this only proves the initial (pre-mount)
 * render for each fixture. The vendor mount lifecycle itself (toolbar,
 * layer, store) and the submit/report flow are the human end-of-phase
 * browser check (Task 3), since they need a real DOM.
 */

const LESSON_MARKDOWN = "Learn to annotate the DM demographics page.";

const F03_FORM: CrfFormData = {
  formId: "P03",
  number: 2,
  title: "Demographics",
  instructions: "Complete all fields.",
  header: ["SUBJECT_ID"],
  sections: [
    {
      type: "fieldTable",
      rows: [{ label: "Sex at birth", anchorId: "P03_SEX", input: { kind: "text" } }],
    },
  ],
};

function render(): string {
  return renderToStaticMarkup(
    createElement(CrfAnnotationPanel, {
      forms: [F03_FORM],
      ruleRefs: {},
      initialReports: [
        {
          formId: "P03",
          score: { overall: 0, l1: 0, l2Hard: 0, l2SoftAndL3: 0, l1Total: 1 },
          mapping: [{ anchorId: "P03_SEX", result: "missing", facts: [] }],
          parseErrors: [],
          conventions: [],
          layout: [],
        },
      ],
      fieldNames: { P03_SEX: "Sex at birth" },
      pageTitles: { P03: "Page 3: Demographics" },
    })
  );
}

/** Locates the opening tag of the <button> element whose inner markup
 *  contains `label` -- same helper as slide-deck-viewer-ui.test.ts. */
function buttonOpenTag(html: string, label: string): string {
  const labelIndex = html.indexOf(label);
  if (labelIndex === -1) throw new Error(`label not found in markup: ${label}`);
  const tagStart = html.lastIndexOf("<button", labelIndex);
  if (tagStart === -1) throw new Error(`no enclosing <button> found for label: ${label}`);
  // Quote-aware end of the opening tag: Tailwind class values such as
  // "[&>svg]:size-4" contain a literal ">" that a plain indexOf(">") would
  // mistake for the end of the tag, truncating attributes that follow it.
  let inQuotes = false;
  let tagEnd = -1;
  for (let i = tagStart; i < html.length; i++) {
    const ch = html[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === ">" && !inQuotes) {
      tagEnd = i;
      break;
    }
  }
  if (tagEnd === -1) throw new Error(`unterminated <button> opening tag for label: ${label}`);
  return html.slice(tagStart, tagEnd + 1);
}

/** True only when the tag carries the HTML `disabled` attribute itself. The
 *  Base UI/shadcn Button class string contains Tailwind disabled-variant
 *  tokens (disabled:pointer-events-none and similar), so a substring check
 *  for the word is meaningless here. Every double-quoted attribute value is
 *  blanked first so class tokens can never match, then a standalone
 *  `disabled` attribute name is looked for, anchored by leading whitespace
 *  so `data-disabled` and `aria-disabled` are excluded. React's
 *  renderToStaticMarkup emits a disabled button as `disabled=""`. */
function hasDisabledAttribute(tag: string): boolean {
  const withoutValues = tag.replace(/"[^"]*"/g, '""');
  return /\sdisabled(?=[\s=/>])/.test(withoutValues);
}

/** Locates the opening tag of the first element matching `tagName` whose
 *  attributes contain `marker`. */
function tagContaining(html: string, marker: string, tagName: string): string {
  const markerIndex = html.indexOf(marker);
  if (markerIndex === -1) throw new Error(`marker not found in markup: ${marker}`);
  const tagStart = html.lastIndexOf(`<${tagName}`, markerIndex);
  if (tagStart === -1) throw new Error(`no enclosing <${tagName}> for marker: ${marker}`);
  const tagEnd = html.indexOf(">", tagStart);
  return html.slice(tagStart, tagEnd + 1);
}

/** Collects every `<div ...>` opening tag whose `class` attribute contains
 *  `word` as a whole word -- used instead of a literal `'class="word'`
 *  substring match (RESEARCH Pitfall 1: ScrollArea's Root prepends its own
 *  "relative" class ahead of whatever className the caller passes). */
function divTagsWithClassWord(html: string, word: string): string[] {
  const re = new RegExp(`<div[^>]*\\bclass="[^"]*\\b${word}\\b[^"]*"[^>]*>`, "g");
  return [...html.matchAll(re)].map((m) => m[0]);
}

function countOccurrences(html: string, needle: string): number {
  return html.split(needle).length - 1;
}

function readRepoFile(relativePath: string): string {
  return readFileSync(resolve(process.cwd(), relativePath), "utf8");
}

/** Strips `/* ... *\/` block comments so index-based ordering checks below
 *  aren't thrown off by a comment that happens to contain a selector. */
function stripBlockComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

describe("CrfAnnotationPanel -- initial render", () => {
  const html = render();

  it("has the root crf-trainer class", () => {
    expect(html).toContain('class="crf-trainer');
  });

  it("left panel shows neither the instructions, a title, nor a What to annotate section", () => {
    expect(html).not.toContain(LESSON_MARKDOWN);
    expect(html).not.toContain("<h1");
    expect(html).not.toContain("What to annotate");
  });

  it("left panel shows the grade at 0% and one accordion item per CRF section before any submit", () => {
    expect(html).not.toContain("Submit your annotations to see");
    const report = html.slice(html.indexOf('aria-label="Grading report"'));
    expect(report).toContain('<span class="insp__pct">0%</span>');
    expect(report).toContain("0 / 1 mapped");
    expect(countOccurrences(report, 'data-slot="accordion-item"')).toBe(7);
    for (const title of [
      "Enrollment",
      "Demographics",
      "Vital Signs",
      "Medical History",
      "Adverse Events",
      "Con Meds",
      "End of Study",
    ]) {
      expect(report).toContain(`<span class="insp__group-title">${title}</span>`);
    }
    // Every item starts collapsed; no domain codes in the headings.
    expect(report).not.toContain('data-slot="accordion-content"');
  });

  it("left panel is static: no collapse toggle and no Instructions label", () => {
    expect(html).not.toContain("crf-annotation-left-content");
    expect(html).not.toContain("instructions panel");
    expect(html).not.toContain("Instructions</span>");
  });

  it("the report body sits in the left panel, always visible, before the Submit button", () => {
    const tag = tagContaining(html, 'aria-label="Grading report"', "div");
    expect(tag).not.toContain("hidden");
    expect(html.indexOf('aria-label="Grading report"')).toBeLessThan(
      html.indexOf("Submit annotations")
    );
  });

  it("has no slide-in report panel and no score next to Submit", () => {
    expect(html).not.toContain("report-panel");
    expect(html).not.toContain("<aside");
    expect(html).not.toContain("Close report");
    expect(html).not.toContain("gradebar__score");
  });

  it("renders a non-disabled 'Submit annotations' button", () => {
    const tag = buttonOpenTag(html, "Submit annotations");
    expect(hasDisabledAttribute(tag)).toBe(false);
  });

  it("renders exactly one viewport ScrollArea Root (D-02)", () => {
    const tags = divTagsWithClassWord(html, "viewport");
    expect(tags).toHaveLength(1);
    expect(tags[0]).toContain('data-slot="scroll-area"');
  });

  it("renders the empty pre-mount ref target for the viewport (D-02)", () => {
    expect(html).toContain('<div class="crf-stage"></div>');
  });

  it("renders none of the vendor multi-form / exercise-layout markup", () => {
    expect(html).not.toContain("Check this page");
    expect(html).not.toContain("Submit all");
    expect(html).not.toContain('aria-label="CRF pages"');
    expect(html).not.toContain('class="pager"');
    expect(html).not.toContain("Lesson complete");
    expect(html).not.toContain(">Run<");
  });

  it("renders neither the blank-warning nor the error copy initially", () => {
    expect(html).not.toContain("You haven't placed any annotations yet");
    expect(html).not.toContain("Couldn't grade your submission");
  });
});

describe("CrfAnnotationPanel -- toolbar (D-03/D-05/D-06)", () => {
  const html = render();

  it("renders the Annotation type and Edit control groups", () => {
    expect(tagContaining(html, 'aria-label="Annotation type"', "div")).toContain(
      'role="group"'
    );
    expect(tagContaining(html, 'aria-label="Edit"', "div")).toContain('role="group"');
  });

  it("arms Select by default; Annotate starts unpressed; no Domain/Variable/Note buttons", () => {
    expect(buttonOpenTag(html, ">Select<")).toContain('aria-pressed="true"');
    expect(buttonOpenTag(html, ">Annotate<")).toContain('aria-pressed="false"');
    for (const label of [">Domain<", ">Variable<", ">Note<"]) expect(html).not.toContain(label);
  });

  it("Delete starts disabled; there is no Undo or Redo", () => {
    expect(hasDisabledAttribute(buttonOpenTag(html, ">Delete<"))).toBe(true);
    expect(html).not.toContain(">Undo<");
    expect(html).not.toContain(">Redo<");
  });

  it("the toolbar container has no background utility and no bottom border (D-06)", () => {
    const tag = tagContaining(html, 'data-slot="crf-toolbar"', "div");
    expect(tag).not.toMatch(/\bbg-/);
    expect(tag).not.toContain("border-b");
  });

  it("renders no Export/Import control or file input (D-05)", () => {
    expect(html).not.toContain(">Export<");
    expect(html).not.toContain(">Import<");
    expect(html).not.toContain('type="file"');
  });

  it("has the toolbar's role=status aria-live=polite element", () => {
    expect(countOccurrences(html, 'role="status" aria-live="polite"')).toBe(1);
  });

  it("renders the Fill colour and Text control groups (D-03/D-04)", () => {
    expect(tagContaining(html, 'aria-label="Fill colour"', "div")).toContain('role="group"');
    expect(tagContaining(html, 'aria-label="Text"', "div")).toContain('role="group"');
  });

  it("orders the four toolbar groups: Annotation type, Fill colour, Text, Edit", () => {
    const order = [
      html.indexOf('aria-label="Annotation type"'),
      html.indexOf('aria-label="Fill colour"'),
      html.indexOf('aria-label="Text"'),
      html.indexOf('aria-label="Edit"'),
    ];
    for (const idx of order) expect(idx).toBeGreaterThan(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("renders the Fill colour and Text colour pickers showing the default colours", () => {
    const fill = tagContaining(html, 'title="Fill colour"', "button");
    expect(fill).toContain('aria-label="Fill colour"');
    expect(html).toContain('style="background-color:#bfffff"');
    expect(tagContaining(html, 'title="Text colour"', "button")).toContain(
      'aria-label="Text colour"'
    );
    expect(html).toContain('style="background-color:#000000"');
    expect(html).not.toContain('type="color"');
  });

  it("renders the Bold toggle unpressed by default", () => {
    expect(tagContaining(html, 'aria-label="Bold"', "button")).toContain('aria-pressed="false"');
  });

  it("renders the Font size as a Select showing the default size, not a number input", () => {
    const tag = tagContaining(html, 'aria-label="Font size"', "button");
    expect(tag).toContain('title="Font size (pt)"');
    expect(html).not.toContain('type="number"');
    const trigger = html.slice(html.indexOf('aria-label="Font size"'));
    expect(trigger.slice(0, trigger.indexOf("</button>"))).toContain(">12<");
  });

  it("renders the Border style Select between Bold and Font size (vendor order, D-03/D-04)", () => {
    expect(html).toContain('aria-label="Border style"');
    const boldIdx = html.indexOf('aria-label="Bold"');
    const borderIdx = html.indexOf('aria-label="Border style"');
    const fontSizeIdx = html.indexOf('aria-label="Font size"');
    expect(boldIdx).toBeGreaterThan(-1);
    expect(borderIdx).toBeGreaterThan(boldIdx);
    expect(fontSizeIdx).toBeGreaterThan(borderIdx);
    expect(html.indexOf("Solid", borderIdx)).toBeGreaterThan(borderIdx);
  });
});

/**
 * D-02 ScrollArea contracts the SSR markup can't show. None of these cases
 * exercise real measurement, scrolling or print rendering -- this harness
 * has no layout engine, no ResizeObserver, and no print preview. Each case
 * instead pins a library/CSS-ordering fact that D-02's reasoning (this
 * plan's context section, "Horizontal ScrollBar placement") depends on, so
 * a future Base UI upgrade or an accidental CSS reorder fails here first,
 * loudly, instead of silently regressing the Task 2 human-check.
 */
describe("D-02 ScrollArea contracts the SSR markup can't show", () => {
  it("(a) pins ScrollAreaContent's resize-observer measurement contract", () => {
    const src = readRepoFile(
      "node_modules/@base-ui/react/scroll-area/content/ScrollAreaContent.js"
    );
    // The visible result of this contract (both CRF regions showing their
    // scrollbars on first render, with no prior wheel-scroll) is the Task 2
    // human-check -- this only proves Base UI still observes content
    // injected after mount, which is why ScrollAreaContent exists at all.
    expect(src).toContain("resizeObserver.observe(contentWrapperRef.current)");
    expect(src).toContain("computeThumbPosition()");
    expect(src).toContain("minWidth: 'fit-content'");
  });

  it("(b) pins the Viewport's inline overflow: scroll (why the print override needs !important)", () => {
    const src = readRepoFile(
      "node_modules/@base-ui/react/scroll-area/viewport/ScrollAreaViewport.js"
    );
    expect(src).toMatch(/overflow:\s*'scroll'/);
  });

  it("(c) keeps the print override selectors inside @media print, after 06.1's existing lines", () => {
    const css = stripBlockComments(
      readRepoFile("components/crf/styles/app.css")
    );
    const printAt = css.indexOf("@media print");
    expect(printAt).toBeGreaterThan(-1);
    for (const selector of [
      '.crf-trainer .viewport [data-slot="scroll-area-viewport"]',
      '.crf-trainer .viewport [data-slot="scroll-area-scrollbar"]',
      '.crf-trainer .viewport [data-slot="scroll-area-content"] > div',
    ]) {
      // lastIndexOf, not indexOf: `scroll-area-scrollbar` also has a screen-mode
      // rule (z-index) earlier in the file -- only its print-block occurrence
      // needs to land after @media print.
      expect(css.lastIndexOf(selector)).toBeGreaterThan(printAt);
    }
    expect(css).toMatch(
      /\[data-slot="scroll-area-viewport"\]\s*\{\s*overflow:\s*visible\s*!important;?\s*\}/
    );
  });

  it("(d) pins the horizontal ScrollBar's containing-block chain (Scrollbar as a ScrollArea child)", () => {
    // If Base UI ever positions its Viewport, or someone adds a
    // containing-block utility to the wrapper's Viewport className, the
    // horizontal bar would start scrolling with the CRF page instead of
    // staying pinned to the Root's bottom edge -- this case fails first.
    const scrollbarSrc = readRepoFile(
      "node_modules/@base-ui/react/scroll-area/scrollbar/ScrollAreaScrollbar.js"
    );
    expect(scrollbarSrc).toMatch(/position:\s*'absolute'/);
    expect(scrollbarSrc).toMatch(/bottom:\s*0/);

    const viewportSrc = readRepoFile(
      "node_modules/@base-ui/react/scroll-area/viewport/ScrollAreaViewport.js"
    );
    expect(viewportSrc).not.toMatch(/position:\s*'/);

    const wrapperSrc = readRepoFile("components/ui/scroll-area.tsx");
    const wrapperLines = wrapperSrc.split("\n");
    const dataSlotLineIdx = wrapperLines.findIndex((line) =>
      line.includes('data-slot="scroll-area-viewport"')
    );
    expect(dataSlotLineIdx).toBeGreaterThan(-1);
    const viewportClassNameLine = wrapperLines[dataSlotLineIdx + 1];
    const containingBlockUtility =
      /(^|\s)(relative|absolute|fixed|sticky|transform|filter|(translate|scale|rotate|skew|contain|blur)-\S*)(\s|$)/;
    expect(viewportClassNameLine).not.toMatch(containingBlockUtility);

    const css = stripBlockComments(
      readRepoFile("components/crf/styles/app.css")
    );
    const beforePrint = css.slice(0, css.indexOf("@media print"));
    expect(beforePrint).toContain(
      '.crf-trainer .viewport [data-slot="scroll-area-scrollbar"] { z-index: 20; }'
    );
  });
});
