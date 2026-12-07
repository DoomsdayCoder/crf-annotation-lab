/**
 * The free-annotation page's left panel ("inspector"): a sticky score bar
 * with L1/L2/L3 chips, tabs for Mapping / Conventions / Layout, filter
 * pills inside Mapping, and one compact row per field.
 *
 * Client-safe: works only on `CrfReportView` (no answer key here). Builds
 * an HTML string; the panel inserts it with innerHTML and handles the tab,
 * filter, row and Locate clicks by delegation.
 */

import { acceptText, factText } from "@/lib/crf-trainer/ui/report.js";
import { esc } from "@/lib/crf-trainer/crf/renderer.js";
import type {
  CrfFindingView,
  CrfMappingRowView,
  CrfReportView,
  CrfRuleCatalog,
} from "@/lib/types/crf-annotation";

export type CrfInspectorTab = "mapping" | "conventions" | "layout";
export type CrfInspectorFilter = "all" | "missing" | "mapped";

const RESULT_LABEL: Record<string, string> = {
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

const LOCATE_ICON =
  '<svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="22" x2="18" y1="12" y2="12"/><line x1="6" x2="2" y1="12" y2="12"/><line x1="12" x2="12" y1="6" y2="2"/><line x1="12" x2="12" y1="22" y2="18"/></svg>';

function locateButton(target: string): string {
  return `<button type="button" class="insp__locate" ${target} aria-label="Locate on page">${LOCATE_ICON}<span>Locate</span></button>`;
}

/** A field counts as mapped once the learner has annotated it (an optional
 *  field the grader passes without an annotation is not). */
function isMapped(r: CrfMappingRowView): boolean {
  return r.result !== "missing" && r.facts.length > 0;
}

function fieldRow(r: CrfMappingRowView, fieldNames: Readonly<Record<string, string>>): string {
  const status = isMapped(r) ? "mapped" : "missing";
  const result = status === "mapped" ? r.result : "missing";
  const name = fieldNames[r.anchorId] ?? r.anchorId;
  let sub = "";
  if (status === "mapped") {
    const got = r.facts?.length ? r.facts.map(factText).join(" / ") : "";
    if (got) sub += `<div class="insp__got mono">${esc(got)}</div>`;
    if (r.result === "correct" && r.entry?.status === "SME_REVIEW") {
      sub += '<div class="insp__tag"><span aria-hidden="true">✓</span> Correct answer, good job</div>';
    }
    if (r.entry?.accept && r.entry.accept.length > 1) {
      const alts = r.entry.accept
        .map(acceptText)
        .filter((a: string) => a !== got)
        .join("; ");
      if (alts) sub += `<div class="insp__alt">Also acceptable: ${esc(alts)}</div>`;
    }
  }
  return `<li class="insp__row insp__row--${result}" data-anchor="${esc(r.anchorId)}" data-status="${status}">
    <span class="insp__dot" title="${RESULT_LABEL[result] ?? result}" aria-label="${RESULT_LABEL[result] ?? result}"></span>
    <div class="insp__main"><div class="insp__label">${esc(name)}</div>${sub}</div>
    ${locateButton(`data-show-anchor="${esc(r.anchorId)}"`)}
  </li>`;
}

function findingRow(f: CrfFindingView, rules: Readonly<CrfRuleCatalog>): string {
  const rule = rules[f.id];
  const ref = rule?.ref ? ` <span class="insp__ref">${esc(rule.ref)}</span>` : "";
  const why = rule?.description
    ? `<details class="insp__why"><summary>Why?</summary><p>${esc(rule.description)}</p></details>`
    : "";
  const target = f.annId
    ? `data-show-ann="${esc(f.annId)}"`
    : f.anchorId
      ? `data-show-anchor="${esc(f.anchorId)}"`
      : "";
  return `<li class="insp__row insp__row--${f.severity}">
    <span class="insp__dot" title="${f.severity}" aria-label="${f.severity}"></span>
    <div class="insp__main"><div class="insp__label">${esc(f.message)}${ref}</div><div class="insp__rule mono">${esc(f.id)}</div>${why}</div>
    ${target ? locateButton(target) : ""}
  </li>`;
}

function tab(id: CrfInspectorTab, label: string, count: number, active: CrfInspectorTab, badge = ""): string {
  const on = id === active;
  return `<button type="button" role="tab" class="insp__tab" data-tab="${id}" aria-selected="${on}">${label} <span class="insp__count${badge}">${count}</span></button>`;
}

function pill(id: CrfInspectorFilter, label: string, count: number, active: CrfInspectorFilter): string {
  return `<button type="button" class="insp__pill" data-filter="${id}" aria-pressed="${id === active}">${label} (${count})</button>`;
}

export function buildCrfInspectorHtml(
  report: CrfReportView,
  rules: Readonly<CrfRuleCatalog>,
  fieldNames: Readonly<Record<string, string>>,
  view: { tab: CrfInspectorTab; filter: CrfInspectorFilter } = { tab: "mapping", filter: "all" }
): string {
  const s = report.score;
  const mapping = [...report.mapping].sort((a, b) => RESULT_RANK[a.result] - RESULT_RANK[b.result]);
  const expected = mapping.filter((r) => r.result !== "extra");
  const total = expected.length;
  const mappedCount = expected.filter(isMapped).length;
  const correctCount = expected.filter((r) => r.result === "correct" && isMapped(r)).length;
  const missingCount = mapping.filter((r) => !isMapped(r)).length;
  const conventions = [...report.conventions].sort((a, b) =>
    a.severity === b.severity ? 0 : a.severity === "hard" ? -1 : 1
  );
  const convBadge = conventions.some((f) => f.severity === "hard")
    ? " insp__count--hard"
    : conventions.length
      ? " insp__count--soft"
      : "";
  const pct = Math.max(0, Math.min(100, s.overall));

  const parseErrs = report.parseErrors
    .map(
      (e) => `<li class="insp__row insp__row--wrong">
    <span class="insp__dot" title="Parse error" aria-label="Parse error"></span>
    <div class="insp__main"><div class="insp__label">${esc(fieldNames[e.anchorId] ?? e.anchorId)}</div><div class="insp__alt">"${esc(e.text)}": ${esc(e.error)}</div></div>
    ${locateButton(`data-show-anchor="${esc(e.anchorId)}"`)}
  </li>`
    )
    .join("");

  const rows = (list: string, empty: string) =>
    list || `<li class="insp__empty">${empty}</li>`;

  return `<div class="insp" data-filter="${view.filter}">
  <div class="insp__head">
    <div class="insp__score">
      <span class="insp__pct">${s.overall}%</span>
      <div class="insp__bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div>
    </div>
    <div class="insp__chips">
      <span class="insp__chip">Mapping ${correctCount}/${total}</span>
      <span class="insp__chip">Conventions ${conventions.length}</span>
      <span class="insp__chip">Layout ${report.layout.length}</span>
    </div>
    <div class="insp__counter">${mappedCount} / ${total} mapped</div>
    <div class="insp__tabs" role="tablist">
      ${tab("mapping", "Mapping", mapping.length, view.tab)}
      ${tab("conventions", "Conventions", conventions.length, view.tab, convBadge)}
      ${tab("layout", "Layout", report.layout.length, view.tab)}
    </div>
  </div>
  <section class="insp__panel" data-panel="mapping"${view.tab === "mapping" ? "" : " hidden"}>
    <div class="insp__pills">
      ${pill("all", "All", mapping.length, view.filter)}
      ${pill("missing", "Missing", missingCount, view.filter)}
      ${pill("mapped", "Mapped", mapping.length - missingCount, view.filter)}
    </div>
    ${parseErrs ? `<ul class="insp__list">${parseErrs}</ul>` : ""}
    <ul class="insp__list">${rows(mapping.map((r) => fieldRow(r, fieldNames)).join(""), "Nothing to grade on this page — add annotations to see results.")}</ul>
  </section>
  <section class="insp__panel" data-panel="conventions"${view.tab === "conventions" ? "" : " hidden"}>
    <ul class="insp__list">${rows(conventions.map((f) => findingRow(f, rules)).join(""), "No convention findings — add annotations to see results.")}</ul>
  </section>
  <section class="insp__panel" data-panel="layout"${view.tab === "layout" ? "" : " hidden"}>
    <ul class="insp__list">${rows(report.layout.map((f) => findingRow(f, rules)).join(""), "No layout findings — add annotations to see results.")}</ul>
  </section>
</div>`;
}
