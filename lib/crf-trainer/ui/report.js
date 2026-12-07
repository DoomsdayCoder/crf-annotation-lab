// Renders a grade() report: per-form score, then a flat list of findings (worst first) each with a
// "Show on page" link that scrolls to and highlights the anchor or annotation, and (D-07) a
// per-finding "Why?" disclosure revealing that rule's authored description on click.
import { esc } from '../crf/renderer.js';

const RESULT_LABEL = {
  correct: 'Correct', partial: 'Partial', wrong: 'Wrong', missing: 'Missing', extra: 'Extra', inconsistent: 'Inconsistent',
};
const RESULT_RANK = { wrong: 0, missing: 1, inconsistent: 2, partial: 3, extra: 4, correct: 5 };

export function factText(f) {
  if (f.special === 'notSubmitted') return '[NOT SUBMITTED]';
  if (f.special === 'relrec') return `RELREC ${f.var}`;
  let s = f.supp ? `${f.var} in ${f.supp}` : f.var;
  if (f.value != null) s += ` = ${f.value}`;
  if (f.ctx) s += ` when ${Object.entries(f.ctx).map(([k, v]) => `${k} = ${v}`).join(', ')}`;
  return s;
}

export function acceptText(acc) {
  if (acc.notSubmitted) return '[NOT SUBMITTED]';
  return (acc.facts || []).map(factText).join(' / ');
}

// The field id is hidden behind a "?" hint; clicking it shows the plain field name.
function fieldHint(anchorId, rules) {
  const name = rules.fieldNames?.[anchorId] ?? anchorId;
  return `<details class="rpt__hint"><summary title="Hint" aria-label="Hint">?</summary><span class="rpt__hint-text">${esc(name)}</span></details>`;
}

function mappingRow(r, rules) {
  const label = RESULT_LABEL[r.result];
  const got = r.facts?.length ? r.facts.map(factText).join(' / ') : '—';
  let extra = '';
  if (r.result === 'correct' && r.entry?.status === 'SME_REVIEW') extra += '<span class="rpt__tag rpt__tag--sme"><span aria-hidden="true">✓</span> Correct answer, good job</span>';
  if (r.result !== 'extra' && r.entry?.accept?.length > 1) {
    const alts = r.entry.accept.map(acceptText).filter((a) => a !== got).join('; ');
    if (alts) extra += `<p class="rpt__alt">Also acceptable: ${esc(alts)}</p>`;
  }
  return `<li class="rpt__row rpt__row--${r.result}" data-anchor="${esc(r.anchorId)}">
    <span class="rpt__badge">${label}</span>
    ${fieldHint(r.anchorId, rules)}
    <span class="rpt__got">${esc(got)}</span>
    ${extra}
    <button type="button" class="rpt__show" data-show-anchor="${esc(r.anchorId)}">Show on page</button>
  </li>`;
}

function findingRow(f, rules) {
  const rule = rules.rules[f.id];
  const ref = rule?.ref ? ` <span class="rpt__ref">${esc(rule.ref)}</span>` : '';
  const target = f.annId ? `data-show-ann="${esc(f.annId)}"` : f.anchorId ? `data-show-anchor="${esc(f.anchorId)}"` : '';
  const why = rule?.description
    ? `<details class="rpt__why"><summary>Why?</summary><p>${esc(rule.description)}</p></details>`
    : '';
  return `<li class="rpt__row rpt__row--${f.severity}">
    <span class="rpt__badge rpt__badge--${f.severity}">${f.severity}</span>
    <span class="rpt__rule mono">${esc(f.id)}</span>
    <span class="rpt__msg">${esc(f.message)}${ref}</span>
    ${why}
    ${target ? `<button type="button" class="rpt__show" ${target}>Show on page</button>` : ''}
  </li>`;
}

export function renderReport(report, rules) {
  const s = report.score;
  const mapping = [...report.mapping].sort((a, b) => RESULT_RANK[a.result] - RESULT_RANK[b.result]);
  const l2 = [...report.conventions].sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'hard' ? -1 : 1));
  const parseErrs = report.parseErrors.map((e) => `<li class="rpt__row rpt__row--wrong"><span class="rpt__badge">Parse error</span>${fieldHint(e.anchorId, rules)}<span class="rpt__msg">"${esc(e.text)}": ${esc(e.error)}</span></li>`).join('');

  return `
  <div class="rpt">
    <div class="rpt__score">
      <div class="rpt__score-num">${s.overall}<span>%</span></div>
      <dl class="rpt__breakdown">
        <div><dt>Mapping (L1, 70%)</dt><dd>${s.l1}%</dd></div>
        <div><dt>MSG conventions — hard (L2, 25%)</dt><dd>${s.l2Hard}%</dd></div>
        <div><dt>Conventions (soft) + layout (5%)</dt><dd>${s.l2SoftAndL3}%</dd></div>
      </dl>
    </div>
    ${parseErrs ? `<section class="rpt__section"><h3>Parse errors</h3><ul class="rpt__list">${parseErrs}</ul></section>` : ''}
    <section class="rpt__section">
      <h3>Mapping (L1)</h3>
      <ul class="rpt__list">${mapping.map((r) => mappingRow(r, rules)).join('') || '<li class="rpt__empty">Nothing to grade on this page — add annotations to see results.</li>'}</ul>
    </section>
    <section class="rpt__section">
      <h3>MSG conventions (L2)</h3>
      <ul class="rpt__list">${l2.map((f) => findingRow(f, rules)).join('') || '<li class="rpt__empty">No convention findings — add annotations to see results.</li>'}</ul>
    </section>
    <section class="rpt__section">
      <h3>Layout hygiene (L3, feedback only)</h3>
      <ul class="rpt__list">${report.layout.map((f) => findingRow(f, rules)).join('') || '<li class="rpt__empty">No layout findings — add annotations to see results.</li>'}</ul>
    </section>
  </div>`;
}
