// CRF JSON -> HTML string. Pure functions (no DOM access) so the validator can run them in Node.
// One generic renderer for all forms; every anchorable element gets data-anchor-id (brief 5.2).

const HEADER_LABELS = {
  SUBJECT_ID: 'Subject ID',
  SITE_NO: 'Site No.',
  VISIT: 'Visit / Cycle',
  VISIT_DATE: 'Visit Date',
};

export function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

const anchor = (id) => (id ? ` data-anchor-id="${esc(id)}"` : '');

// ---------- inputs ----------

function cells(n) {
  return '<i class="dc"></i>'.repeat(n);
}

function dateInput(format) {
  const groups = format.split('-').map((seg) => cells({ DD: 2, MMM: 3, YYYY: 4 }[seg]));
  return `<span class="dt" title="${esc(format)}">${groups.join('<span class="dt__sep">-</span>')}</span>`;
}

function optionsHtml(input) {
  const box = input.kind === 'checkboxGroup' ? 'cb cb--square' : 'cb';
  return `<span class="opts">${input.options
    .map((o) => `<span class="opt"${anchor(o.anchorId)}><i class="${box}"></i><span>${esc(o.text)}</span></span>`)
    .join('')}</span>`;
}

function inputHtml(input) {
  switch (input.kind) {
    case 'text':
      return '<span class="blank blank--long"></span>';
    case 'number':
      return '<span class="blank"></span>';
    case 'date':
      return dateInput(input.format);
    case 'time':
      return `<span class="dt" title="HH:MM">${cells(2)}<span class="dt__sep">:</span>${cells(2)}</span>`;
    case 'derived':
      return `<div class="derived">${esc(input.text)}</div>`;
    case 'checkbox':
      return '<span class="opt"><i class="cb cb--square"></i></span>';
    case 'notDone':
      return `<span class="opt"><i class="cb cb--square"></i><span>${esc(input.text)}</span></span>`;
    case 'radio':
    case 'checkboxGroup':
    case 'unitSelect':
      return optionsHtml(input);
    default:
      throw new Error(`Unknown input kind: ${input.kind}`);
  }
}

// ---------- sections ----------

function fieldTable(section) {
  const rows = section.rows
    .map((r) => {
      if (r.input.kind === 'sectionLabel') {
        return `<tr class="is-section"${anchor(r.anchorId)}><th colspan="2" scope="colgroup">${esc(r.label)}</th></tr>`;
      }
      const cls = r.optionOf ? ' class="is-option-row"' : '';
      return `<tr${cls}${anchor(r.anchorId)}><th scope="row">${esc(r.label)}</th><td>${inputHtml(r.input)}</td></tr>`;
    })
    .join('');
  return `<table class="crf-fields"><tbody>${rows}</tbody></table>`;
}

function logTable(section) {
  const n = section.columns.length;
  const size = n > 12 ? ' crf-log--xwide' : n > 8 ? ' crf-log--wide' : '';
  const head = section.columns.map((c) => `<th scope="col"${anchor(c.anchorId)}>${esc(c.header)}</th>`).join('');
  const blanks = '<td></td>'.repeat(n);
  const body = Array.from({ length: section.rows }, (_, i) => `<tr><td class="n">${i + 1}</td>${blanks}</tr>`).join('');
  const note = section.instruction ? `<p class="crf-note">${esc(section.instruction)}</p>` : '';
  return `${note}<table class="crf-log${size}"><thead><tr><th class="n" scope="col">#</th>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

function codeKey(section) {
  const items = section.entries.map((e) => `<p><b>${esc(e.column)}:</b> ${esc(e.text)}</p>`).join('');
  return `<div class="crf-codes"><p class="crf-codes__title">Enter the code from the key below:</p>${items}</div>`;
}

const SECTIONS = { fieldTable, logTable, codeKey };

// ---------- pages ----------

function headerBand(formId, items) {
  const cellsHtml = items
    .map((k) => `<td${anchor(`${formId}_HDR_${k}`)}><b>${esc(HEADER_LABELS[k])}</b><em>System-populated</em></td>`)
    .join('');
  return `<table class="crf-band"><tbody><tr>${cellsHtml}</tr></tbody></table>`;
}

// chrome = { header, footer, total } running header/footer text from cover.json (optional).
export function renderForm(form, chrome = {}) {
  const running = (cls, left, right) =>
    left ? `<div class="crf-running ${cls}"><span>${esc(left)}</span><span>${esc(right || '')}</span></div>` : '';
  const body = form.sections
    .map((s) => {
      const fn = SECTIONS[s.type];
      if (!fn) throw new Error(`Unknown section type: ${s.type}`);
      return fn(s);
    })
    .join('');
  return `<article class="page" id="page-${form.formId}" data-form-id="${form.formId}"${anchor(`${form.formId}_PAGE`)}>
  <div class="page__gutter page__gutter--left" aria-hidden="true"></div>
  <div class="page__content crf">
    ${running('crf-running--head', chrome.header, '')}
    <h1 class="crf-title">${form.number}. ${esc(form.title)}</h1>
    ${headerBand(form.formId, form.header)}
    <p class="crf-instructions">${esc(form.instructions)}</p>
    ${body}
    ${running('crf-running--foot', chrome.footer, chrome.total ? `Form ${form.number} of ${chrome.total}` : '')}
  </div>
  <div class="page__gutter page__gutter--right" aria-hidden="true"></div>
</article>`;
}

const plainPage = (id, inner) =>
  `<article class="page page--plain" id="page-${id}"><div class="page__content crf">${inner}</div></article>`;

export function renderCover(cover) {
  const info = cover.info.map((r) => `<tr><th scope="row">${esc(r.label)}</th><td>${esc(r.value)}</td></tr>`).join('');
  const list = cover.guidelines.map((g) => `<li>${esc(g)}</li>`).join('');
  return plainPage(
    'cover',
    `<p class="crf-cover__kicker">${esc(cover.heading)}</p>
    <h1 class="crf-cover__title">${esc(cover.title)}</h1>
    <p class="crf-instructions">${esc(cover.subtitle)}</p>
    <table class="crf-fields crf-fields--info"><tbody>${info}</tbody></table>
    <h2 class="crf-h2">${esc(cover.guidelinesTitle)}</h2>
    <ul class="crf-list">${list}</ul>`
  );
}

export function renderSchedule(schedule) {
  const head = schedule.visits.map((v) => `<th scope="col">${esc(v.label)}</th>`).join('');
  const rows = schedule.forms
    .map((f) => {
      const dots = schedule.visits.map((v) => `<td>${f.visits.includes(v.id) ? '&#9679;' : ''}</td>`).join('');
      const badge = f.isNew ? ' <span class="crf-new">(NEW)</span>' : '';
      return `<tr class="${f.isNew ? 'is-new' : ''}"><th scope="row">${f.form}. ${esc(f.title)}${badge}</th>${dots}</tr>`;
    })
    .join('');
  return plainPage(
    'schedule',
    `<h1 class="crf-title">Schedule of Forms by Visit</h1>
    <table class="crf-schedule"><thead><tr><th scope="col">Form</th>${head}</tr></thead><tbody>${rows}</tbody></table>
    <p class="crf-instructions">${esc(schedule.note)}</p>`
  );
}

export function renderAppendix(key, appendix) {
  const head = appendix.columns.map((c) => `<th scope="col">${esc(c)}</th>`).join('');
  const rows = appendix.rows.map((r) => `<tr>${r.map((c, i) => (i === 0 ? `<th scope="row">${esc(c)}</th>` : `<td>${esc(c)}</td>`)).join('')}</tr>`).join('');
  const intro = appendix.intro ? `<p class="crf-instructions">${esc(appendix.intro)}</p>` : '';
  return plainPage(
    `appendix-${key.toLowerCase()}`,
    `<h1 class="crf-title">${esc(appendix.title)}</h1>${intro}<table class="crf-log crf-log--text"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`
  );
}
