// L2 MSG convention rules (brief section 6.4, data/rules/msg-rules.json). Each rule inspects the raw
// annotation boxes (not the canonical facts mapping.js produces) because style — bold, border, fill,
// font size, capitalisation as typed — lives on the box, not the fact.
import { canonicalizeAnchor, parentAnchor } from './canonical.js';

const rgb = (s) => (s || '').split(',').map((n) => Number(n));
const sameColour = (a, b) => rgb(a).join() === rgb(b).join();

function finding(id, severity, message, extra = {}) {
  return { id, severity, message, ...extra };
}

// Every variable/domain-kind annotation, across every key and extra anchor, with its resolved anchor.
function allBoxes(groups) {
  const out = [];
  for (const [anchorId, anns] of Object.entries(groups)) for (const a of anns) out.push({ anchorId, ann: a });
  return out;
}

export function gradeConventions({ formId, key, rules, groups, canon }) {
  const findings = [];
  const push = (f) => findings.push(f);
  const R = rules.rules; // id -> {severity, ...}
  const pageAnchor = `${formId}_PAGE`;
  const pageDomains = key._pageDomains?.[formId] || [];
  const pageCanon = canon[pageAnchor] || canonicalizeAnchor(groups[pageAnchor] || []);
  const domainAnns = pageCanon.domains; // [{code,label,ann,ast}]
  let hardChecked = 0, hardPassed = 0, softChecked = 0, softPassed = 0;
  const count = (sev, ok) => { if (sev === 'hard') { hardChecked++; if (ok) hardPassed++; } else { softChecked++; if (ok) softPassed++; } };

  // R-DOM-01: every domain the page's key expects must have its own domain label on the page.
  for (const domain of pageDomains) {
    const ok = domainAnns.some((d) => d.code === domain);
    count('hard', ok);
    if (!ok) push(finding('R-DOM-01', 'hard', `No domain annotation for ${domain} on this page.`, { anchorId: pageAnchor }));
  }

  for (const d of domainAnns) {
    // R-DOM-02: "XX (Label)" (parser already enforced) in bold black text.
    const okStyle = d.ann.style.bold === true && sameColour(d.ann.style.textColor, '0,0,0');
    count('hard', okStyle);
    if (!okStyle) push(finding('R-DOM-02', 'hard', `Domain label "${d.ann.text}" must be bold, black text.`, { anchorId: pageAnchor, annId: d.ann.id }));
    // R-DOM-03: reject SUPP-- labels and non-domain (split-dataset) codes.
    const okDomain = rules.validDomains.includes(d.code) && !d.code.startsWith('SUPP');
    count('hard', okDomain);
    if (!okDomain) push(finding('R-DOM-03', 'hard', `"${d.code}" is not a domain name (annotate the domain, not a split dataset or SUPP-- dataset).`, { anchorId: pageAnchor, annId: d.ann.id }));
  }

  for (const { anchorId, ann } of allBoxes(groups)) {
    if (ann.kind !== 'variable') continue;
    const ast = canon[anchorId]?.astBySourceId?.get(ann.id);

    // R-NS-01: collected data not submitted is written exactly "[NOT SUBMITTED]". Checked against the
    // raw text (not the AST) so a near-miss that parsed as free text ("NOT SUBMITTED", no brackets)
    // still gets caught, not silently skipped.
    if (ast?.type !== 'notSubmitted' && /NOT\s+SUBMITTED/i.test(ann.text)) {
      count('hard', false);
      push(finding('R-NS-01', 'hard', `"${ann.text}": write exactly [NOT SUBMITTED].`, { anchorId, annId: ann.id }));
    }

    if (!ast || ast.type === 'freeText') continue;

    // R-VAR-01: variable annotations use black text, not bold.
    const okBold = ann.style.bold === false;
    count('hard', okBold);
    if (!okBold) push(finding('R-VAR-01', 'hard', `"${ann.text}" should not be bold.`, { anchorId, annId: ann.id }));

    // R-VAR-02: variable and dataset names in capitals, as typed.
    const rawTokens = ast.type === 'domain' ? [ast.codeRaw] : ast.type === 'supp' ? [ast.qnamRaw, ast.suppRaw]
      : ast.type === 'relrec' ? [] : ast.varsRaw || [];
    const okCaps = rawTokens.every((t) => t === t.toUpperCase());
    count('hard', okCaps);
    if (!okCaps) push(finding('R-VAR-02', 'hard', `"${ann.text}": variable and dataset names must be typed in capitals.`, { anchorId, annId: ann.id }));

    // R-SEP-01: multiple variables in one box are separated by " / ".
    if ((ast.vars || []).length > 1) {
      count('hard', ast.properSeparator);
      if (!ast.properSeparator) push(finding('R-SEP-01', 'hard', `"${ann.text}": separate multiple variables with " / ".`, { anchorId, annId: ann.id }));
    }

    // R-QUOTE-01 (soft): explicit values are written without quotes.
    const quoted = ast.quoted || ast.when?.quoted;
    if (quoted !== undefined) {
      count('soft', !quoted);
      if (quoted) push(finding('R-QUOTE-01', 'soft', `"${ann.text}": write the value without quotes.`, { anchorId, annId: ann.id }));
    }

    // R-DASH-01: derived/assigned (not collected) data uses a dashed border; collected data solid.
    const entry = key[anchorId];
    if (entry && typeof entry.collected === 'boolean') {
      const wantDashed = entry.collected === false;
      const ok = (ann.style.border === 'dashed') === wantDashed;
      count('hard', ok);
      if (!ok) push(finding('R-DASH-01', 'hard', `"${ann.text}" should have a ${wantDashed ? 'dashed' : 'solid'} border (${wantDashed ? 'not collected' : 'collected'}).`, { anchorId, annId: ann.id }));
    }

    // R-XDOM-01 (soft, pilot scope): don't combine variables from different domains in one box.
    if ((ast.vars || []).length > 1 && key._varDomainHints) {
      const domains = new Set(ast.vars.map((v) => key._varDomainHints[v]).filter(Boolean));
      count('soft', domains.size <= 1);
      if (domains.size > 1) push(finding('R-XDOM-01', 'soft', `"${ann.text}" mixes variables from ${[...domains].join(' and ')} in one box.`, { anchorId, annId: ann.id }));
    }

    // R-FONT-01 (soft): 12 pt unless there is a reason not to.
    count('soft', ann.style.fontSize === 12);
    if (ann.style.fontSize !== 12) push(finding('R-FONT-01', 'soft', `"${ann.text}" is ${ann.style.fontSize}pt; 12pt unless there is a reason otherwise.`, { anchorId, annId: ann.id }));
  }

  // R-COL-01 (hard) / R-COL-02 (soft): one consistent, palette colour per domain; domains don't share a colour.
  const fillsByDomain = {};
  for (const [anchorId, list] of Object.entries(groups)) {
    const entry = key[anchorId];
    const domain = entry?.domain;
    if (!domain) continue;
    for (const ann of list) {
      if (ann.kind === 'variable') (fillsByDomain[domain] ||= new Set()).add(ann.style.fill);
    }
  }
  for (const d of domainAnns) (fillsByDomain[d.code] ||= new Set()).add(d.ann.style.fill);
  for (const [domain, fills] of Object.entries(fillsByDomain)) {
    const consistent = fills.size <= 1;
    count('hard', consistent);
    if (!consistent) push(finding('R-COL-01', 'hard', `Domain ${domain} uses more than one fill colour on this page; pick one.`, { domain }));
    for (const f of fills) {
      const inPalette = rules.palette.includes(f);
      count('soft', inPalette);
      if (!inPalette) push(finding('R-COL-02', 'soft', `Fill "${f}" for domain ${domain} is not in the recommended colour-blind-safe palette.`, { domain }));
    }
  }
  const domainList = Object.keys(fillsByDomain);
  for (let i = 0; i < domainList.length; i++) {
    for (let j = i + 1; j < domainList.length; j++) {
      const [a, b] = [fillsByDomain[domainList[i]], fillsByDomain[domainList[j]]];
      const shared = [...a].some((f) => b.has(f));
      count('hard', !shared);
      if (shared) push(finding('R-COL-01', 'hard', `Domains ${domainList[i]} and ${domainList[j]} share a fill colour; use different colours per domain.`));
    }
  }

  // R-NOTE-01 (soft): notes take a dashed border.
  for (const { anchorId, ann } of allBoxes(groups)) {
    if (ann.kind !== 'note') continue;
    const ok = ann.style.border === 'dashed';
    count('soft', ok);
    if (!ok) push(finding('R-NOTE-01', 'soft', `Note "${ann.text}" should have a dashed border.`, { anchorId, annId: ann.id }));
  }

  // R-ADMIN-01 (hard): don't annotate sponsor-internal operational variables (text isn't an SDTM
  // variable anywhere in the key) on an anchor the key doesn't cover.
  const knownVars = new Set(Object.values(key).flatMap((e) => (e?.accept || []).flatMap((a) => (a.facts || []).map((f) => f.var))));
  for (const [anchorId, list] of Object.entries(groups)) {
    if (key[anchorId] || anchorId.endsWith('_PAGE')) continue;
    for (const ann of list) {
      if (ann.kind !== 'variable') continue;
      const c = canonicalizeAnchor([ann]);
      const vars = c.facts.map((f) => f.var).filter(Boolean);
      if (!vars.length) continue;
      const ok = vars.some((v) => knownVars.has(v));
      count('hard', ok);
      if (!ok) push(finding('R-ADMIN-01', 'hard', `"${ann.text}" does not look like an SDTM variable expected on this CRF.`, { anchorId, annId: ann.id }));
    }
  }

  return { findings, hardChecked, hardPassed, softChecked, softPassed };
}
