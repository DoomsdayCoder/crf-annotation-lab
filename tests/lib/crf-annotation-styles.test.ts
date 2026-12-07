import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Scoping guard for the four ported vendor stylesheets (app.css, crf.css,
 * annotation.css, report.css) and the rprecise token/override stylesheet
 * (crf-annotation-tokens.css), all in
 * components/crf/styles/ (06.1-03-PLAN.md Task 2).
 *
 * Why this exists: per the Next.js 16 CSS guide
 * (node_modules/next/dist/docs/01-app/01-getting-started/11-css.md, "Global
 * CSS"), a stylesheet imported anywhere inside the app directory stays loaded
 * across client-side route navigation -- it is never scoped to the component
 * or route that imported it. The vendor's generic class names (.page,
 * .toolbar, .nav, .main, .btn, .viewport, ...) would otherwise restyle
 * unrelated pages across the whole app the moment this lesson's workspace is
 * visited once. Every selector in all five files must therefore begin with
 * the `.crf-trainer` wrapper class.
 *
 * 06.1-06 (a later plan, not this one) must import crf-annotation-tokens.css
 * AFTER the four vendor stylesheets, so its equal-specificity `.crf-trainer`
 * overrides win by source order -- see that file's own header comment.
 *
 * This is a plain node:fs source scan, not a CSS parser: block comments are
 * stripped first, then every rule prelude (the text before a `{` that is not
 * an at-rule) is extracted and split on commas.
 */

const STYLES_DIR = path.resolve(__dirname, "../../components/crf/styles");
const CSS_FILES = ["app.css", "crf.css", "annotation.css", "report.css", "crf-annotation-tokens.css", "guided.css"];

function readStripped(file: string): string {
  const raw = fs.readFileSync(path.join(STYLES_DIR, file), "utf8");
  return raw.replace(/\/\*[\s\S]*?\*\//g, "");
}

/** Every comma-separated selector across every rule prelude (at-rules excluded) in a file. */
function selectorsOf(stripped: string): string[] {
  const selectors: string[] = [];
  // Match "<prelude>{" pairs, excluding at-rule blocks like "@media print {".
  const preludeRe = /([^{}]+)\{/g;
  let match: RegExpExecArray | null;
  while ((match = preludeRe.exec(stripped)) !== null) {
    const prelude = match[1].trim();
    if (prelude === "" || prelude.startsWith("@")) continue;
    for (const part of prelude.split(",")) {
      const sel = part.trim();
      if (sel) selectors.push(sel);
    }
  }
  return selectors;
}

describe("CRF annotation stylesheets stay scoped under .crf-trainer", () => {
  for (const file of CSS_FILES) {
    it(`${file}: every selector begins with .crf-trainer`, () => {
      const selectors = selectorsOf(readStripped(file));
      expect(selectors.length).toBeGreaterThan(0);
      for (const sel of selectors) {
        expect(sel.startsWith(".crf-trainer")).toBe(true);
      }
    });

    it(`${file}: no selector targets html, body, :root or the vendor .app class`, () => {
      const selectors = selectorsOf(readStripped(file));
      for (const sel of selectors) {
        // Strip the leading ".crf-trainer" wrapper and inspect what follows it --
        // a bare html/body/:root/.app target would appear as the next token.
        const rest = sel.replace(/^\.crf-trainer\s*/, "");
        expect(/^(html|body)\b/.test(rest)).toBe(false);
        expect(rest.startsWith(":root")).toBe(false);
        expect(/^\.app\b/.test(rest)).toBe(false);
      }
    });
  }

  it("crf-annotation-tokens.css defines --primary-hover, --brand-glow, .btn, .btn-outline and .rpt__score-num under .crf-trainer", () => {
    const content = readStripped("crf-annotation-tokens.css");
    expect(content).toContain("--primary-hover: var(--sidebar-primary)");
    expect(content).toContain("--brand-glow: var(--primary)");
    expect(content).toMatch(/\.crf-trainer \.btn\s*\{[^}]*font-weight:\s*600/);
    expect(content).toMatch(/\.crf-trainer \.btn-outline\s*\{/);
    expect(content).toMatch(/\.crf-trainer \.rpt__score-num\s*\{[^}]*font-weight:\s*600/);
  });

  it("crf-annotation-tokens.css includes every spot-checked UI-SPEC override selector", () => {
    const selectors = new Set(selectorsOf(readStripped("crf-annotation-tokens.css")));
    for (const sel of [
      ".crf-trainer .gradebar",
      ".crf-trainer .rpt__row",
      ".crf-trainer .ann-chooser__title",
    ]) {
      expect(selectors.has(sel)).toBe(true);
    }
  });

  it("crf-annotation-tokens.css styles the D-07 rule disclosure", () => {
    const stripped = readStripped("crf-annotation-tokens.css");
    const selectors = new Set(selectorsOf(stripped));
    for (const sel of [".crf-trainer .rpt__why", ".crf-trainer .rpt__why summary", ".crf-trainer .rpt__why p"]) {
      expect(selectors.has(sel)).toBe(true);
    }
    expect(stripped).toMatch(/\.crf-trainer \.rpt__why\s*\{[^}]*grid-column:\s*1\s*\/\s*-1/);
  });

  it("no stylesheet still targets the retired vendor toolbar classes (06.1.1 D-03)", () => {
    const retiredToolbarSelector = /tb__|\.toolbar\b/;
    for (const file of CSS_FILES) {
      const selectors = selectorsOf(readStripped(file));
      for (const sel of selectors) {
        expect(sel).not.toMatch(retiredToolbarSelector);
      }
    }
  });

  it("print still hides the toolbar: annotation.css hides the React toolbar root by its data-slot (06.1 print parity)", () => {
    const stripped = readStripped("annotation.css");
    const printIndex = stripped.indexOf("@media print");
    expect(printIndex).not.toBe(-1);
    const printSlice = stripped.slice(printIndex);

    const hideRuleMatch = printSlice.match(/([^{}]+)\{\s*display:\s*none\s*!important;?\s*\}/);
    expect(hideRuleMatch).not.toBeNull();
    const parts = (hideRuleMatch as RegExpMatchArray)[1].split(",").map((p) => p.trim());
    expect(parts).toContain('.crf-trainer [data-slot="crf-toolbar"]');
    expect(parts).toContain(".crf-trainer .ann__leader");
    expect(parts).toContain(".crf-trainer .ann__resize");
    expect(parts).toContain(".crf-trainer .ann-chooser");

    // Cross-file pin so the selector can't go stale silently: the toolbar root must still
    // render the data-slot this print rule targets.
    const toolbarPath = path.resolve(__dirname, "../../components/crf/crf-toolbar.tsx");
    const toolbarSource = fs.readFileSync(toolbarPath, "utf8");
    expect(toolbarSource).toContain('data-slot="crf-toolbar"');
  });
});
