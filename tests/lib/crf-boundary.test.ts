import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Source-scan proof that the answer key and the vendor grader never become
 * client-reachable (CONTEXT.md's security-critical invariant; T-06.1-02).
 * This is the standing guard for the whole phase -- 06.1-04 and 06.1-06
 * re-run it after adding their own files. The allowlist below grows only
 * by an explicit edit to this file, never silently.
 *
 * An "import" here means an import specifier in a static `import ... from`,
 * `export ... from`, or dynamic `import()` -- comments and JSDoc never
 * count (stripComments() below removes both before scanning).
 */

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCAN_DIRS = ["app", "lib", "components"];
const SCANNABLE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".mjs"]);
const SKIP_DIR_SEGMENTS = ["lib/generated"];

/** Files outside lib/crf-grading allowed to import from it (both server-only).
 *  Grows only by explicit edit here. */
const ALLOWED_EXTERNAL_IMPORTERS = new Set([
  "lib/crf-lab/grade-submission.ts",
  "app/lab/page.tsx",
  "app/lab/[formId]/guided/page.tsx",
  "app/demo/free/page.tsx",
  "app/demo/guided/page.tsx",
]);

function relPath(absPath: string): string {
  return path.relative(REPO_ROOT, absPath).split(path.sep).join("/");
}

function listFilesRecursive(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const rel = relPath(full);
    if (SKIP_DIR_SEGMENTS.some((seg) => rel === seg || rel.startsWith(`${seg}/`))) {
      continue;
    }
    if (entry.isDirectory()) {
      files.push(...listFilesRecursive(full));
    } else if (SCANNABLE_EXTENSIONS.has(path.extname(entry.name))) {
      files.push(full);
    }
  }
  return files;
}

function allScannedFiles(): string[] {
  return SCAN_DIRS.flatMap((dir) => listFilesRecursive(path.join(REPO_ROOT, dir)));
}

/** Strips block and line comments so a specifier mentioned only in prose
 *  (a comment or JSDoc) is never mistaken for a real import. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
}

/** Every static import/export-from specifier and dynamic import()
 *  specifier in `source` (comments must already be stripped by the caller). */
function importSpecifiers(source: string): string[] {
  const specifiers: string[] = [];
  const re = /\b(?:import|export)\s+(?:[^'";]*?\sfrom\s+)?["']([^"']+)["']|\bimport\s*\(\s*["']([^"']+)["']\s*\)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(source)) !== null) {
    const specifier = match[1] ?? match[2];
    if (specifier) specifiers.push(specifier);
  }
  return specifiers;
}

function importsFromFile(absPath: string): string[] {
  return importSpecifiers(stripComments(readFileSync(absPath, "utf8")));
}

describe("the answer key is imported by exactly one file in client-reachable directories", () => {
  it("only lib/crf-grading/grade.ts imports answer-key.json", () => {
    const importers = allScannedFiles()
      .filter((file) => importsFromFile(file).some((spec) => spec.includes("answer-key.json")))
      .map(relPath);
    expect(importers).toEqual(["lib/crf-grading/grade.ts"]);
  });
});

describe("every .ts module directly under lib/crf-grading/ starts with the server-only guard", () => {
  const dir = path.join(REPO_ROOT, "lib", "crf-grading");
  const files = readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith(".ts"))
    .map((e) => path.join(dir, e.name));

  it("found at least one .ts file directly in lib/crf-grading/ to check", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  for (const file of files) {
    it(`${relPath(file)} begins with import "server-only";`, () => {
      const firstStatement = readFileSync(file, "utf8").trim().split("\n")[0].trim();
      expect(firstStatement).toBe('import "server-only";');
    });
  }
});

describe("the vendor grader and answer key never become client-reachable", () => {
  it('no file carrying the "use client" directive imports anything from crf-grading', () => {
    const offenders = allScannedFiles()
      .filter((file) => {
        const source = stripComments(readFileSync(file, "utf8"));
        return /^["']use client["'];?/m.test(source);
      })
      .filter((file) => importsFromFile(file).some((spec) => spec.includes("crf-grading")))
      .map(relPath);
    expect(offenders).toEqual([]);
  });

  it("no file under lib/crf-trainer/ imports anything from crf-grading", () => {
    const offenders = listFilesRecursive(path.join(REPO_ROOT, "lib", "crf-trainer"))
      .filter((file) => importsFromFile(file).some((spec) => spec.includes("crf-grading")))
      .map(relPath);
    expect(offenders).toEqual([]);
  });

  it("every importer of crf-grading outside lib/crf-grading itself is on the allowlist", () => {
    const offenders = allScannedFiles()
      .filter((file) => !relPath(file).startsWith("lib/crf-grading/"))
      .filter((file) => importsFromFile(file).some((spec) => spec.includes("crf-grading")))
      .map(relPath)
      .filter((rel) => !ALLOWED_EXTERNAL_IMPORTERS.has(rel));
    expect(offenders).toEqual([]);
  });
});
