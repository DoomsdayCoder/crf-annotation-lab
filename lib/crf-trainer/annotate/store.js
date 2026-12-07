// Annotation state: per-form lists, debounced autosave (localStorage), JSON export/import.
// DOM-free so it can be unit-tested in Node (pass a fake storage).

const PREFIX = 'acrf-trainer:v1:';
const KINDS = ['domain', 'variable', 'note'];
const clone = (x) => JSON.parse(JSON.stringify(x));

export function browserStorage() {
  try {
    const s = globalThis.localStorage;
    s.setItem('__t', '1');
    s.removeItem('__t');
    return s;
  } catch {
    return null; // private window, blocked storage, Node: the app still works, just without autosave
  }
}

export function isValidAnnotation(a) {
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  return !!a && typeof a === 'object'
    && typeof a.id === 'string' && typeof a.formId === 'string' && KINDS.includes(a.kind)
    && typeof a.text === 'string'
    && (a.anchorId === null || typeof a.anchorId === 'string')
    && !!a.rect && num(a.rect.x) && num(a.rect.y) && num(a.rect.w) && num(a.rect.h)
    && !!a.style && typeof a.style === 'object';
}

export function createStore(storage = browserStorage()) {
  let forms = {};
  let seq = 0;
  let depth = 0;
  let pending = false;
  let timer = null;
  const saved = new Map();
  const subs = new Set();

  const bumpSeq = (list) => {
    for (const a of list) seq = Math.max(seq, Number(String(a.id).replace(/\D/g, '')) || 0);
  };

  function flush() {
    clearTimeout(timer);
    timer = null;
    if (!storage) return;
    for (const [formId, list] of Object.entries(forms)) {
      const json = JSON.stringify(list);
      if (saved.get(formId) === json) continue;
      try { storage.setItem(PREFIX + formId, json); } catch { /* quota or blocked: keep working in memory */ }
      saved.set(formId, json);
    }
  }

  function emit() {
    if (depth) { pending = true; return; }
    pending = false;
    subs.forEach((fn) => fn());
    if (storage && !timer) timer = setTimeout(flush, 150);
  }

  const store = {
    load(formIds) {
      if (!storage) return;
      for (const id of formIds) {
        try {
          const raw = storage.getItem(PREFIX + id);
          if (!raw) continue;
          const list = JSON.parse(raw);
          if (!Array.isArray(list)) continue;
          forms[id] = list.filter((a) => isValidAnnotation(a) && a.formId === id);
          saved.set(id, JSON.stringify(forms[id]));
          bumpSeq(forms[id]);
        } catch { /* corrupt entry: ignore it */ }
      }
    },
    list: (formId) => forms[formId] || (forms[formId] = []),
    get: (id) => Object.values(forms).flat().find((a) => a.id === id) || null,
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },

    // No undo history: checkpoint() only notifies. Kept because layer.js calls it.
    checkpoint() {
      emit();
    },
    change(fn) {
      store.checkpoint();
      depth++;
      try { fn(); } finally { depth--; }
      emit();
    },
    add(ann) {
      const a = { ...ann, id: ann.id || `a_${String(++seq).padStart(4, '0')}` };
      store.list(a.formId).push(a);
      emit();
      return a;
    },
    update(id, patch) {
      const a = store.get(id);
      if (!a) return null;
      const { rect, style, ...rest } = patch;
      Object.assign(a, rest);
      if (rect) a.rect = { ...a.rect, ...rect };
      if (style) a.style = { ...a.style, ...style };
      emit();
      return a;
    },
    remove(id) {
      for (const list of Object.values(forms)) {
        const i = list.findIndex((a) => a.id === id);
        if (i >= 0) list.splice(i, 1);
      }
      emit();
    },

    exportAll() {
      const out = {};
      for (const [id, list] of Object.entries(forms)) if (list.length) out[id] = clone(list);
      return { version: 1, exportedAt: new Date().toISOString(), forms: out };
    },
    // Replaces the annotations of every form present in the file. Throws with a readable message on bad input.
    importAll(data) {
      if (!data || data.version !== 1 || typeof data.forms !== 'object' || data.forms === null) {
        throw new Error('This file is not an annotation export from this tool.');
      }
      for (const [id, list] of Object.entries(data.forms)) {
        if (!Array.isArray(list)) throw new Error(`Form ${id}: expected a list of annotations.`);
        list.forEach((a, i) => {
          if (!isValidAnnotation(a) || a.formId !== id) throw new Error(`Form ${id}, annotation ${i + 1}: invalid or missing fields.`);
        });
      }
      store.checkpoint();
      for (const [id, list] of Object.entries(data.forms)) {
        forms[id] = clone(list);
        bumpSeq(list);
      }
      emit();
      return Object.keys(data.forms).length;
    },
    flush,
  };
  return store;
}
