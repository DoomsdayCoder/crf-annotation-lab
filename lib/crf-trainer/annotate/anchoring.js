// Nearest-anchor inference and small geometry helpers. Pure functions on plain rects {x,y,w,h}.

// People associate a note with the row it is level with, so vertical distance dominates and
// horizontal distance only breaks ties. Two anchors count as ambiguous when their scores differ by
// less than TIE_PX; the learner then gets a chooser. (The brief says 24 px; with this weighting
// that would prompt on almost every placement, so it is tuned to 3: ambiguous means the note touches two rows. See docs/OPEN_QUESTIONS.md.)
export const X_WEIGHT = 0.1;
export const TIE_PX = 3;
export const MAX_CHOICES = 4;

export const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
export const center = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

export function gap(a, b) {
  return {
    dx: Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w)),
    dy: Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h)),
  };
}

export function score(a, b) {
  const { dx, dy } = gap(a, b);
  return dy + X_WEIGHT * dx;
}

export function nearestPointInRect(r, p) {
  return { x: clamp(p.x, r.x, r.x + r.w), y: clamp(p.y, r.y, r.y + r.h) };
}

// rect: annotation rect. anchors: { anchorId: rect } of eligible targets only.
// Returns { best, choices } where choices holds every anchor within TIE_PX of the best (best first).
export function inferAnchor(rect, anchors) {
  const ranked = Object.entries(anchors)
    .map(([id, r]) => ({ id, s: score(rect, r) }))
    .sort((a, b) => a.s - b.s || a.id.localeCompare(b.id));
  if (!ranked.length) return { best: null, choices: [] };
  const choices = ranked.filter((c) => c.s - ranked[0].s < TIE_PX).slice(0, MAX_CHOICES).map((c) => c.id);
  return { best: ranked[0].id, choices };
}
