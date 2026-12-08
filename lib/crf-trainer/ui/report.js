// Plain-text renderers for a graded fact and an accepted answer (used by the left-panel inspector).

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
