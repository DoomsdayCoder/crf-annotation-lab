// Annotation overlay for one CRF page: create / move / resize / edit / delete, leader-line anchoring
// and nearest-anchor inference. Positions are page coordinates (relative to .page), never viewport.
// Grading never looks at x/y; the anchor link is what counts.
import { measureAnchors } from '../crf/geometry.js';
import { center, clamp, inferAnchor, nearestPointInRect } from './anchoring.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const MIN_W = 36;
const MIN_H = 18;
const NEW_W = 130;
const NEW_H = 22;
const NUDGE_MERGE_MS = 600;

const div = (cls) => Object.assign(document.createElement('div'), { className: cls });

export function mountLayer({ pageEl, formId, store, toolbar, onSelect }) {
  const pageAnchor = `${formId}_PAGE`;
  const layer = div('ann-layer');
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('class', 'ann-lines');
  layer.append(svg);
  pageEl.append(layer);

  let selectedId = null;
  let editingId = null;
  let draft = null;
  let dragging = false;
  let chooser = null;
  let rects = {};
  let lastNudge = 0;

  // ---------- geometry ----------

  const measure = () => { rects = measureAnchors(pageEl); };
  const toPage = (ev) => {
    const r = pageEl.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  };
  const pageSize = () => ({ w: pageEl.offsetWidth, h: pageEl.offsetHeight });

  // Eligible targets for nearest-anchor inference: everything except the page and inline option spans
  // (an option counts for its parent field; use the leader handle to pick a specific option).
  function candidates() {
    const out = {};
    for (const el of pageEl.querySelectorAll('[data-anchor-id]')) {
      const id = el.dataset.anchorId;
      if (id !== pageAnchor && !el.classList.contains('opt') && rects[id]) out[id] = rects[id];
    }
    return out;
  }

  const anchorEl = (id) => pageEl.querySelector(`[data-anchor-id="${id}"]`);

  function anchorLabel(id) {
    const el = anchorEl(id);
    if (!el) return id;
    const t = el.matches('tr') ? el.querySelector('th')?.textContent : el.textContent;
    const s = (t || '').replace(/\s+/g, ' ').trim();
    return s.length > 56 ? `${s.slice(0, 55)}…` : s;
  }

  // The CRF element under the pointer that can act as an anchor. Body cells of a log table map to
  // their column heading; the page itself is returned for gutters and blank paper.
  function anchorAt(ev) {
    for (const el of document.elementsFromPoint(ev.clientX, ev.clientY)) {
      if (layer.contains(el)) continue;
      if (!pageEl.contains(el)) return null;
      const cell = el.closest('.crf-log tbody td');
      if (cell && !cell.classList.contains('n')) {
        const th = cell.closest('table').querySelectorAll('thead th')[cell.cellIndex];
        if (th?.dataset.anchorId) return th;
      }
      const t = el.closest('[data-anchor-id]');
      if (t && pageEl.contains(t)) return t;
    }
    return null;
  }

  // ---------- rendering ----------

  function applyBox(n, a) {
    const s = a.style;
    Object.assign(n.style, {
      left: `${a.rect.x}px`, top: `${a.rect.y}px`, width: `${a.rect.w}px`, height: `${a.rect.h}px`,
      background: `rgb(${s.fill})`, color: `rgb(${s.textColor})`,
      fontWeight: s.bold ? '700' : '400', fontSize: `${s.fontSize}px`, borderStyle: s.border,
    });
  }

  function buildAnn(a) {
    const n = div('ann');
    n.dataset.id = a.id;
    n.dataset.kind = a.kind;
    if (a.id === selectedId) n.classList.add('is-selected');
    if (!a.anchorId) n.classList.add('is-unanchored');
    applyBox(n, a);
    if (a.id === editingId) {
      const input = document.createElement('input');
      input.className = 'ann__input';
      input.value = a.text;
      input.setAttribute('aria-label', 'Annotation text');
      // `ready` also guards against double commits: removing a focused input fires blur again.
      const finish = (fn) => { if (!input.dataset.ready) return; input.dataset.ready = ''; fn(); };
      input.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); finish(() => commit(a.id, input.value)); }
        else if (e.key === 'Escape') { e.preventDefault(); finish(cancelEdit); }
      });
      // Blurs before focus has settled are ignored (the creating click can steal focus right after it).
      input.addEventListener('blur', () => finish(() => commit(a.id, input.value)));
      n.append(input);
      setTimeout(() => { input.focus(); input.select(); input.dataset.ready = '1'; }, 0);
    } else {
      const t = div('ann__text');
      t.textContent = a.text;
      n.append(t);
      if (a.kind !== 'domain') {
        const lh = div('ann__leader');
        lh.title = 'Drag onto a CRF field, option or column heading to anchor';
        n.append(lh);
      }
      n.append(div('ann__resize'));
      n.addEventListener('pointerdown', (e) => onAnnPointerDown(e, a.id, n));
      n.addEventListener('dblclick', () => startEdit(a.id));
    }
    return n;
  }

  function render() {
    measure();
    layer.querySelectorAll('.ann').forEach((n) => n.remove());
    const list = store.list(formId);
    if (selectedId && !list.some((a) => a.id === selectedId)) { selectedId = null; onSelect?.(null); }
    for (const a of list) layer.append(buildAnn(a));
    if (draft) layer.append(buildAnn(draft));
    drawLines();
  }

  function drawLines() {
    svg.replaceChildren();
    pageEl.querySelectorAll('.is-anchor-of-selected').forEach((e) => e.classList.remove('is-anchor-of-selected'));
    for (const a of store.list(formId)) {
      if (!a.anchorId || a.kind === 'domain' || a.anchorId === pageAnchor || !rects[a.anchorId]) continue;
      const target = rects[a.anchorId];
      const from = nearestPointInRect(a.rect, center(target));
      const to = nearestPointInRect(target, from);
      const leader = a.anchorMethod === 'leader';
      const line = document.createElementNS(SVGNS, 'line');
      line.setAttribute('class', `ann-line ${leader ? 'ann-line--leader' : 'ann-line--nearest'}`);
      line.setAttribute('x1', from.x); line.setAttribute('y1', from.y);
      line.setAttribute('x2', to.x); line.setAttribute('y2', to.y);
      svg.append(line);
      if (leader) {
        const dot = document.createElementNS(SVGNS, 'circle');
        dot.setAttribute('class', 'ann-dot');
        dot.setAttribute('cx', to.x); dot.setAttribute('cy', to.y); dot.setAttribute('r', 3);
        svg.append(dot);
      }
      if (a.id === selectedId) anchorEl(a.anchorId)?.classList.add('is-anchor-of-selected');
    }
  }

  // ---------- selection ----------

  function select(id) {
    selectedId = id;
    layer.querySelectorAll('.ann').forEach((n) => n.classList.toggle('is-selected', n.dataset.id === id));
    drawLines();
    onSelect?.(id ? store.get(id) : null);
  }

  // ---------- creating and editing text ----------

  function startDraft(kind, p) {
    const { w } = pageSize();
    draft = {
      id: 'draft', formId, kind, text: '',
      anchorId: kind === 'domain' ? pageAnchor : null,
      anchorMethod: kind === 'domain' ? 'page' : null,
      rect: { x: clamp(p.x, 0, w - NEW_W), y: Math.max(0, p.y - NEW_H / 2), w: NEW_W, h: NEW_H },
      style: toolbar.style(),
    };
    editingId = 'draft';
    select(null);
    render();
  }

  function startEdit(id) {
    closeChooser();
    editingId = id;
    render();
  }

  function cancelEdit() {
    draft = null;
    editingId = null;
    render();
  }

  function fitWidth(a) {
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = `${a.style.bold ? 700 : 400} ${a.style.fontSize}px ${getComputedStyle(pageEl).fontFamily}`;
    return clamp(Math.ceil(ctx.measureText(a.text).width) + 14, MIN_W, 360);
  }

  function commit(id, raw) {
    const text = raw.trim();
    editingId = null;
    if (id === 'draft') {
      const d = draft;
      draft = null;
      if (!text) { render(); return; }
      d.text = text;
      d.rect.w = fitWidth(d);
      let added;
      store.change(() => { added = store.add({ ...d, id: undefined }); });
      toolbar.setArmed('', true);
      selectedId = added.id;
      reinfer(added.id, { force: true });
      select(added.id);
      return;
    }
    const a = store.get(id);
    if (a && text && text !== a.text) store.change(() => store.update(id, { text }));
    else render();
  }

  // ---------- anchoring ----------

  function reinfer(id, { force = false, ask = true } = {}) {
    const a = store.get(id);
    if (!a || a.kind === 'domain') return;
    if (a.anchorMethod === 'leader' && !force) return;
    measure();
    const { best, choices } = inferAnchor(a.rect, candidates());
    if (!best) return;
    store.update(id, { anchorId: best, anchorMethod: 'nearest' });
    if (ask && choices.length > 1) showChooser(id, choices);
  }

  function closeChooser() {
    chooser?.remove();
    chooser = null;
  }

  function showChooser(id, choices) {
    closeChooser();
    const a = store.get(id);
    if (!a) return;
    const box = div('ann-chooser');
    box.style.left = `${a.rect.x}px`;
    box.style.top = `${a.rect.y + a.rect.h + 4}px`;
    const title = div('ann-chooser__title');
    title.textContent = 'Which one is this for?';
    box.append(title);
    for (const cid of choices) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = anchorLabel(cid);
      b.addEventListener('click', () => {
        store.change(() => store.update(id, { anchorId: cid, anchorMethod: 'nearest' }));
        closeChooser();
      });
      box.append(b);
    }
    layer.append(box);
    chooser = box;
  }

  // ---------- pointer interactions ----------

  function onAnnPointerDown(e, id, n) {
    if (e.button !== 0) return;
    e.stopPropagation();
    closeChooser();
    if (e.target.classList.contains('ann__leader')) return startLeader(e, id, n);
    if (e.target.classList.contains('ann__resize')) return startResize(e, id, n);
    if (selectedId !== id) select(id);
    startMove(e, id, n);
  }

  function track(n, e, onMove, onEnd) {
    n.setPointerCapture(e.pointerId);
    const move = (ev) => onMove(ev);
    const up = (ev) => {
      n.removeEventListener('pointermove', move);
      n.removeEventListener('pointerup', up);
      n.removeEventListener('pointercancel', up);
      if (n.hasPointerCapture(ev.pointerId)) n.releasePointerCapture(ev.pointerId);
      onEnd(ev);
    };
    n.addEventListener('pointermove', move);
    n.addEventListener('pointerup', up);
    n.addEventListener('pointercancel', up);
  }

  function startMove(e, id, n) {
    const a = store.get(id);
    const origin = { x: e.clientX, y: e.clientY, rx: a.rect.x, ry: a.rect.y };
    let began = false;
    track(n, e, (ev) => {
      const dx = ev.clientX - origin.x;
      const dy = ev.clientY - origin.y;
      if (!began) {
        if (Math.hypot(dx, dy) < 3) return;
        began = true;
        dragging = true;
        store.checkpoint();
        n.classList.add('is-dragging');
      }
      const { w, h } = pageSize();
      const cur = store.get(id);
      store.update(id, { rect: { x: clamp(origin.rx + dx, 24 - cur.rect.w, w - 24), y: clamp(origin.ry + dy, 0, h - 12) } });
      applyBox(n, store.get(id));
      drawLines();
    }, () => {
      dragging = false;
      if (began) { measure(); reinfer(id); render(); }
    });
  }

  function startResize(e, id, n) {
    e.preventDefault();
    if (selectedId !== id) select(id);
    const a = store.get(id);
    const origin = { x: e.clientX, y: e.clientY, w: a.rect.w, h: a.rect.h };
    let began = false;
    track(n, e, (ev) => {
      if (!began) { began = true; dragging = true; store.checkpoint(); }
      store.update(id, { rect: { w: Math.max(MIN_W, origin.w + ev.clientX - origin.x), h: Math.max(MIN_H, origin.h + ev.clientY - origin.y) } });
      applyBox(n, store.get(id));
      drawLines();
    }, () => {
      dragging = false;
      if (began) { reinfer(id, { ask: false }); render(); }
    });
  }

  function startLeader(e, id, n) {
    e.preventDefault();
    if (selectedId !== id) select(id);
    const a = store.get(id);
    const line = document.createElementNS(SVGNS, 'line');
    line.setAttribute('class', 'ann-line ann-line--drag');
    svg.append(line);
    let hot = null;
    const setHot = (el) => {
      if (el === hot) return;
      hot?.classList.remove('is-target');
      hot = el;
      if (hot && hot !== pageEl) hot.classList.add('is-target');
    };
    const c = center(store.get(id).rect);
    track(n, e, (ev) => {
      const p = toPage(ev);
      line.setAttribute('x1', c.x); line.setAttribute('y1', c.y);
      line.setAttribute('x2', p.x); line.setAttribute('y2', p.y);
      setHot(anchorAt(ev));
    }, (ev) => {
      const target = anchorAt(ev);
      setHot(null);
      const targetId = target?.dataset.anchorId;
      if (!targetId) { toolbar.flash('Drop the handle on a CRF field, option or column heading.'); render(); return; }
      if (targetId === pageAnchor && a.kind !== 'note') {
        toolbar.flash('Only notes can be anchored to the page itself. Drop on a field, option or column heading.');
        render();
        return;
      }
      store.change(() => store.update(id, { anchorId: targetId, anchorMethod: 'leader' }));
    });
  }

  // Clicking blank page: create (when a type is armed) or deselect.
  pageEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('.ann, .ann-chooser')) return;
    closeChooser();
    if (editingId) return; // the input's blur commits the pending text first
    const kind = toolbar.armed();
    if (!kind) { if (selectedId) select(null); return; }
    e.preventDefault();
    startDraft(kind, toPage(e));
  });

  // ---------- keyboard ----------

  function onKey(e) {
    if (e.key === 'Escape') {
      closeChooser();
      if (draft) cancelEdit();
      else if (toolbar.armed()) { toolbar.setArmed('', true); }
      else if (selectedId && !editingId) select(null);
      return;
    }
    if (e.target.closest('input, textarea, select, [contenteditable]') || !selectedId || editingId) return;
    const a = store.get(selectedId);
    if (!a) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      deleteSelected();
    } else if (e.key === 'Enter' || e.key === 'F2') {
      e.preventDefault();
      startEdit(a.id);
    } else if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      const now = Date.now();
      if (now - lastNudge > NUDGE_MERGE_MS) store.checkpoint();
      lastNudge = now;
      store.update(a.id, { rect: { x: a.rect.x + d[0], y: a.rect.y + d[1] } });
      reinfer(a.id, { ask: false });
    }
  }
  document.addEventListener('keydown', onKey);

  function deleteSelected() {
    if (!selectedId) return;
    const id = selectedId;
    selectedId = null;
    closeChooser();
    store.change(() => store.remove(id));
    onSelect?.(null);
  }

  // ---------- lifecycle ----------

  const unsub = store.subscribe(() => { if (!dragging) render(); });
  document.fonts?.ready.then(() => { if (layer.isConnected) render(); });
  render();

  return {
    syncArmed() { pageEl.classList.toggle('is-armed', !!toolbar.armed()); },
    applyStyle(patch) {
      if (selectedId) store.change(() => store.update(selectedId, { style: patch }));
    },
    deleteSelected,
    select,
    destroy() {
      document.removeEventListener('keydown', onKey);
      unsub();
      layer.remove();
    },
  };
}
