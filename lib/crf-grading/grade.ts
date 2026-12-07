import "server-only";

import { grade as gradeInternal } from "./grader/index.js";
import answerKey from "./data/answer-key.json";
import rules from "./data/msg-rules.json";
import type {
  CrfAcceptView,
  CrfAnnotation,
  CrfAnnotationsByForm,
  CrfFactView,
  CrfFindingView,
  CrfGeometry,
  CrfMappingRowView,
  CrfParseErrorView,
  CrfReportView,
} from "@/lib/types/crf-annotation";

/**
 * Server-only grading wrapper around the ported vendor grader
 * (lib/crf-grading/grader/index.js). THREAT: the vendor grade() report
 * embeds the full answer-key entry on every mapping row, correct or not --
 * mapping.js's gradeMapping() pushes `entry` unconditionally. The original
 * tool ran entirely client-side, so this was never a trust boundary. Every
 * function in this module that returns something bound for a client
 * response goes through toClientSafeCrfReport() / toClientSafeMappingRow(),
 * which rebuild a WHITELIST shape field by field -- never a spread of the
 * raw vendor row -- modeled on toClientSafeBlock() in lib/data/courses.ts.
 *
 * SDTM layer only -- no raw/EDC layer, no mode parameter anywhere (D-01,
 * D-02). This file is the ONLY importer of answer-key.json in a
 * client-reachable directory; tests/lib/crf-boundary.test.ts enforces that.
 */

const STUB_GEOMETRY: CrfGeometry = {
  page: { w: 0, h: 0, contentBox: {} },
  anchors: {},
  textRects: [],
};

/** Narrows an unknown fact object (vendor shape: {special?, var?, value?,
 *  ctx?, supp?, sourceId, sourceAst}) to the whitelisted View shape --
 *  sourceId/sourceAst (internal AST plumbing) are never copied. */
function toClientSafeFact(fact: unknown): CrfFactView {
  const f = (fact ?? {}) as Record<string, unknown>;
  return {
    special: f.special === "notSubmitted" || f.special === "relrec" ? f.special : null,
    var: typeof f.var === "string" ? f.var : null,
    value: typeof f.value === "string" ? f.value : null,
    ctx: f.ctx && typeof f.ctx === "object" ? (f.ctx as Record<string, string>) : null,
    supp: typeof f.supp === "string" ? f.supp : null,
  };
}

/** Narrows one `entry.accept` alternative to its non-sensitive shape --
 *  other acceptable phrasings of the SAME answer the learner already gave,
 *  never a field the full answer-key entry carries beyond that. */
function toClientSafeAccept(accept: unknown): CrfAcceptView {
  const a = (accept ?? {}) as Record<string, unknown>;
  const view: CrfAcceptView = {};
  if (a.notSubmitted === true) view.notSubmitted = true;
  if (Array.isArray(a.facts)) {
    view.facts = a.facts.map((fact) => {
      const f = (fact ?? {}) as Record<string, unknown>;
      const entry: { var: string; value?: string; supp?: string; ctx?: Record<string, string> } = {
        var: typeof f.var === "string" ? f.var : "",
      };
      if (typeof f.value === "string") entry.value = f.value;
      if (typeof f.supp === "string") entry.supp = f.supp;
      if (f.ctx && typeof f.ctx === "object") entry.ctx = f.ctx as Record<string, string>;
      return entry;
    });
  }
  return view;
}

/**
 * WHITELIST builder -- never a spread of the raw vendor row (RESEARCH.md
 * Pitfall 1). `entry` (the answer-key fragment) is attached ONLY when the
 * row is "correct" AND the learner actually placed an annotation on the
 * anchor (facts non-empty, or matched through a note/[NOT SUBMITTED]
 * `via`). Every other row -- wrong, missing, partial, extra, inconsistent,
 * or an un-annotated optional anchor the vendor marks "correct" by default
 * -- gets no `entry` key at all. `matched`/`via`/`domain`/`collected` and
 * every other raw-row field are never copied.
 */
export function toClientSafeMappingRow(row: unknown): CrfMappingRowView {
  const r = (row ?? {}) as Record<string, unknown>;
  const facts = Array.isArray(r.facts) ? r.facts.map(toClientSafeFact) : [];
  const view: CrfMappingRowView = {
    anchorId: typeof r.anchorId === "string" ? r.anchorId : "",
    result: r.result as CrfMappingRowView["result"],
    facts,
  };
  const annotated = facts.length > 0 || r.via === "note" || r.via === "notSubmitted";
  if (view.result === "correct" && annotated && r.entry && typeof r.entry === "object") {
    const entry = r.entry as Record<string, unknown>;
    view.entry = {
      status: typeof entry.status === "string" ? entry.status : null,
      accept: Array.isArray(entry.accept) ? entry.accept.map(toClientSafeAccept) : [],
    };
  }
  return view;
}

/** Findings carry only id/severity/message/anchorId/annId -- never the
 *  rule's `domain` field or anything else the vendor convention/layout
 *  checks might attach. */
function toClientSafeFinding(finding: unknown): CrfFindingView {
  const f = (finding ?? {}) as Record<string, unknown>;
  const view: CrfFindingView = {
    id: typeof f.id === "string" ? f.id : "",
    severity: f.severity === "hard" ? "hard" : "soft",
    message: typeof f.message === "string" ? f.message : "",
  };
  if (typeof f.anchorId === "string") view.anchorId = f.anchorId;
  if (typeof f.annId === "string") view.annId = f.annId;
  return view;
}

function toClientSafeParseError(err: unknown): CrfParseErrorView {
  const e = (err ?? {}) as Record<string, unknown>;
  return {
    anchorId: typeof e.anchorId === "string" ? e.anchorId : "",
    id: typeof e.id === "string" ? e.id : "",
    text: typeof e.text === "string" ? e.text : "",
    error: typeof e.error === "string" ? e.error : "",
  };
}

/** Rebuilds the vendor grade() report as a client-safe View -- the only
 *  path any mapping row, finding or parse error can take out of this
 *  module. The raw vendor report itself is never returned, exported or
 *  logged anywhere here. */
export function toClientSafeCrfReport(raw: unknown): CrfReportView {
  const r = (raw ?? {}) as Record<string, unknown>;
  const score = (r.score ?? {}) as Record<string, unknown>;
  return {
    formId: typeof r.formId === "string" ? r.formId : "",
    score: {
      overall: typeof score.overall === "number" ? score.overall : 0,
      l1: typeof score.l1 === "number" ? score.l1 : 0,
      l2Hard: typeof score.l2Hard === "number" ? score.l2Hard : 0,
      l2SoftAndL3: typeof score.l2SoftAndL3 === "number" ? score.l2SoftAndL3 : 0,
      l1Total: typeof score.l1Total === "number" ? score.l1Total : 0,
    },
    mapping: Array.isArray(r.mapping) ? r.mapping.map(toClientSafeMappingRow) : [],
    parseErrors: Array.isArray(r.parseErrors) ? r.parseErrors.map(toClientSafeParseError) : [],
    conventions: Array.isArray(r.conventions) ? r.conventions.map(toClientSafeFinding) : [],
    layout: Array.isArray(r.layout) ? r.layout.map(toClientSafeFinding) : [],
  };
}

/**
 * Grades ONLY the lesson's authored formIds -- never the submitted
 * payload's own keys (RESEARCH Pitfall 3, D-06): a submission carrying
 * annotations for a form the lesson never authored is silently ignored for
 * grading, never widened into scope. An annotation whose anchorId is null
 * is skipped before building the vendor snapshot (the vendor parentAnchor()
 * dereferences anchorId -- an unanchored box has no field to grade). Returns
 * only the client-safe View of each report, in authored order; the raw
 * vendor report is never returned.
 */
export function gradeCrfSubmission({
  formIds,
  forms,
  geometry,
}: {
  formIds: readonly string[];
  forms: CrfAnnotationsByForm;
  geometry: Partial<Record<string, CrfGeometry>>;
}): CrfReportView[] {
  return formIds.map((formId) => {
    const annotations: CrfAnnotation[] = (forms[formId] ?? []).filter(
      (a) => typeof a.anchorId === "string"
    );
    const snapshot = {
      formId,
      annotations,
      geometry: geometry[formId] ?? STUB_GEOMETRY,
    };
    const rawReport = gradeInternal(snapshot, answerKey, rules);
    return toClientSafeCrfReport(rawReport);
  });
}

/** Mean of score.overall rounded to one decimal; 0 for an empty list. */
export function overallCrfScore(reports: readonly CrfReportView[]): number {
  if (reports.length === 0) return 0;
  const sum = reports.reduce((acc, r) => acc + r.score.overall, 0);
  return Math.round((sum / reports.length) * 10) / 10;
}

/**
 * Structure-only outline of one page's answer key, for the guided
 * (fill-in-the-blanks) mode in lib/crf-grading/guided.ts. It says WHERE
 * boxes go, never WHAT goes in them: per graded anchor only the domain
 * (shown as the box's fill colour), whether the data is collected (shown
 * as a solid or dashed border), whether the anchor is optional, and how
 * many boxes the answer needs. No variable name, value or accept set is
 * copied out.
 */
export interface CrfKeyOutlineAnchor {
  anchorId: string;
  domain: string | null;
  collected: boolean | null;
  optional: boolean;
  boxes: number;
}

export interface CrfKeyOutline {
  pageDomains: string[];
  anchors: CrfKeyOutlineAnchor[];
}

/** How many boxes the first accepted answer is normally written in: one
 *  per distinct (domain, assigned value) group of its facts. Variables of
 *  different domains (R-XDOM-01) or with different assigned values can't
 *  share one box; everything else (a "/"-list, a when-clause) can. */
function boxesForAnswer(accept: unknown, hints: Record<string, unknown>): number {
  const facts = (accept as { facts?: unknown })?.facts;
  if (!Array.isArray(facts) || facts.length === 0) return 1;
  const groups = new Set(
    facts.map((fact) => {
      const f = (fact ?? {}) as Record<string, unknown>;
      const domain = typeof f.var === "string" ? hints[f.var] ?? "" : "";
      return `${String(domain)}|${typeof f.value === "string" ? f.value : ""}`;
    })
  );
  return Math.max(1, groups.size);
}

export function getCrfKeyOutline(formId: string): CrfKeyOutline {
  const key = answerKey as Record<string, unknown>;
  const pageDomains = ((key._pageDomains as Record<string, string[]> | undefined)?.[formId] ?? []).slice();
  const hints = (key._varDomainHints ?? {}) as Record<string, unknown>;
  const anchors: CrfKeyOutlineAnchor[] = [];
  for (const [anchorId, raw] of Object.entries(key)) {
    if (anchorId.startsWith("_") || !anchorId.startsWith(`${formId}_`)) continue;
    const entry = (raw ?? {}) as Record<string, unknown>;
    const accept = Array.isArray(entry.accept) ? entry.accept : [];
    anchors.push({
      anchorId,
      domain: typeof entry.domain === "string" ? entry.domain : null,
      collected: typeof entry.collected === "boolean" ? entry.collected : null,
      optional: entry.optional === true,
      boxes: boxesForAnswer(accept[0], hints),
    });
  }
  return { pageDomains, anchors };
}
