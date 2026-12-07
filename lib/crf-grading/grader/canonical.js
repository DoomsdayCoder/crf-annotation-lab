// AST(s) on one anchor -> canonical facts (brief section 6.2). A "fact" is {var, value, ctx, supp}
// with absent parts null, plus a `special` tag for notSubmitted/relrec. Order never matters: callers
// compare fact SETS, never sequences.
import { parseAnnotationText } from './parser.js';

// F{nn}_{ITEM}__{OPTION} (section 5.2): an option's parent is its anchor id up to "__".
export const parentAnchor = (anchorId) => (anchorId.includes('__') ? anchorId.split('__')[0] : anchorId);

const TESTCD_RE = /^([A-Z]{2})TESTCD$/;

export function factDigest(f) {
  const ctx = f.ctx ? Object.keys(f.ctx).sort().map((k) => `${k}=${f.ctx[k]}`).join('&') : '';
  return [f.special || '', f.var || '', f.value ?? '', f.supp || '', ctx].join('|');
}

function factsFromAst(ast) {
  if (ast.type === 'notSubmitted') return [{ special: 'notSubmitted', var: null, value: null, ctx: null, supp: null }];
  if (ast.type === 'relrec') return [{ special: 'relrec', var: `${ast.left}=${ast.right}`, value: null, ctx: null, supp: null }];
  if (ast.type === 'supp') return [{ var: ast.qnam, value: null, ctx: null, supp: ast.supp }];
  if (ast.type === 'vars' || ast.type === 'assign') {
    const ctx = ast.when ? { [ast.when.var]: ast.when.value } : null;
    return ast.vars.map((v) => ({ var: v, value: ast.type === 'assign' ? ast.value : null, ctx, supp: null }));
  }
  return []; // domain / freeText carry no L1 facts
}

// anns: annotations already resolved to ONE anchor (option ids folded into their parent by the caller).
export function canonicalizeAnchor(anns) {
  const parsed = anns.map((a) => ({ ann: a, ast: parseAnnotationText(a.text) }));
  const parseErrors = parsed.filter((p) => !p.ast.ok).map((p) => ({ id: p.ann.id, text: p.ann.text, error: p.ast.error }));
  const ok = parsed.filter((p) => p.ast.ok);

  const domains = ok.filter((p) => p.ann.kind === 'domain' && p.ast.type === 'domain')
    .map((p) => ({ code: p.ast.code, label: p.ast.label, ann: p.ann, ast: p.ast }));
  const notes = ok.filter((p) => p.ann.kind === 'note');

  const varAsts = ok.filter((p) => p.ann.kind === 'variable' && p.ast.type !== 'freeText');
  // Kept separately from `facts` (see below): a box can lose its standalone fact during canonicalisation
  // (a TESTCD assignment consumed as context) while still needing its style/capitalisation checked.
  const astBySourceId = new Map(varAsts.map((p) => [p.ann.id, p.ast]));
  let facts = varAsts.flatMap((p) => factsFromAst(p.ast).map((f) => ({ ...f, sourceId: p.ann.id, sourceAst: p.ast })));

  // Findings context rule (6.2): a TESTCD assignment's value becomes ctx for sibling facts of the same
  // domain on this anchor that don't already carry their own "when" clause — so the inline style
  // (`VSORRES / VSORRESU when VSTESTCD = SYSBP`, one box) and the split style (`VSTESTCD = SYSBP` +
  // `VSORRES` + `VSORRESU`, several boxes) canonicalise identically. The TESTCD assignment itself is
  // then dropped from the fact set: it is purely a qualifier, never its own expected fact, in either
  // style (the inline style never produces a standalone VSTESTCD fact to begin with).
  const testcdFacts = facts.filter((f) => f.value != null && TESTCD_RE.test(f.var || ''));
  for (const t of testcdFacts) {
    const domain = t.var.match(TESTCD_RE)[1];
    for (const f of facts) {
      if (f === t || f.ctx || f.special) continue;
      if ((f.var || '').startsWith(domain)) f.ctx = { [t.var]: t.value };
    }
  }
  facts = facts.filter((f) => !testcdFacts.includes(f));

  const seen = new Set();
  facts = facts.filter((f) => { const d = factDigest(f); if (seen.has(d)) return false; seen.add(d); return true; });

  return { facts, domains, notes, astBySourceId, freeText: ok.filter((p) => p.ast.type === 'freeText'), parseErrors };
}

// Groups a flat annotation list by resolved (parent) anchor. Used by mapping.js and conventions.js.
export function groupByResolvedAnchor(annotations) {
  const groups = {};
  for (const a of annotations) (groups[parentAnchor(a.anchorId)] ||= []).push(a);
  return groups;
}
