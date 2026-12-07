// Measures rects relative to the page container (page coordinates, not the viewport).
// Used by the ?debug=1 overlay, nearest-anchor inference, and the submission snapshot.

const toPage = (r, origin) => ({ x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height });

export function measureAnchors(pageEl) {
  const origin = pageEl.getBoundingClientRect();
  const out = {};
  for (const el of pageEl.querySelectorAll('[data-anchor-id]')) out[el.dataset.anchorId] = toPage(el.getBoundingClientRect(), origin);
  return out;
}

// Rects of every rendered CRF text line (what L3 checks "don't cover CRF text" against).
export function measureTextRects(pageEl) {
  const origin = pageEl.getBoundingClientRect();
  const content = pageEl.querySelector('.page__content');
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const out = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.nodeValue.trim()) continue;
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) if (r.width > 0 && r.height > 0) out.push(toPage(r, origin));
  }
  return out;
}

// Snapshot the grader receives (brief 5.4): annotations plus measured geometry. No grading logic here.
export function buildSnapshot(pageEl, formId, annotations) {
  const origin = pageEl.getBoundingClientRect();
  const content = pageEl.querySelector('.page__content').getBoundingClientRect();
  return {
    formId,
    annotations: JSON.parse(JSON.stringify(annotations)),
    geometry: {
      page: { w: origin.width, h: origin.height, contentBox: toPage(content, origin) },
      anchors: measureAnchors(pageEl),
      textRects: measureTextRects(pageEl),
    },
  };
}
