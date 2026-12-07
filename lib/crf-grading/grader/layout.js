// L3 layout hygiene (brief section 6.5) — all soft, feedback only. Works purely off the snapshot's
// measured geometry (brief 5.4): no DOM access, no coordinate comparison against an "expected" spot.

const overlapArea = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
  * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

function edgeDistance(a, b) {
  const dx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w));
  const dy = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h));
  return Math.hypot(dx, dy);
}

export function gradeLayout({ snapshot, rules }) {
  const findings = [];
  const { annotations, geometry } = snapshot;
  // No live geometry (the page isn't mounted right now, e.g. grading it as part of "Submit all"
  // while another page is on screen): layout hygiene can't be measured, so skip it rather than
  // report every annotation as "out of bounds" against a zero-sized page.
  if (!geometry?.page?.w) return { findings, checked: 0, passed: 0 };
  const p = rules.layout;
  let checked = 0, passed = 0;
  const count = (ok) => { checked++; if (ok) passed++; };

  for (const a of annotations) {
    // L-OVER-01: annotation rect overlaps rendered CRF text.
    const overlapsText = geometry.textRects.some((t) => overlapArea(a.rect, t) > p.overlapAreaPx);
    count(!overlapsText);
    if (overlapsText) findings.push({ id: 'L-OVER-01', severity: 'soft', annId: a.id, message: `"${a.text}" covers CRF text.` });

    // L-NEAR-01: nearest-anchored and far from its anchor (exempt when a leader line makes the link explicit).
    if (a.anchorMethod === 'nearest' && a.anchorId && geometry.anchors[a.anchorId]) {
      const dist = edgeDistance(a.rect, geometry.anchors[a.anchorId]);
      count(dist <= p.nearMaxPx);
      if (dist > p.nearMaxPx) findings.push({ id: 'L-NEAR-01', severity: 'soft', annId: a.id, message: `"${a.text}" is far from its inferred anchor; drag its leader handle to make the link explicit.` });
    }

    // L-BOUNDS-01: extends beyond the page.
    const inBounds = a.rect.x >= 0 && a.rect.y >= 0 && a.rect.x + a.rect.w <= geometry.page.w && a.rect.y + a.rect.h <= geometry.page.h;
    count(inBounds);
    if (!inBounds) findings.push({ id: 'L-BOUNDS-01', severity: 'soft', annId: a.id, message: `"${a.text}" extends beyond the page.` });
  }

  // L-OVL-01: two annotations overlap each other.
  for (let i = 0; i < annotations.length; i++) {
    for (let j = i + 1; j < annotations.length; j++) {
      const overlap = overlapArea(annotations[i].rect, annotations[j].rect) > 0;
      count(!overlap);
      if (overlap) findings.push({ id: 'L-OVL-01', severity: 'soft', annId: annotations[i].id, message: `"${annotations[i].text}" overlaps "${annotations[j].text}".` });
    }
  }

  return { findings, checked, passed };
}
