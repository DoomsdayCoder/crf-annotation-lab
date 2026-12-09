/**
 * The free-annotation page's left panel ("inspector"): the model behind a
 * sticky score bar with chips, tabs for Mapping / Conventions / Layout,
 * filter pills inside Mapping, and one compact row per field. Fields and
 * findings are grouped by CRF section (one accordion item per section, see
 * lib/crf-lab/free-crf.ts); each group carries its own score.
 *
 * Client-safe: works only on `CrfReportView` (no answer key here). This file
 * builds plain data; components/crf/crf-inspector.tsx renders it.
 */

import { acceptText, factText } from "@/lib/crf-trainer/ui/report.js";
import type { FreeCrfSection } from "@/lib/crf-lab/free-crf";
import type {
  CrfFindingView,
  CrfMappingRowView,
  CrfReportView,
  CrfRuleCatalog,
} from "@/lib/types/crf-annotation";

export type CrfInspectorTab = "mapping" | "conventions" | "layout";
export type CrfInspectorFilter = "all" | "missing" | "mapped";

export const RESULT_LABEL: Record<string, string> = {
  correct: "Correct",
  partial: "Partial",
  wrong: "Wrong",
  missing: "Missing",
  extra: "Extra",
  inconsistent: "Inconsistent",
};
const RESULT_RANK: Record<string, number> = {
  wrong: 0,
  missing: 1,
  inconsistent: 2,
  partial: 3,
  extra: 4,
  correct: 5,
};

export interface CrfInspectorRow {
  anchorId: string;
  name: string;
  status: "mapped" | "missing";
  /** CSS/label key: the grader's result, or "missing" for an unannotated field. */
  result: string;
  /** What the student wrote, e.g. "VSORRES when VSTESTCD = SYSBP". */
  got: string;
  goodJob: boolean;
  alternatives: string;
}

export interface CrfInspectorFinding {
  id: string;
  severity: "hard" | "soft";
  message: string;
  ref: string;
  why: string;
  /** What Locate scrolls to: an annotation or a field. */
  showAnn?: string;
  showAnchor?: string;
}

export interface CrfInspectorParseError {
  anchorId: string;
  name: string;
  text: string;
  error: string;
}

export interface CrfInspectorPage {
  formId: string;
  title: string;
  rows: CrfInspectorRow[];
  parseErrors: CrfInspectorParseError[];
  conventions: CrfInspectorFinding[];
  layout: CrfInspectorFinding[];
}

export interface CrfInspectorGroup {
  id: string;
  title: string;
  /** Mean of its pages' scores (0 before the first submit). */
  score: number;
  total: number;
  mapped: number;
  conventions: number;
  layout: number;
  pages: CrfInspectorPage[];
}

export interface CrfInspectorModel {
  overall: number;
  correct: number;
  total: number;
  mapped: number;
  conventions: number;
  layout: number;
  hardConventions: boolean;
  groups: CrfInspectorGroup[];
}

/** A field counts as mapped once the learner has annotated it (an optional
 *  field the grader passes without an annotation is not). */
function isMapped(r: CrfMappingRowView): boolean {
  return r.result !== "missing" && r.facts.length > 0;
}

function toRow(r: CrfMappingRowView, fieldNames: Readonly<Record<string, string>>): CrfInspectorRow {
  const status = isMapped(r) ? "mapped" : "missing";
  const got = status === "mapped" && r.facts.length ? r.facts.map(factText).join(" / ") : "";
  const alternatives =
    status === "mapped" && r.entry?.accept && r.entry.accept.length > 1
      ? r.entry.accept
          .map(acceptText)
          .filter((a: string) => a !== got)
          .join("; ")
      : "";
  return {
    anchorId: r.anchorId,
    name: fieldNames[r.anchorId] ?? r.anchorId,
    status,
    result: status === "mapped" ? r.result : "missing",
    got,
    goodJob: status === "mapped" && r.result === "correct" && r.entry?.status === "SME_REVIEW",
    alternatives,
  };
}

function toFinding(f: CrfFindingView, rules: Readonly<CrfRuleCatalog>): CrfInspectorFinding {
  const rule = rules[f.id];
  return {
    id: f.id,
    severity: f.severity,
    message: f.message,
    ref: rule?.ref ?? "",
    why: rule?.description ?? "",
    showAnn: f.annId,
    showAnchor: f.annId ? undefined : f.anchorId,
  };
}

/** Findings for something the learner did not do (rather than did wrong). They still count
 *  in the score but are not listed: the Conventions tab shows real faults only. R-DOM-01 is
 *  "No domain annotation for X on this page". */
const UNLISTED_FINDING_IDS: ReadonlySet<string> = new Set(["R-DOM-01"]);

const round1 = (n: number) => Math.round(n * 10) / 10;

export function buildCrfInspectorModel({
  reports,
  overall,
  sections,
  pageTitles,
  rules,
  fieldNames,
}: {
  reports: readonly CrfReportView[];
  /** Score of the whole CRF (the server's mean over its pages). */
  overall: number;
  sections: readonly FreeCrfSection[];
  /** Form id -> title shown above that page's rows, e.g. "Page 5: Vital Signs (Week 4)". */
  pageTitles: Readonly<Record<string, string>>;
  rules: Readonly<CrfRuleCatalog>;
  fieldNames: Readonly<Record<string, string>>;
}): CrfInspectorModel {
  const byForm = new Map(reports.map((r) => [r.formId, r]));
  const bySeverity = (a: CrfInspectorFinding, b: CrfInspectorFinding) =>
    a.severity === b.severity ? 0 : a.severity === "hard" ? -1 : 1;

  const groups: CrfInspectorGroup[] = sections.map((section) => {
    const pages: CrfInspectorPage[] = [];
    const scores: number[] = [];
    for (const formId of section.formIds) {
      const report = byForm.get(formId);
      if (!report) continue;
      scores.push(report.score.overall);
      const rows = [...report.mapping]
        .sort((a, b) => RESULT_RANK[a.result] - RESULT_RANK[b.result])
        .map((r) => ({ r, row: toRow(r, fieldNames) }));
      pages.push({
        formId,
        title: pageTitles[formId] ?? formId,
        rows: rows.map((x) => x.row),
        parseErrors: report.parseErrors.map((e) => ({
          anchorId: e.anchorId,
          name: fieldNames[e.anchorId] ?? e.anchorId,
          text: e.text,
          error: e.error,
        })),
        conventions: report.conventions
          .filter((f) => !UNLISTED_FINDING_IDS.has(f.id))
          .map((f) => toFinding(f, rules))
          .sort(bySeverity),
        layout: report.layout.map((f) => toFinding(f, rules)),
      });
    }
    const rowCount = pages.reduce((n, p) => n + p.rows.length, 0);
    return {
      id: section.id,
      title: section.title,
      score: scores.length ? round1(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
      total: rowCount,
      mapped: pages.reduce((n, p) => n + p.rows.filter((r) => r.status === "mapped").length, 0),
      conventions: pages.reduce((n, p) => n + p.conventions.length, 0),
      layout: pages.reduce((n, p) => n + p.layout.length, 0),
      pages,
    };
  });

  // Chips count expected fields only (an "extra" row isn't one).
  const expected = reports.flatMap((r) => r.mapping.filter((m) => m.result !== "extra"));
  return {
    overall,
    correct: expected.filter((r) => r.result === "correct" && isMapped(r)).length,
    total: expected.length,
    mapped: expected.filter(isMapped).length,
    conventions: groups.reduce((n, g) => n + g.conventions, 0),
    layout: groups.reduce((n, g) => n + g.layout, 0),
    hardConventions: groups.some((g) => g.pages.some((p) => p.conventions.some((f) => f.severity === "hard"))),
    groups,
  };
}
