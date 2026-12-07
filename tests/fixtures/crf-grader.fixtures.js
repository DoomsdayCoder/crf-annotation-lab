// Shared fixtures for the grader (parser -> canonical -> mapping/conventions/layout -> grade()).
// Used by both tests/grader.test.html (browser, per the brief) and tests/run-grader-tests.mjs (the
// Node runner used to verify this in a terminal, since browser automation isn't run without being
// asked — see CLAUDE.md). Fixtures are DOM-free: grade() is a pure function, so a "geometry" object
// is just plain data, not a measurement off a real page.
import { grade } from '@/lib/crf-grading/grader/index.js';

const DEFAULT_STYLE = { fill: '191,255,255', bold: false, border: 'solid', fontSize: 12, textColor: '0,0,0' };
const STUB_GEOMETRY = { page: { w: 0, h: 0, contentBox: {} }, anchors: {}, textRects: [] };

let seq = 0;
function ann({ anchorId, kind, text, style, anchorMethod, rect }) {
  seq += 1;
  return {
    id: `f_${seq}`, formId: 'X', kind, text, anchorId,
    anchorMethod: anchorMethod || (kind === 'domain' ? 'page' : 'leader'),
    rect: rect || { x: 10, y: 10 + seq * 22, w: 100, h: 20 },
    style: { ...DEFAULT_STYLE, ...style },
  };
}

function has(list, pred) { return list.some(pred); }
function findingIds(report) { return [...report.conventions, ...report.layout].map((f) => f.id); }
function ok(cond, msg) { return { ok: !!cond, msg }; }

// ---- full, correct annotation sets for the three pilot forms (the "Done when: 100%" criterion) ----

const DM = '191,255,255';
const DS = '255,255,150';
const SV = '150,255,150';

const domain = (code, label, fill) => ann({ anchorId: null, kind: 'domain', text: `${code} (${label})`, style: { bold: true, fill } });

function form1Perfect() {
  const d = (code, label, fill) => ({ ...domain(code, label, fill), anchorId: 'F01_PAGE' });
  return [
    d('DM', 'Demographics', DM), d('DS', 'Disposition', DS),
    ann({ anchorId: 'F01_HDR_SUBJECT_ID', kind: 'variable', text: 'SUBJID', style: { fill: DM } }),
    ann({ anchorId: 'F01_HDR_SITE_NO', kind: 'variable', text: 'SITEID', style: { fill: DM } }),
    ann({ anchorId: 'F01_HDR_VISIT', kind: 'variable', text: 'VISIT', style: { fill: DM } }),
    ann({ anchorId: 'F01_HDR_VISIT_DATE', kind: 'variable', text: 'SVSTDTC', style: { fill: SV } }),
    ann({ anchorId: 'F01_SCREENING_ID', kind: 'variable', text: '[NOT SUBMITTED]' }),
    ann({ anchorId: 'F01_COUNTRY', kind: 'variable', text: 'COUNTRY', style: { fill: DM } }),
    ann({ anchorId: 'F01_ICF_SIGNED', kind: 'variable', text: 'DSTERM / DSDECOD = INFORMED CONSENT OBTAINED', style: { fill: DS } }),
    ann({ anchorId: 'F01_ICF_SIGNED', kind: 'variable', text: 'DSCAT = PROTOCOL MILESTONE', style: { fill: DS } }),
    ann({ anchorId: 'F01_ICF_DATE', kind: 'variable', text: 'DSSTDTC' }),
    ann({ anchorId: 'F01_ICF_DATE', kind: 'variable', text: 'RFICDTC' }),
  ];
}

function form3Perfect() {
  const d = (code, label, fill) => ({ ...domain(code, label, fill), anchorId: 'F03_PAGE' });
  return [
    d('DM', 'Demographics', DM),
    ann({ anchorId: 'F03_HDR_SUBJECT_ID', kind: 'variable', text: 'SUBJID', style: { fill: DM } }),
    ann({ anchorId: 'F03_HDR_SITE_NO', kind: 'variable', text: 'SITEID', style: { fill: DM } }),
    ann({ anchorId: 'F03_HDR_VISIT', kind: 'variable', text: 'VISIT', style: { fill: DM } }),
    ann({ anchorId: 'F03_HDR_VISIT_DATE', kind: 'variable', text: '[NOT SUBMITTED]', style: { fill: SV } }),
    ann({ anchorId: 'F03_BIRTH_MONTH_YEAR', kind: 'variable', text: 'BRTHDTC', style: { fill: DM } }),
    ann({ anchorId: 'F03_AGE_AT_CONSENT', kind: 'variable', text: 'AGE / AGEU', style: { fill: DM, border: 'dashed' } }),
    ann({ anchorId: 'F03_AGE_GROUP', kind: 'variable', text: '[NOT SUBMITTED]' }),
    ann({ anchorId: 'F03_SEX', kind: 'variable', text: 'SEX', style: { fill: DM } }),
    ann({ anchorId: 'F03_ETHNICITY', kind: 'variable', text: 'ETHNIC', style: { fill: DM } }),
    // anchored to the Asian option: resolves to the F03_RACE parent anchor (section 5.2 resolution).
    ann({ anchorId: 'F03_RACE__ASIAN', kind: 'variable', text: 'RACE', style: { fill: DM } }),
    ann({ anchorId: 'F03_RACE', kind: 'note', text: 'If multiple selected, RACE = MULTIPLE; individual races in SUPPDM', style: { border: 'dashed' } }),
    ann({ anchorId: 'F03_RACE_OTHER_SPECIFY', kind: 'variable', text: 'RACEOTH in SUPPDM', style: { fill: DM } }),
  ];
}

function form8Perfect() {
  const VS = '255,190,155'; // palette[3]: distinct from DM and SV, both also used on this page's header
  const d = (code, label, fill) => ({ ...domain(code, label, fill), anchorId: 'F08_PAGE' });
  return [
    d('VS', 'Vital Signs', VS),
    ann({ anchorId: 'F08_HDR_SUBJECT_ID', kind: 'variable', text: 'SUBJID', style: { fill: DM } }),
    ann({ anchorId: 'F08_HDR_SITE_NO', kind: 'variable', text: 'SITEID', style: { fill: DM } }),
    ann({ anchorId: 'F08_HDR_VISIT', kind: 'variable', text: 'VISIT', style: { fill: DM } }),
    ann({ anchorId: 'F08_HDR_VISIT_DATE', kind: 'variable', text: '[NOT SUBMITTED]', style: { fill: SV } }),
    ann({ anchorId: 'F08_TIMEPOINT', kind: 'variable', text: 'VISIT', style: { fill: VS } }),
    ann({ anchorId: 'F08_NOT_DONE', kind: 'variable', text: 'VSSTAT = NOT DONE when VSTESTCD = VSALL', style: { fill: VS } }),
    ann({ anchorId: 'F08_DATE_PERFORMED', kind: 'variable', text: 'VSDTC', style: { fill: VS } }),
    // F08_TIME left blank on purpose: it is `optional` in the key (VSDTC is already captured above).
    ann({ anchorId: 'F08_SYSTOLIC_BP', kind: 'variable', text: 'VSORRES / VSORRESU when VSTESTCD = SYSBP', style: { fill: VS } }),
    ann({ anchorId: 'F08_DIASTOLIC_BP', kind: 'variable', text: 'VSTESTCD = DIABP', style: { fill: VS } }),
    ann({ anchorId: 'F08_DIASTOLIC_BP', kind: 'variable', text: 'VSORRES', style: { fill: VS } }),
    ann({ anchorId: 'F08_DIASTOLIC_BP', kind: 'variable', text: 'VSORRESU', style: { fill: VS } }),
    ann({ anchorId: 'F08_HEART_RATE', kind: 'variable', text: 'VSORRES / VSORRESU when VSTESTCD = HR', style: { fill: VS } }),
    ann({ anchorId: 'F08_TEMPERATURE', kind: 'variable', text: 'VSORRES when VSTESTCD = TEMP', style: { fill: VS } }),
    ann({ anchorId: 'F08_TEMPERATURE_UNIT', kind: 'variable', text: 'VSORRESU when VSTESTCD = TEMP', style: { fill: VS } }),
    ann({ anchorId: 'F08_RESP_RATE', kind: 'variable', text: 'VSORRES when VSTESTCD = RESP', style: { fill: VS } }),
  ];
}

function toSnapshot(formId, anns, geometry) {
  return { formId, annotations: anns.map((a) => ({ ...a, formId })), geometry: geometry || STUB_GEOMETRY };
}

export function buildFixtures(key, rules) {
  const fixtures = [];
  const add = (name, formId, anns, check, geometry) => fixtures.push({ name, formId, anns, geometry, check });

  add('Form 1 perfect annotation scores 100%', 'F01', form1Perfect(), (r) => [ok(r.score.overall === 100, `expected 100, got ${r.score.overall}`)]);
  add('Form 3 perfect annotation scores 100%', 'F03', form3Perfect(), (r) => [ok(r.score.overall === 100, `expected 100, got ${r.score.overall}`)]);
  add('Form 8 perfect annotation scores 100%', 'F08', form8Perfect(), (r) => [ok(r.score.overall === 100, `expected 100, got ${r.score.overall}`)]);

  add('Findings inline style parses and matches the key', 'F08', [
    ann({ anchorId: 'F08_SYSTOLIC_BP', kind: 'variable', text: 'VSORRES / VSORRESU when VSTESTCD = SYSBP' }),
  ], (r) => {
    const m = r.mapping.find((x) => x.anchorId === 'F08_SYSTOLIC_BP');
    return [ok(m?.result === 'correct', `inline style: expected correct, got ${m?.result}`)];
  });
  add('Findings split style (context propagates across boxes) matches the same key entry', 'F08', [
    ann({ anchorId: 'F08_SYSTOLIC_BP', kind: 'variable', text: 'VSTESTCD = SYSBP' }),
    ann({ anchorId: 'F08_SYSTOLIC_BP', kind: 'variable', text: 'VSORRES' }),
    ann({ anchorId: 'F08_SYSTOLIC_BP', kind: 'variable', text: 'VSORRESU' }),
  ], (r) => {
    const m = r.mapping.find((x) => x.anchorId === 'F08_SYSTOLIC_BP');
    return [ok(m?.result === 'correct', `split style: expected correct, got ${m?.result}`)];
  });

  add('Option anchor resolves to its parent field anchor', 'F03', [
    ann({ anchorId: 'F03_RACE__ASIAN', kind: 'variable', text: 'RACE' }),
  ], (r) => {
    const m = r.mapping.find((x) => x.anchorId === 'F03_RACE');
    const stray = r.mapping.find((x) => x.anchorId === 'F03_RACE__ASIAN');
    return [ok(m?.result === 'correct', `expected F03_RACE correct via option resolution, got ${m?.result}`), ok(!stray, 'the option id should not appear as its own result')];
  });

  // ---- L2 rules: one pass, one fail each ----
  const domainPair = (text, style) => [
    ann({ anchorId: 'F01_PAGE', kind: 'domain', text: 'DM (Demographics)', style: { bold: true } }),
    ann({ anchorId: 'F01_PAGE', kind: 'domain', text, style }),
  ];

  add('R-DOM-01 pass: every used domain has a label', 'F01', [
    ann({ anchorId: 'F01_PAGE', kind: 'domain', text: 'DM (Demographics)', style: { bold: true } }),
    ann({ anchorId: 'F01_PAGE', kind: 'domain', text: 'DS (Disposition)', style: { bold: true } }),
  ], (r) => [ok(!findingIds(r).includes('R-DOM-01'), 'R-DOM-01 should not fire')]);
  add('R-DOM-01 fail: DS is missing its label', 'F01', [
    ann({ anchorId: 'F01_PAGE', kind: 'domain', text: 'DM (Demographics)', style: { bold: true } }),
  ], (r) => [ok(findingIds(r).includes('R-DOM-01'), 'R-DOM-01 should fire for the missing DS label')]);

  add('R-DOM-02 pass: bold black domain label', 'F01', domainPair('DS (Disposition)', { bold: true }), (r) => [ok(!findingIds(r).includes('R-DOM-02'), 'R-DOM-02 should not fire')]);
  add('R-DOM-02 fail: domain label not bold', 'F01', domainPair('DS (Disposition)', { bold: false }), (r) => [ok(findingIds(r).includes('R-DOM-02'), 'R-DOM-02 should fire')]);

  add('R-DOM-03 pass: DS is a real domain', 'F01', domainPair('DS (Disposition)', { bold: true }), (r) => [ok(!findingIds(r).includes('R-DOM-03'), 'R-DOM-03 should not fire')]);
  add('R-DOM-03 fail: SUPPDM is not a domain label', 'F01', domainPair('SUPPDM (Supplemental Demographics)', { bold: true }), (r) => [ok(findingIds(r).includes('R-DOM-03'), 'R-DOM-03 should fire for a SUPP-- label')]);

  add('R-VAR-01 pass: variable text not bold', 'F03', [ann({ anchorId: 'F03_SEX', kind: 'variable', text: 'SEX', style: { bold: false } })], (r) => [ok(!findingIds(r).includes('R-VAR-01'), 'R-VAR-01 should not fire')]);
  add('R-VAR-01 fail: variable text is bold', 'F03', [ann({ anchorId: 'F03_SEX', kind: 'variable', text: 'SEX', style: { bold: true } })], (r) => [ok(findingIds(r).includes('R-VAR-01'), 'R-VAR-01 should fire')]);

  add('R-VAR-02 pass: variable typed in capitals', 'F03', [ann({ anchorId: 'F03_SEX', kind: 'variable', text: 'SEX' })], (r) => [ok(!findingIds(r).includes('R-VAR-02'), 'R-VAR-02 should not fire')]);
  add('R-VAR-02 fail: variable typed in lowercase', 'F03', [ann({ anchorId: 'F03_SEX', kind: 'variable', text: 'sex' })], (r) => [ok(findingIds(r).includes('R-VAR-02'), 'R-VAR-02 should fire')]);

  add('R-SEP-01 pass: " / " separates two variables', 'F03', [ann({ anchorId: 'F03_AGE_AT_CONSENT', kind: 'variable', text: 'AGE / AGEU' })], (r) => [ok(!findingIds(r).includes('R-SEP-01'), 'R-SEP-01 should not fire')]);
  add('R-SEP-01 fail: comma instead of " / "', 'F03', [ann({ anchorId: 'F03_AGE_AT_CONSENT', kind: 'variable', text: 'AGE, AGEU' })], (r) => [ok(findingIds(r).includes('R-SEP-01'), 'R-SEP-01 should fire')]);

  add('R-QUOTE-01 pass: value without quotes', 'F08', [ann({ anchorId: 'F08_NOT_DONE', kind: 'variable', text: 'VSSTAT = NOT DONE when VSTESTCD = VSALL' })], (r) => [ok(!findingIds(r).includes('R-QUOTE-01'), 'R-QUOTE-01 should not fire')]);
  add('R-QUOTE-01 fail: quoted value', 'F08', [ann({ anchorId: 'F08_NOT_DONE', kind: 'variable', text: 'VSSTAT = "NOT DONE" when VSTESTCD = VSALL' })], (r) => [ok(findingIds(r).includes('R-QUOTE-01'), 'R-QUOTE-01 should fire')]);

  add('R-NS-01 pass: exact [NOT SUBMITTED]', 'F01', [ann({ anchorId: 'F01_SCREENING_ID', kind: 'variable', text: '[NOT SUBMITTED]' })], (r) => [ok(!findingIds(r).includes('R-NS-01'), 'R-NS-01 should not fire')]);
  add('R-NS-01 fail: missing brackets', 'F01', [ann({ anchorId: 'F01_SCREENING_ID', kind: 'variable', text: 'NOT SUBMITTED' })], (r) => [ok(findingIds(r).includes('R-NS-01'), 'R-NS-01 should fire')]);

  add('R-DASH-01 pass: derived item uses a dashed border', 'F03', [ann({ anchorId: 'F03_AGE_AT_CONSENT', kind: 'variable', text: 'AGE / AGEU', style: { border: 'dashed' } })], (r) => [ok(!findingIds(r).includes('R-DASH-01'), 'R-DASH-01 should not fire')]);
  add('R-DASH-01 fail: derived item uses a solid border', 'F03', [ann({ anchorId: 'F03_AGE_AT_CONSENT', kind: 'variable', text: 'AGE / AGEU', style: { border: 'solid' } })], (r) => [ok(findingIds(r).includes('R-DASH-01'), 'R-DASH-01 should fire')]);

  add('R-XDOM-01 pass: one domain per box', 'F01', [ann({ anchorId: 'F01_ICF_DATE', kind: 'variable', text: 'DSSTDTC' }), ann({ anchorId: 'F01_ICF_DATE', kind: 'variable', text: 'RFICDTC' })], (r) => [ok(!findingIds(r).includes('R-XDOM-01'), 'R-XDOM-01 should not fire')]);
  add('R-XDOM-01 fail: DS and DM combined in one box', 'F01', [ann({ anchorId: 'F01_ICF_DATE', kind: 'variable', text: 'DSSTDTC / RFICDTC' })], (r) => [ok(findingIds(r).includes('R-XDOM-01'), 'R-XDOM-01 should fire')]);

  add('R-FONT-01 pass: 12pt', 'F03', [ann({ anchorId: 'F03_SEX', kind: 'variable', text: 'SEX', style: { fontSize: 12 } })], (r) => [ok(!findingIds(r).includes('R-FONT-01'), 'R-FONT-01 should not fire')]);
  add('R-FONT-01 fail: 9pt', 'F03', [ann({ anchorId: 'F03_SEX', kind: 'variable', text: 'SEX', style: { fontSize: 9 } })], (r) => [ok(findingIds(r).includes('R-FONT-01'), 'R-FONT-01 should fire')]);

  add('R-COL-01 pass: one fill for domain DM on the page', 'F03', [
    ann({ anchorId: 'F03_SEX', kind: 'variable', text: 'SEX', style: { fill: DM } }),
    ann({ anchorId: 'F03_ETHNICITY', kind: 'variable', text: 'ETHNIC', style: { fill: DM } }),
  ], (r) => [ok(!findingIds(r).includes('R-COL-01'), 'R-COL-01 should not fire')]);
  add('R-COL-01 fail: domain DM uses two different fills', 'F03', [
    ann({ anchorId: 'F03_SEX', kind: 'variable', text: 'SEX', style: { fill: DM } }),
    ann({ anchorId: 'F03_ETHNICITY', kind: 'variable', text: 'ETHNIC', style: { fill: DS } }),
  ], (r) => [ok(findingIds(r).includes('R-COL-01'), 'R-COL-01 should fire')]);

  add('R-COL-02 pass: fill is in the recommended palette', 'F03', [ann({ anchorId: 'F03_SEX', kind: 'variable', text: 'SEX', style: { fill: DM } })], (r) => [ok(!findingIds(r).includes('R-COL-02'), 'R-COL-02 should not fire')]);
  add('R-COL-02 fail: fill is outside the palette', 'F03', [ann({ anchorId: 'F03_SEX', kind: 'variable', text: 'SEX', style: { fill: '10,10,10' } })], (r) => [ok(findingIds(r).includes('R-COL-02'), 'R-COL-02 should fire')]);

  add('R-NOTE-01 pass: note has a dashed border', 'F03', [ann({ anchorId: 'F03_RACE', kind: 'note', text: 'See MULTIPLE / SUPPDM guidance', style: { border: 'dashed' } })], (r) => [ok(!findingIds(r).includes('R-NOTE-01'), 'R-NOTE-01 should not fire')]);
  add('R-NOTE-01 fail: note has a solid border', 'F03', [ann({ anchorId: 'F03_RACE', kind: 'note', text: 'See MULTIPLE / SUPPDM guidance', style: { border: 'solid' } })], (r) => [ok(findingIds(r).includes('R-NOTE-01'), 'R-NOTE-01 should fire')]);

  add('R-ADMIN-01 pass: extra annotation is a known SDTM variable', 'F03', [ann({ anchorId: 'F03_RACE_OTHER_SPECIFY_2', kind: 'variable', text: 'SEX' })], (r) => [ok(!findingIds(r).includes('R-ADMIN-01'), 'R-ADMIN-01 should not fire for a known variable placed on the wrong anchor')]);
  add('R-ADMIN-01 fail: extra annotation is not an SDTM variable in the key', 'F03', [ann({ anchorId: 'F03_RACE_OTHER_SPECIFY_2', kind: 'variable', text: 'NOTAVAR' })], (r) => [ok(findingIds(r).includes('R-ADMIN-01'), 'R-ADMIN-01 should fire')]);

  // R-WHEN-01 / R-SUPP-01 / R-RELREC-01: enforced structurally by the parser (msg-rules.json says so);
  // the "fail" case is the corresponding parse error.
  add('R-WHEN-01 pass: well-formed when-clause', 'F08', [ann({ anchorId: 'F08_NOT_DONE', kind: 'variable', text: 'VSSTAT = NOT DONE when VSTESTCD = VSALL' })], (r) => [ok(r.parseErrors.length === 0, 'a well-formed when-clause should not parse-error')]);
  add('R-WHEN-01 fail: malformed when-clause is a parse error', 'F08', [ann({ anchorId: 'F08_NOT_DONE', kind: 'variable', text: 'VSSTAT = NOT DONE when VSTESTCD' })], (r) => [ok(r.parseErrors.length === 1, `expected 1 parse error, got ${r.parseErrors.length}`)]);

  add('R-SUPP-01 pass: "QNAM in SUPPxx"', 'F03', [ann({ anchorId: 'F03_RACE_OTHER_SPECIFY', kind: 'variable', text: 'RACEOTH in SUPPDM' })], (r) => [ok(r.parseErrors.length === 0, 'a well-formed supplemental qualifier should not parse-error')]);
  add('R-SUPP-01 fail: dot notation is a parse error', 'F03', [ann({ anchorId: 'F03_RACE_OTHER_SPECIFY', kind: 'variable', text: 'SUPPDM.RACEOTH' })], (r) => [ok(r.parseErrors.length === 1, `expected 1 parse error, got ${r.parseErrors.length}`)]);

  add('R-RELREC-01 pass: well-formed RELREC', 'F08', [ann({ anchorId: 'F08_RESP_RATE', kind: 'variable', text: 'RELREC when DDLNKID = AELNKID' })], (r) => [ok(r.parseErrors.length === 0, 'a well-formed RELREC should not parse-error')]);
  add('R-RELREC-01 fail: malformed RELREC is a parse error', 'F08', [ann({ anchorId: 'F08_RESP_RATE', kind: 'variable', text: 'RELREC DDLNKID = AELNKID' })], (r) => [ok(r.parseErrors.length === 1, `expected 1 parse error, got ${r.parseErrors.length}`)]);

  // ---- other parse-error cases ----
  add('Parse error: invalid variable token', 'F03', [ann({ anchorId: 'F03_SEX', kind: 'variable', text: 'SEXXXXXXXXX' })], (r) => [ok(r.parseErrors.length === 1 && /valid variable name/.test(r.parseErrors[0].error), 'an over-long token should be a parse error naming the bad token')]);
  add('Parse error: one bad token among good ones', 'F03', [ann({ anchorId: 'F03_AGE_AT_CONSENT', kind: 'variable', text: 'AGE / 1AGEU' })], (r) => [ok(r.parseErrors.length === 1, `expected 1 parse error, got ${r.parseErrors.length}`)]);
  add('Free text on a note is not a parse error', 'F03', [ann({ anchorId: 'F03_RACE', kind: 'note', text: 'This is a plain-language note for the reviewer.' })], (r) => [ok(r.parseErrors.length === 0, 'free text should parse as freeText, not error')]);

  // ---- L3 layout: needs synthetic geometry (still DOM-free — plain rects, not a live measurement) ----
  const l3Geometry = {
    page: { w: 1000, h: 1000, contentBox: { x: 0, y: 0, w: 1000, h: 1000 } },
    anchors: { F03_SEX: { x: 100, y: 100, w: 300, h: 20 } },
    textRects: [{ x: 100, y: 100, w: 60, h: 14 }],
  };
  add('L-OVER-01 pass: annotation does not cover CRF text', 'F03', [ann({ anchorId: 'F03_SEX', kind: 'variable', text: 'SEX', rect: { x: 500, y: 500, w: 80, h: 20 } })], (r) => [ok(!findingIds(r).includes('L-OVER-01'), 'L-OVER-01 should not fire')], l3Geometry);
  add('L-OVER-01 fail: annotation covers CRF text', 'F03', [ann({ anchorId: 'F03_SEX', kind: 'variable', text: 'SEX', rect: { x: 100, y: 100, w: 80, h: 20 } })], (r) => [ok(findingIds(r).includes('L-OVER-01'), 'L-OVER-01 should fire')], l3Geometry);

  add('L-NEAR-01 pass: nearest-anchored and close to the anchor', 'F03', [ann({ anchorId: 'F03_SEX', kind: 'variable', text: 'SEX', anchorMethod: 'nearest', rect: { x: 420, y: 100, w: 80, h: 20 } })], (r) => [ok(!findingIds(r).includes('L-NEAR-01'), 'L-NEAR-01 should not fire')], l3Geometry);
  add('L-NEAR-01 fail: nearest-anchored and far from the anchor', 'F03', [ann({ anchorId: 'F03_SEX', kind: 'variable', text: 'SEX', anchorMethod: 'nearest', rect: { x: 800, y: 800, w: 80, h: 20 } })], (r) => [ok(findingIds(r).includes('L-NEAR-01'), 'L-NEAR-01 should fire')], l3Geometry);
  add('L-NEAR-01 exempt: leader-anchored and far from the anchor', 'F03', [ann({ anchorId: 'F03_SEX', kind: 'variable', text: 'SEX', anchorMethod: 'leader', rect: { x: 800, y: 800, w: 80, h: 20 } })], (r) => [ok(!findingIds(r).includes('L-NEAR-01'), 'L-NEAR-01 should not fire for a leader-anchored annotation')], l3Geometry);

  add('L-OVL-01 pass: annotations do not overlap', 'F03', [
    ann({ anchorId: 'F03_SEX', kind: 'variable', text: 'SEX', rect: { x: 10, y: 10, w: 60, h: 20 } }),
    ann({ anchorId: 'F03_ETHNICITY', kind: 'variable', text: 'ETHNIC', rect: { x: 200, y: 200, w: 60, h: 20 } }),
  ], (r) => [ok(!findingIds(r).includes('L-OVL-01'), 'L-OVL-01 should not fire')], l3Geometry);
  add('L-OVL-01 fail: two annotations overlap', 'F03', [
    ann({ anchorId: 'F03_SEX', kind: 'variable', text: 'SEX', rect: { x: 10, y: 10, w: 60, h: 20 } }),
    ann({ anchorId: 'F03_ETHNICITY', kind: 'variable', text: 'ETHNIC', rect: { x: 30, y: 15, w: 60, h: 20 } }),
  ], (r) => [ok(findingIds(r).includes('L-OVL-01'), 'L-OVL-01 should fire')], l3Geometry);

  add('L-BOUNDS-01 pass: annotation stays on the page', 'F03', [ann({ anchorId: 'F03_SEX', kind: 'variable', text: 'SEX', rect: { x: 10, y: 10, w: 60, h: 20 } })], (r) => [ok(!findingIds(r).includes('L-BOUNDS-01'), 'L-BOUNDS-01 should not fire')], l3Geometry);
  add('L-BOUNDS-01 fail: annotation runs off the page', 'F03', [ann({ anchorId: 'F03_SEX', kind: 'variable', text: 'SEX', rect: { x: 970, y: 10, w: 60, h: 20 } })], (r) => [ok(findingIds(r).includes('L-BOUNDS-01'), 'L-BOUNDS-01 should fire')], l3Geometry);

  return fixtures.map((f) => ({ ...f, snapshot: toSnapshot(f.formId, f.anns, f.geometry) }));
}

export function runFixtures(key, rules) {
  const fixtures = buildFixtures(key, rules);
  return fixtures.map((f) => {
    const report = grade(f.snapshot, key, rules);
    const asserts = f.check(report);
    return { name: f.name, pass: asserts.every((a) => a.ok), asserts, report };
  });
}
