"use client";

import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ScrollArea, ScrollAreaContent, ScrollBar } from "@/components/ui/scroll-area";
import { CrfToolbar } from "@/components/crf/crf-toolbar";
import {
  CRF_FLASH_MS,
  DEFAULT_CRF_STYLE,
  applyCrfStylePatch,
  createCrfToolbarFacade,
  crfKindPatch,
  reflectCrfSelectionStyle,
  type CrfToolbarFacade,
  type CrfToolbarKind,
  type CrfToolbarLive,
} from "@/lib/crf-annotation-toolbar";
import { fetchWithTimeout } from "@/lib/fetch-with-timeout";
import { isBlankCrfSubmission } from "@/lib/crf-annotation-submission";
import { pickLessonForms } from "@/lib/crf-annotation-workspace";
import {
  buildCrfInspectorHtml,
  type CrfInspectorFilter,
  type CrfInspectorTab,
} from "@/lib/crf-annotation-inspector";
import { createStore } from "@/lib/crf-trainer/annotate/store.js";
import { mountLayer } from "@/lib/crf-trainer/annotate/layer.js";
import { inferAnchor } from "@/lib/crf-trainer/annotate/anchoring.js";
import { renderForm } from "@/lib/crf-trainer/crf/renderer.js";
import { buildSnapshot, measureAnchors } from "@/lib/crf-trainer/crf/geometry.js";
import { placementFix } from "@/lib/crf-lab/placement";
import { loadDraft, saveDraft } from "@/lib/crf-lab/drafts";
import type { CrfLabPage } from "@/lib/crf-lab/pages";
import type {
  CrfAnnotation,
  CrfAnnotationStyle,
  CrfAnnotationsByForm,
  CrfFormData,
  CrfGeometry,
  CrfReportView,
  CrfRuleCatalog,
  CrfSubmitResponse,
} from "@/lib/types/crf-annotation";

// Stylesheet order matters: tokens/overrides load LAST so their
// equal-specificity rules win by source order over the four vendor
// stylesheets they re-skin (06.1-03-SUMMARY.md).
import "@/components/crf/styles/app.css";
import "@/components/crf/styles/crf.css";
import "@/components/crf/styles/annotation.css";
import "@/components/crf/styles/report.css";
import "@/components/crf/styles/crf-annotation-tokens.css";

type CrfStore = ReturnType<typeof createStore>;
type CrfLayer = ReturnType<typeof mountLayer>;

const BLANK_WARNING_MESSAGE =
  "You haven't placed any annotations yet — add at least one before submitting.";
const SUBMIT_ERROR_MESSAGE = "Couldn't grade your submission — try again.";
const PLACEMENT_MESSAGE =
  "Annotations go right next to the field they describe, not in the margins: the box was moved back.";

/** Highlights the left-panel row of the selected annotation's field (or
 *  clears it), and scrolls it into view when asked. */
function markActiveRow(body: HTMLElement | null, anchorId: string | null, scroll: boolean) {
  if (!body) return;
  body.querySelectorAll(".insp__row.is-active").forEach((el) => el.classList.remove("is-active"));
  if (!anchorId) return;
  const row = body.querySelector<HTMLElement>(`.insp__row[data-anchor="${CSS.escape(anchorId)}"]`);
  if (!row) return;
  row.classList.add("is-active");
  if (scroll && row.offsetParent) row.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

export interface CrfAnnotationPanelProps {
  page: CrfLabPage;
  forms: CrfFormData[];
  ruleRefs: CrfRuleCatalog;
  /** Shown before any submit: every expected field as missing, at 0%. */
  initialReport: CrfReportView;
  /** Plain field names the report's "?" hints reveal. */
  fieldNames: Record<string, string>;
}

/**
 * The CRF-annotation workspace for one lab page.
 *
 * This component is a MOUNT WRAPPER around the ported vendor UI
 * (lib/crf-trainer/{crf,annotate,ui}/), not a React rewrite and not an
 * iframe: the renderer's HTML, the annotation layer and the report body are
 * vendor-owned DOM created and destroyed imperatively inside refs. The
 * toolbar is the one exception: it is a React/shadcn component (CrfToolbar)
 * whose armed-kind/style state lives here and is bridged into vendor
 * layer.js through a stable ref-backed facade (createCrfToolbarFacade).
 * layer.js itself stays untouched.
 *
 * Drafts are saved to browser localStorage on every store change
 * (lib/crf-lab/drafts.ts) and restored on mount. Submit posts to
 * /api/crf/[formId]/grade, which grades and stores nothing.
 *
 * The answer key is never present here: this component imports only
 * client-safe types and the vendor UI/pure workspace helpers, never
 * anything from `lib/crf-grading` (tests/lib/crf-boundary.test.ts).
 */
export function CrfAnnotationPanel({
  page,
  forms,
  ruleRefs,
  initialReport,
  fieldNames,
}: CrfAnnotationPanelProps) {

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const reportBodyRef = useRef<HTMLDivElement | null>(null);
  const storeRef = useRef<CrfStore | null>(null);
  const pagesRef = useRef<Array<{ formId: string; pageEl: HTMLElement }>>([]);

  const liveToolbarRef = useRef<CrfToolbarLive>({ armed: "", style: DEFAULT_CRF_STYLE });
  const layersRef = useRef<CrfLayer[]>([]);
  const toolbarFacadeRef = useRef<CrfToolbarFacade | null>(null);

  // Captured once -- stable identities so the vendor DOM is never remounted
  // by a re-render; the page passes key={page.formId}, so navigating to a
  // different page remounts this component with fresh inputs instead.
  const [initialForms] = useState(forms);
  const formId = page.formId;

  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  const [armedKind, setArmedKind] = useState<CrfToolbarKind>("");
  const [hasSelection, setHasSelection] = useState(false);
  const [flashMessage, setFlashMessage] = useState("");
  const [toolbarStyle, setToolbarStyle] = useState<CrfAnnotationStyle>(DEFAULT_CRF_STYLE);

  // The report before any submit: 0%, every expected field missing.
  const [initialReportHtml] = useState(() =>
    buildCrfInspectorHtml(initialReport, ruleRefs, fieldNames)
  );
  // Open tab / filter pill and the row of the selected annotation, kept
  // across submits (each submit re-renders the panel's HTML).
  const viewRef = useRef<{ tab: CrfInspectorTab; filter: CrfInspectorFilter }>({
    tab: "mapping",
    filter: "all",
  });
  const activeAnchorRef = useRef<string | null>(null);

  // Mount lifecycle: renderer, store, one layer per authored page, the
  // revisit pre-load, and the keyboard shortcuts. Runs once per
  // [initialForms, initialPrior] -- i.e. once per mount, since both are
  // captured via useState above. The toolbar itself is React now (D-03);
  // only the ref-backed facade bridging its state into vendor layer.js
  // (D-04) is built here.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const store = createStore(null);
    storeRef.current = store;

    // One "Annotate" tool instead of Domain / Variable / Note: the kind of a
    // new or re-typed box comes from its text (crfKindFromText). A box that
    // stops being a domain is re-anchored to its nearest field, as layer.js
    // does for a new box.
    const nearestAnchor = (a: CrfAnnotation) => {
      const pageEl = pagesRef.current.find((p) => p.formId === a.formId)?.pageEl;
      if (!pageEl) return null;
      const rects = measureAnchors(pageEl) as Record<string, CrfAnnotation["rect"]>;
      const candidates: Record<string, CrfAnnotation["rect"]> = {};
      for (const el of pageEl.querySelectorAll<HTMLElement>("[data-anchor-id]")) {
        const id = el.dataset.anchorId ?? "";
        if (id !== `${a.formId}_PAGE` && !el.classList.contains("opt") && rects[id]) {
          candidates[id] = rects[id];
        }
      }
      return (inferAnchor(a.rect, candidates) as { best: string | null }).best;
    };
    const rawAdd = store.add;
    const rawUpdate = store.update;
    store.add = (ann: CrfAnnotation) => rawAdd({ ...ann, ...crfKindPatch(ann) });
    store.update = (id: string, patch: Partial<CrfAnnotation>) => {
      const a = rawUpdate(id, patch) as CrfAnnotation | null;
      if (!a || patch.text === undefined) return a;
      const fix = crfKindPatch(a);
      if (!fix) return a;
      if (fix.anchorId === null) {
        const best = nearestAnchor(a);
        if (best) Object.assign(fix, { anchorId: best, anchorMethod: "nearest" });
      }
      return rawUpdate(id, fix);
    };

    // No database: the draft is restored from (and saved to) localStorage.
    const initialPrior = loadDraft(formId);
    if (initialPrior) {
      try {
        store.importAll({ version: 1, forms: initialPrior });
      } catch (err) {
        console.error("[crf-annotation-panel] couldn't restore saved annotations:", err);
      }
    }

    viewport.innerHTML = initialForms.map((form) => renderForm(form, {})).join("");

    let disposed = false;
    let flashTimer: ReturnType<typeof setTimeout> | undefined;
    const layers: CrfLayer[] = [];

    const toolbar = createCrfToolbarFacade(liveToolbarRef, {
      onArmedChange: setArmedKind,
      syncLayers: () => layers.forEach((l) => l.syncArmed()),
      onFlash: (message) => {
        setFlashMessage(message);
        clearTimeout(flashTimer);
        flashTimer = setTimeout(() => setFlashMessage(""), CRF_FLASH_MS);
      },
    });
    toolbarFacadeRef.current = toolbar;
    layersRef.current = layers;

    // Subscribed AFTER importAll() so no state setter runs synchronously
    // in this effect's own synchronous body -- only in response to a real,
    // later store event (add/update/remove/import).
    // Placement rule (lib/crf-lab/placement.ts): after every drop, nudge,
    // new box or restore, any box sitting in a side margin or away
    // from its field is moved back beside it. Never mid-drag: while a
    // pointer is down the fix waits for pointerup, after layer.js has
    // re-inferred the anchor.
    let pointerDown = false;
    let fixQueued = false;
    const fixPlacement = () => {
      fixQueued = false;
      if (disposed || pointerDown) return;
      let moved = false;
      for (const { formId: fid, pageEl } of pagesRef.current) {
        const content = pageEl.querySelector<HTMLElement>(".page__content");
        if (!content) continue;
        const origin = pageEl.getBoundingClientRect();
        const box = content.getBoundingClientRect();
        const contentRect = {
          x: box.left - origin.left,
          y: box.top - origin.top,
          w: box.width,
          h: box.height,
        };
        const anchors = measureAnchors(pageEl) as Record<string, CrfAnnotation["rect"]>;
        for (const a of [...store.list(fid)] as CrfAnnotation[]) {
          const fix = placementFix(a, anchors, contentRect, `${fid}_PAGE`);
          if (fix) {
            store.update(a.id, { rect: fix });
            moved = true;
          }
        }
      }
      if (moved) toolbar.flash(PLACEMENT_MESSAGE);
    };
    const queueFix = () => {
      if (fixQueued) return;
      fixQueued = true;
      queueMicrotask(fixPlacement);
    };
    const onPointerDown = () => {
      pointerDown = true;
    };
    const onPointerUp = () => {
      pointerDown = false;
      queueFix();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointercancel", onPointerUp);

    const unsubscribe = store.subscribe(() => {
      queueFix();
      saveDraft(formId, store.exportAll().forms as CrfAnnotationsByForm);
    });

    const pageEls = Array.from(viewport.querySelectorAll<HTMLElement>(".page[data-form-id]"));
    const pages = pageEls.map((pageEl) => ({ formId: pageEl.dataset.formId ?? "", pageEl }));
    pagesRef.current = pages;

    for (const { formId, pageEl } of pages) {
      layers.push(
        mountLayer({
          pageEl,
          formId,
          store,
          toolbar,
          onSelect: (a: CrfAnnotation | null) => {
            setHasSelection(!!a);
            activeAnchorRef.current = a?.anchorId ?? null;
            markActiveRow(reportBodyRef.current, activeAnchorRef.current, true);
            const reflected = reflectCrfSelectionStyle(liveToolbarRef, a);
            if (reflected) setToolbarStyle(reflected);
          },
        })
      );
    }

    // A draft saved before this rule existed may still have boxes in a margin.
    queueFix();

    return () => {
      disposed = true;
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("pointercancel", onPointerUp);
      clearTimeout(flashTimer);
      unsubscribe();
      for (const layer of layers) layer.destroy();
      viewport.innerHTML = "";
      toolbarFacadeRef.current = null;
      layersRef.current = [];
      storeRef.current = null;
      pagesRef.current = [];
    };
  }, [initialForms, formId]);


  // Component-level toolbar handlers (D-03/D-04). Ref access is legal here
  // -- these only ever run from a CrfToolbar onClick, never during render.
  function handleArm(kind: CrfToolbarKind) {
    toolbarFacadeRef.current?.setArmed(kind, true);
  }

  function handleDelete() {
    layersRef.current.forEach((l) => l.deleteSelected());
  }

  function handleStylePatch(patch: Partial<CrfAnnotationStyle>) {
    setToolbarStyle(applyCrfStylePatch(liveToolbarRef, patch, layersRef.current));
  }

  /** The ONLY caller of the CRF submission endpoint below -- no effect
   *  hook, nothing on mount, hover or focus. */
  async function submit() {
    if (pending) return;
    const store = storeRef.current;
    if (!store) return;

    const allForms = store.exportAll().forms as CrfAnnotationsByForm;
    const submissionForms = pickLessonForms(allForms, [formId]);

    if (isBlankCrfSubmission(submissionForms)) {
      toast(BLANK_WARNING_MESSAGE);
      return;
    }

    const geometry: Record<string, CrfGeometry> = {};
    for (const { formId, pageEl } of pagesRef.current) {
      geometry[formId] = buildSnapshot(pageEl, formId, store.list(formId)).geometry as CrfGeometry;
    }

    setError(false);
    setPending(true);
    try {
      const response = await fetchWithTimeout(
        `/api/crf/${encodeURIComponent(formId)}/grade`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ forms: submissionForms, geometry }),
        }
      );
      if (!response.ok) {
        setError(true);
        return;
      }
      const data = (await response.json()) as CrfSubmitResponse;
      const report = data.reports.find((r) => r.formId === formId) ?? data.reports[0];
      if (reportBodyRef.current && report) {
        reportBodyRef.current.innerHTML = buildCrfInspectorHtml(
          report,
          ruleRefs,
          fieldNames,
          viewRef.current
        );
        markActiveRow(reportBodyRef.current, activeAnchorRef.current, false);
      }
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  /** Tabs, filter pills, field rows (scroll to the field on the CRF and
   *  select its annotation, if any) and Locate buttons. */
  function onReportBodyClick(e: MouseEvent<HTMLDivElement>) {
    const el = e.target as HTMLElement;
    const root = reportBodyRef.current?.querySelector<HTMLElement>(".insp");

    const tabBtn = el.closest<HTMLElement>("[data-tab]");
    if (tabBtn && root) {
      const tab = tabBtn.dataset.tab as CrfInspectorTab;
      viewRef.current.tab = tab;
      root.querySelectorAll<HTMLElement>("[data-tab]").forEach((b) =>
        b.setAttribute("aria-selected", String(b.dataset.tab === tab))
      );
      root.querySelectorAll<HTMLElement>("[data-panel]").forEach((p) => {
        p.hidden = p.dataset.panel !== tab;
      });
      return;
    }

    const pillBtn = el.closest<HTMLElement>("[data-filter]");
    if (pillBtn && root && pillBtn !== root) {
      const filter = pillBtn.dataset.filter as CrfInspectorFilter;
      viewRef.current.filter = filter;
      root.dataset.filter = filter;
      root.querySelectorAll<HTMLElement>("button[data-filter]").forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.filter === filter))
      );
      return;
    }

    const fieldRow = el.closest<HTMLElement>(".insp__row[data-anchor]");
    if (fieldRow && !el.closest("details")) {
      const anchorId = fieldRow.dataset.anchor ?? "";
      flashTarget(`[data-anchor-id="${CSS.escape(anchorId)}"]`);
      const store = storeRef.current;
      const idx = pagesRef.current.findIndex((p) => p.formId === formId);
      const ann = store
        ? (store.list(formId) as CrfAnnotation[]).find((a) => a.anchorId === anchorId)
        : undefined;
      if (ann && idx >= 0) layersRef.current[idx]?.select(ann.id);
      return;
    }

    const btn = el.closest<HTMLElement>("[data-show-anchor], [data-show-ann]");
    if (!btn) return;
    const showAnchor = btn.dataset.showAnchor;
    const showAnn = btn.dataset.showAnn;
    flashTarget(
      showAnchor
      ? `[data-anchor-id="${CSS.escape(showAnchor)}"]`
      : showAnn
        ? `.ann[data-id="${CSS.escape(showAnn)}"]`
        : null
    );
  }

  /** Ports main.js lines 130-141: scroll the CRF to a target and flash it. */
  function flashTarget(selector: string | null) {
    const viewport = viewportRef.current;
    if (!viewport || !selector) return;
    const target = viewport.querySelector<HTMLElement>(selector);
    if (!target) return;
    target.scrollIntoView({ block: "center", behavior: "smooth" });
    target.classList.add("is-highlight");
    setTimeout(() => target.classList.remove("is-highlight"), 1800);
  }

  return (
    <div className="crf-trainer flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        {/* Static left panel: the grade and results, always visible (0% before
            the first submit, then the last submit's results while editing). */}
        <div className="insp-panel flex h-auto w-full flex-shrink-0 flex-col overflow-hidden border-b lg:w-[35%] lg:min-w-[280px] lg:max-w-[520px] lg:border-b-0 lg:border-r">
          <ScrollArea className="flex min-w-[280px] flex-1 flex-col overflow-y-auto">
            <div className="flex-1 px-5 pb-5">
              {/* Starts at 0% with every expected field listed as missing;
                  each submit replaces it imperatively (innerHTML). The
                  initial HTML is a constant, so React never re-applies it. */}
              <div
                ref={reportBodyRef}
                aria-label="Grading report"
                onClick={onReportBodyClick}
                dangerouslySetInnerHTML={{ __html: initialReportHtml }}
              />
            </div>
          </ScrollArea>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between">
            <CrfToolbar
              armedKind={armedKind}
              hasSelection={hasSelection}
              flashMessage={flashMessage}
              style={toolbarStyle}
              onArm={handleArm}
              onDelete={handleDelete}
              onStylePatch={handleStylePatch}
            />

            <Button
              type="button"
              variant="default"
              className="min-w-40 font-semibold"
              disabled={pending}
              onClick={submit}
            >
              {pending ? "Grading…" : "Submit annotations"}
            </Button>

          </div>

          {error && <p className="text-xs text-destructive">{SUBMIT_ERROR_MESSAGE}</p>}

          <ScrollArea className="viewport min-h-0 flex-1">
            <ScrollAreaContent className="crf-stage-content">
              <div ref={viewportRef} className="crf-stage" />
            </ScrollAreaContent>
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        </div>
      </div>
    </div>
  );
}
