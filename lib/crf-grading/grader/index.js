// grade(snapshot, answerKey, rules) -> report (brief section 5.6/6.6). A pure function: no DOM access,
// so it can move server-side later without a rewrite. Anchor->parent resolution uses the section 5.2
// naming convention (parentAnchor in canonical.js), not any live form structure, to keep it pure.
import { groupByResolvedAnchor } from './canonical.js';
import { gradeMapping } from './mapping.js';
import { gradeConventions } from './conventions.js';
import { gradeLayout } from './layout.js';

const round1 = (n) => Math.round(n * 10) / 10;

function computeScore({ mapping, conventions, layout, rules }) {
  const total = mapping.filter((r) => r.result !== 'extra').length;
  const l1Points = mapping.reduce((sum, r) => {
    if (r.result === 'extra') return sum;
    return sum + ({ correct: 1, partial: 0.5, inconsistent: 0 }[r.result] || 0);
  }, 0);
  const l1 = total ? l1Points / total : 1;

  const hardChecked = conventions.hardChecked;
  const hard = hardChecked ? conventions.hardPassed / hardChecked : 1;

  const softChecked = conventions.softChecked + layout.checked;
  const softPassed = conventions.softPassed + layout.passed;
  const soft = softChecked ? softPassed / softChecked : 1;

  const w = rules.weights; // { l1MappingPct, l2HardPct, l2SoftAndL3Pct }
  const overall = round1(w.l1MappingPct * l1 + w.l2HardPct * hard + w.l2SoftAndL3Pct * soft);
  return { overall, l1: round1(l1 * 100), l2Hard: round1(hard * 100), l2SoftAndL3: round1(soft * 100), l1Total: total };
}

export function grade(snapshot, answerKey, rules) {
  const annotationsByAnchor = groupByResolvedAnchor(snapshot.annotations);
  const mapping = gradeMapping({ formId: snapshot.formId, key: answerKey, annotationsByAnchor });
  const conventions = gradeConventions({
    formId: snapshot.formId, key: answerKey, rules, groups: mapping.groups, canon: mapping.canon,
  });
  const layout = gradeLayout({ snapshot, rules });
  const score = computeScore({ mapping: mapping.results, conventions, layout, rules });

  return {
    formId: snapshot.formId,
    score,
    mapping: mapping.results,
    parseErrors: mapping.parseErrors,
    conventions: conventions.findings,
    layout: layout.findings,
  };
}

// Cross-form consistency groups (brief 6.3, key._consistencyGroups): "correct in isolation but
// violates a consistency group" needs every member form's report, so it runs after grade() over
// several forms (used by "Submit all"), not inside the single-form grade() above.
export function checkConsistency(reportsByFormId, answerKey) {
  const groups = answerKey._consistencyGroups || {};
  const findings = [];
  for (const [name, group] of Object.entries(groups)) {
    const prefixes = group.anchors.map((p) => p.replace(/\*$/, ''));
    const choices = new Map(); // anchorId -> chosen domain/value (from the matched accept entry)
    for (const [formId, report] of Object.entries(reportsByFormId)) {
      for (const r of report.mapping) {
        if (r.result !== 'correct' || !prefixes.some((p) => r.anchorId.startsWith(p))) continue;
        choices.set(r.anchorId, { formId, domain: r.entry.domain });
      }
    }
    const domains = new Set([...choices.values()].map((c) => c.domain));
    if (domains.size > 1) {
      for (const [anchorId, c] of choices) {
        findings.push({ group: name, anchorId, formId: c.formId, message: `${anchorId}: domain choice (${c.domain}) is inconsistent with other members of "${name}" (${[...domains].join(', ')}).` });
      }
    }
  }
  return findings;
}
