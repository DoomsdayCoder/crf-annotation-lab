"use client";

/**
 * DEV ONLY: buttons to fake learning-path progress while building the home page.
 * Rendered from app/page.tsx only when NODE_ENV is "development", so it never
 * appears in a production build. Delete this file and its one line in
 * app/page.tsx to remove it.
 */
import { CRF_LAB_PAGES } from "@/lib/crf-lab/pages";
import {
  MSG_GUIDELINE_PAGES,
  loadReadGuidelines,
  markGuidelineRead,
  resetReadGuidelines,
} from "@/lib/crf-lab/guidelines";
import {
  loadGuidedChecked,
  loadVideoWatched,
  markGuidedChecked,
  markVideoWatched,
  resetProgress,
} from "@/lib/crf-lab/progress";

function completeNextStep() {
  const read = loadReadGuidelines();
  if (!MSG_GUIDELINE_PAGES.every((page) => read.includes(page.slug))) {
    MSG_GUIDELINE_PAGES.forEach((page) => markGuidelineRead(page.slug));
  } else if (!loadVideoWatched()) {
    markVideoWatched();
  } else {
    const checked = loadGuidedChecked();
    CRF_LAB_PAGES.filter((page) => !checked.includes(page.formId)).forEach(
      (page) => markGuidedChecked(page.formId),
    );
  }
}

function resetAll() {
  resetReadGuidelines();
  resetProgress();
}

export function DevProgressControls() {
  return (
    <div
      style={{
        position: "fixed",
        right: 16,
        bottom: 16,
        zIndex: 50,
        display: "flex",
        gap: 8,
        alignItems: "center",
        padding: "8px 10px",
        borderRadius: 10,
        border: "1px dashed #f59e0b",
        background: "rgb(0 0 0 / 0.8)",
        color: "#fff",
        fontSize: 12,
      }}
    >
      <b style={{ color: "#f59e0b" }}>DEV</b>
      <button
        type="button"
        onClick={completeNextStep}
        style={{
          padding: "4px 8px",
          border: "1px solid #555",
          borderRadius: 6,
          cursor: "pointer",
        }}
      >
        Complete next step
      </button>
      <button
        type="button"
        onClick={resetAll}
        style={{
          padding: "4px 8px",
          border: "1px solid #555",
          borderRadius: 6,
          cursor: "pointer",
        }}
      >
        Reset progress
      </button>
    </div>
  );
}
