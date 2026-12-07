// Annotation text -> AST (brief section 6.1). Pure, no DOM access: grade() must stay a pure function.
//
// Normalisation: trim, collapse whitespace, uppercase variable/dataset tokens, normalise spacing
// around "=" and "/", strip matching quotes around explicit values (recording that quotes were used,
// for the soft rule R-QUOTE-01). Raw (pre-uppercase) tokens are kept alongside the parsed ones so
// R-VAR-02 ("variable and dataset names in capitals") can check the learner's own casing.
//
// A variable token is /^[A-Z][A-Z0-9]{1,7}$/. Text that looks like an attempted variable annotation
// but fails that check is a parse error, shown to the learner — never a silent fallback to free text.

const VAR_RE = /^[A-Z][A-Z0-9]{1,7}$/;
const SEP_SPLIT_RE = /\s*\/\s*|\s*,\s*|\s*;\s*|\s*&\s*|\s+and\s+/i;
const TOKEN_ATTEMPT_RE = /^[A-Za-z][A-Za-z0-9]{0,10}$/;

function stripQuotes(s) {
  const m = s.match(/^"(.*)"$|^'(.*)'$/);
  return m ? { value: m[1] ?? m[2], quoted: true } : { value: s, quoted: false };
}

function splitVars(text) {
  const tokens = text.split(SEP_SPLIT_RE).map((t) => t.trim()).filter(Boolean);
  const properSeparator = tokens.length < 2 || text.split(' / ').length === tokens.length;
  return { tokens, properSeparator };
}

export function parseAnnotationText(input) {
  const raw = String(input ?? '');
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, raw, error: 'Empty annotation.' };
  const norm = trimmed.replace(/\s+/g, ' ');

  if (/^\[\s*not\s+submitted\s*\]$/i.test(norm)) return { ok: true, raw, type: 'notSubmitted' };

  if (/^RELREC\b/i.test(norm)) {
    const m = norm.match(/^RELREC\s+when\s+(\S+)\s*=\s*(\S+)$/i);
    if (!m) return { ok: false, raw, error: 'RELREC annotations must be written as "RELREC when <var> = <var>".' };
    const [left, right] = [m[1].toUpperCase(), m[2].toUpperCase()];
    const bad = !VAR_RE.test(left) ? m[1] : !VAR_RE.test(right) ? m[2] : null;
    if (bad) return { ok: false, raw, error: `"${bad}" is not a valid variable name.` };
    return { ok: true, raw, type: 'relrec', left, right };
  }

  if (/^[A-Z0-9]+\.[A-Z0-9]+$/i.test(norm)) {
    return { ok: false, raw, error: `Use "QNAM in SUPPxx", not dataset.variable dot notation ("${norm}").` };
  }

  let m = norm.match(/^([^\s(]+)\s*\(([^()]+)\)$/);
  if (m && !/\s=\s/.test(norm) && !/\bwhen\b/i.test(norm)) {
    const codeRaw = m[1];
    const code = codeRaw.toUpperCase();
    if (!VAR_RE.test(code)) return { ok: false, raw, error: `"${codeRaw}" is not a valid domain code (2-8 letters/digits, starting with a letter).` };
    return { ok: true, raw, type: 'domain', code, codeRaw, label: m[2].trim() };
  }

  m = norm.match(/^(\S+)\s+in\s+(\S+)$/i);
  if (m) {
    const qnamRaw = m[1];
    const qnam = qnamRaw.toUpperCase();
    const suppRaw = m[2];
    const suppTok = suppRaw.toUpperCase();
    if (!suppTok.startsWith('SUPP')) return { ok: false, raw, error: `Expected "... in SUPPxx"; "${suppRaw}" does not start with SUPP.` };
    const domain = suppTok.slice(4);
    if (!VAR_RE.test(qnam) || !/^[A-Z]{2}$/.test(domain)) return { ok: false, raw, error: `"${raw}" is not a valid supplemental-qualifier annotation.` };
    return { ok: true, raw, type: 'supp', qnam, qnamRaw, domain, supp: `SUPP${domain}`, suppRaw };
  }

  let main = norm;
  let when = null;
  const whenSplit = norm.split(/\s+when\s+/i);
  if (whenSplit.length === 2) {
    main = whenSplit[0];
    const wm = whenSplit[1].match(/^(\S+)\s*=\s*(.+)$/);
    if (!wm) return { ok: false, raw, error: `Could not parse the "when" clause "${whenSplit[1]}"; expected VAR = VALUE.` };
    const wvarRaw = wm[1];
    const wvar = wvarRaw.toUpperCase();
    if (!VAR_RE.test(wvar)) return { ok: false, raw, error: `"${wvarRaw}" in the when-clause is not a valid variable name.` };
    const wv = stripQuotes(wm[2].trim());
    when = { var: wvar, varRaw: wvarRaw, value: wv.value.toUpperCase(), quoted: wv.quoted };
  } else if (whenSplit.length > 2) {
    return { ok: false, raw, error: 'More than one "when" clause is not supported.' };
  }

  const eq = main.indexOf('=');
  let varsPart = main;
  let value = null;
  let quoted = false;
  if (eq >= 0) {
    varsPart = main.slice(0, eq).trim();
    const v = stripQuotes(main.slice(eq + 1).trim());
    value = v.value.toUpperCase();
    quoted = v.quoted;
  }
  const { tokens, properSeparator } = splitVars(varsPart);
  if (!tokens.length) return { ok: false, raw, error: 'No variable name found.' };

  // A real separator (/, comma, ";", "&", "and") split the text into more than one token: this is
  // clearly an attempted variable list, however malformed, never free text — check every token
  // strictly. A single leftover "token" may still be a whole prose sentence (it can contain spaces,
  // since only the separators above split it), so that case gets the looser attempt heuristic below.
  const isAttempt = tokens.length > 1 || eq >= 0 || when || TOKEN_ATTEMPT_RE.test(tokens[0]);
  if (!isAttempt) return { ok: true, raw, type: 'freeText', text: trimmed };
  if (tokens.length > 6) return { ok: false, raw, error: `Too many variables in one annotation ("${raw}").` };
  const badRaw = tokens.find((t) => !VAR_RE.test(t.toUpperCase()));
  if (badRaw) return { ok: false, raw, error: `"${badRaw}" is not a valid variable name (2-8 capital letters/digits, starting with a letter).` };

  return {
    ok: true, raw, type: value !== null ? 'assign' : 'vars',
    vars: tokens.map((t) => t.toUpperCase()), varsRaw: tokens,
    value, quoted, when, properSeparator,
  };
}
