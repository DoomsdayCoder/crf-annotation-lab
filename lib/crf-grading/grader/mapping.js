// L1 mapping (brief section 6.3): the right variable(s) on the right anchor. Never compares
// coordinates — only anchor -> canonical facts against the answer key's accepted fact sets.
import { canonicalizeAnchor, groupByResolvedAnchor } from './canonical.js';

function matchesWant(fact, want) {
  if (want.var !== fact.var) return false;
  if ('value' in want && (want.value || '').toUpperCase() !== (fact.value || '').toUpperCase()) return false;
  if ('supp' in want && want.supp !== fact.supp) return false;
  if (want.ctx) {
    const fc = fact.ctx || {};
    for (const [k, v] of Object.entries(want.ctx)) if ((fc[k] || '').toUpperCase() !== String(v).toUpperCase()) return false;
  }
  return true;
}

// facts and accept.facts are sets: same size, and a one-to-one match exists (order doesn't matter).
// An accept alternative without a facts array (e.g. { notSubmitted: true } alone) is never matched
// here — it is handled by the dedicated notSubmitted shortcut in gradeMapping below.
function factSetMatches(facts, accept) {
  if (!Array.isArray(accept.facts) || facts.length !== accept.facts.length) return false;
  const used = new Array(facts.length).fill(false);
  return accept.facts.every((want) => {
    const i = facts.findIndex((f, k) => !used[k] && matchesWant(f, want));
    if (i < 0) return false;
    used[i] = true;
    return true;
  });
}

const anyFactOverlap = (facts, accept) => Array.isArray(accept.facts) && accept.facts.some((want) => facts.some((f) => matchesWant(f, want)));

export function gradeMapping({ formId, key, annotationsByAnchor }) {
  const groups = groupByResolvedAnchor(Object.values(annotationsByAnchor).flat());
  // Only this form's own anchors — the key holds every pilot form's anchors together.
  const keyAnchors = Object.keys(key).filter((k) => !k.startsWith('_') && k.startsWith(`${formId}_`));
  const results = [];
  const parseErrors = [];
  const canon = {}; // resolved anchor -> canonicalizeAnchor() result, reused by conventions.js

  for (const anchorId of keyAnchors) {
    const entry = key[anchorId];
    const anns = groups[anchorId] || [];
    const c = canonicalizeAnchor(anns);
    canon[anchorId] = c;
    parseErrors.push(...c.parseErrors.map((e) => ({ ...e, anchorId })));

    // entry.optional (pilot-scope modelling note, see docs/OPEN_QUESTIONS.md #F08_TIME): the fact this
    // anchor expects may legitimately be annotated on a sibling anchor instead, so an empty optional
    // anchor is not "missing" — but if something IS there, it still has to be right.
    if (!anns.length) {
      results.push({ anchorId, entry, result: entry.optional ? 'correct' : 'missing', facts: [] });
      continue;
    }

    if (entry.noteContains) {
      const hit = c.notes.some((n) => entry.noteContains.every((s) => n.ann.text.toUpperCase().includes(s.toUpperCase())));
      if (hit && c.facts.length === 0) { results.push({ anchorId, entry, result: 'correct', facts: c.facts, via: 'note' }); continue; }
    }

    // entry.accept containing { notSubmitted: true } (no facts array): matched directly against the
    // parser's dedicated notSubmitted AST type rather than through factSetMatches.
    if (entry.accept.some((acc) => acc.notSubmitted) && c.facts.some((f) => f.special === 'notSubmitted')) {
      results.push({ anchorId, entry, result: 'correct', facts: c.facts, via: 'notSubmitted' });
      continue;
    }

    if (c.facts.length === 0) {
      results.push({ anchorId, entry, result: c.parseErrors.length ? 'wrong' : 'missing', facts: [] });
      continue;
    }
    const matched = entry.accept.find((acc) => factSetMatches(c.facts, acc));
    if (matched) { results.push({ anchorId, entry, result: 'correct', facts: c.facts, matched }); continue; }
    results.push({ anchorId, entry, result: entry.accept.some((acc) => anyFactOverlap(c.facts, acc)) ? 'partial' : 'wrong', facts: c.facts });
  }

  // 'extra': variable-kind annotations on anchors the key doesn't mention at all.
  for (const [anchorId, anns] of Object.entries(groups)) {
    if (keyAnchors.includes(anchorId) || anchorId.endsWith('_PAGE')) continue;
    const c = canonicalizeAnchor(anns.filter((a) => a.kind === 'variable'));
    canon[anchorId] = canon[anchorId] || c;
    parseErrors.push(...c.parseErrors.map((e) => ({ ...e, anchorId })));
    if (c.facts.length) results.push({ anchorId, result: 'extra', facts: c.facts });
  }

  return { results, parseErrors, groups, canon };
}
