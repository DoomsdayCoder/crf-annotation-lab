"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
import { CrfInspector, type CrfLocateTarget } from "@/components/crf/crf-inspector";
import { buildCrfInspectorModel } from "@/lib/crf-annotation-inspector";
import { createStore } from "@/lib/crf-trainer/annotate/store.js";
import { mountLayer } from "@/lib/crf-trainer/annotate/layer.js";
import { inferAnchor } from "@/lib/crf-trainer/annotate/anchoring.js";
import { fitAnnotationBox } from "@/lib/crf-annotation-fit";
import { crfPasteRect, crfShortcutFor, crfVisibleHeight } from "@/lib/crf-annotation-shortcuts";
import { renderCover, renderForm } from "@/lib/crf-trainer/crf/renderer.js";
import { buildSnapshot, measureAnchors } from "@/lib/crf-trainer/crf/geometry.js";
import { placementFix } from "@/lib/crf-lab/placement";
import { loadDraft, saveDraft } from "@/lib/crf-lab/drafts";
import {
  loadFreeSubmission,
  saveFreeSubmission,
  submissionSignature,
} from "@/lib/crf-lab/last-submission";
import {
  recordFreeResult,
  setSurveyOpen,
  shouldAutoOpenSurvey,
} from "@/lib/crf-lab/study";
import {
  FREE_CRF_CHROME,
  FREE_CRF_COVER,
  FREE_CRF_FORM_IDS,
  FREE_CRF_ID,
  FREE_CRF_SECTIONS,
  freeSectionOf,
} from "@/lib/crf-lab/free-crf";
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
const NO_CHANGES_MESSAGE = "No changes made since your last submission — there's nothing new to grade.";
const PLACEMENT_MESSAGE =
  "Annotations go right next to the field they describe, not in the margins: the box was moved back.";

export interface CrfAnnotationPanelProps {
  /** The CRF's annotated pages, in order (the cover is added here). */
  forms: CrfFormData[];
  ruleRefs: CrfRuleCatalog;
  /** Shown before any submit: every page's expected fields as missing, at 0%. */
  initialReports: CrfReportView[];
  /** Plain field names by anchor id, for the left panel's rows. */
  fieldNames: Record<string, string>;
  /** Form id -> heading above that page's rows in the left panel. */
  pageTitles: Record<string, string>;
}

/**
 * The free CRF-annotation workspace: the whole multi-page CRF in one scroll,
 * one Submit for all of it.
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
 * (lib/crf-lab/drafts.ts) and restored on mount. Submit posts every page to
 * /api/crf/free/grade, which grades and stores nothing.
 *
 * The answer key is never present here: this component imports only
 * client-safe types and the vendor UI/pure workspace helpers, never
 * anything from `lib/crf-grading` (tests/lib/crf-boundary.test.ts).
 */
export function CrfAnnotationPanel({
  forms,
  ruleRefs,
  initialReports,
  fieldNames,
  pageTitles,
}: CrfAnnotationPanelProps) {

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const storeRef = useRef<CrfStore | null>(null);
  const pagesRef = useRef<Array<{ formId: string; pageEl: HTMLElement }>>([]);

  const liveToolbarRef = useRef<CrfToolbarLive>({ armed: "", style: DEFAULT_CRF_STYLE });
  const layersRef = useRef<CrfLayer[]>([]);
  const toolbarFacadeRef = useRef<CrfToolbarFacade | null>(null);

  // Captured once -- stable identities so the vendor DOM is never remounted
  // by a re-render.
  const [initialForms] = useState(forms);
  const [initialPageReports] = useState(initialReports);
  // The annotations behind the grade on screen; a submit that matches is not graded again.
  const gradedSignatureRef = useRef<string | null>(null);

  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  const [armedKind, setArmedKind] = useState<CrfToolbarKind>("");
  const [hasSelection, setHasSelection] = useState(false);
  const [flashMessage, setFlashMessage] = useState("");
  const [toolbarStyle, setToolbarStyle] = useState<CrfAnnotationStyle>(DEFAULT_CRF_STYLE);

  // The grade before any submit: 0%, every expected field missing. Each
  // submit replaces it with the graded reports of all pages.
  const [result, setResult] = useState<{ reports: CrfReportView[]; overall: number }>({
    reports: initialReports,
    overall: 0,
  });
  const model = useMemo(
    () =>
      buildCrfInspectorModel({
        reports: result.reports,
        overall: result.overall,
        sections: FREE_CRF_SECTIONS,
        pageTitles,
        rules: ruleRefs,
        fieldNames,
      }),
    [result, pageTitles, ruleRefs, fieldNames]
  );
  // The field of the selected annotation, and the accordion items that are open.
  const [activeAnchor, setActiveAnchor] = useState<string | null>(null);
  const [openGroups, setOpenGroups] = useState<string[]>([]);

  // Revisit: show the last submission's grade again. Restored after mount so
  // the first client render matches the server's.
  useEffect(() => {
    let disposed = false;
    queueMicrotask(() => {
      if (disposed) return;
      const saved = loadFreeSubmission(initialPageReports.map((r) => r.formId));
      if (!saved) return;
      gradedSignatureRef.current = saved.signature;
      setResult({ reports: saved.reports, overall: saved.score });
    });
    return () => {
      disposed = true;
    };
  }, [initialPageReports]);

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
    // After the text is edited the box fits it: width fits the text on one line and the
    // height follows it (lib/crf-annotation-fit.ts).
    const fitRect = (a: CrfAnnotation) => {
      const pageEl = pagesRef.current.find((p) => p.formId === a.formId)?.pageEl;
      return pageEl ? fitAnnotationBox(pageEl, a) : null;
    };
    const rawAdd = store.add;
    const rawUpdate = store.update;
    store.add = (ann: CrfAnnotation) => {
      const fit = fitRect(ann);
      return rawAdd({ ...ann, ...(fit && { rect: { ...ann.rect, ...fit } }), ...crfKindPatch(ann) });
    };
    store.update = (id: string, patch: Partial<CrfAnnotation>) => {
      let a = rawUpdate(id, patch) as CrfAnnotation | null;
      if (!a || patch.text === undefined) return a;
      const fit = fitRect(a);
      if (fit) a = rawUpdate(id, { rect: fit }) as CrfAnnotation | null;
      if (!a) return a;
      const fix = crfKindPatch(a);
      if (!fix) return a;
      if (fix.anchorId === null) {
        const best = nearestAnchor(a);
        if (best) Object.assign(fix, { anchorId: best, anchorMethod: "nearest" });
      }
      return rawUpdate(id, fix);
    };

    // No database: the draft is restored from (and saved to) localStorage.
    const initialPrior = loadDraft();
    if (initialPrior) {
      try {
        store.importAll({ version: 1, forms: initialPrior });
      } catch (err) {
        console.error("[crf-annotation-panel] couldn't restore saved annotations:", err);
      }
    }

    // The cover is drawn as a full-size page (gutters included) so it lines up
    // with the annotated pages; it has no form id, so it is never annotated.
    const cover = renderCover(FREE_CRF_COVER)
      .replace("page page--plain", "page")
      .replace(
        '<div class="page__content crf">',
        '<div class="page__gutter page__gutter--left" aria-hidden="true"></div><div class="page__content crf">'
      )
      .replace(/<\/div><\/article>$/, '</div><div class="page__gutter page__gutter--right" aria-hidden="true"></div></article>');
    viewport.innerHTML =
      cover + initialForms.map((form) => renderForm(form, FREE_CRF_CHROME)).join("");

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
      saveDraft(store.exportAll().forms as CrfAnnotationsByForm);
    });

    const pageEls = Array.from(viewport.querySelectorAll<HTMLElement>(".page[data-form-id]"));
    const pages = pageEls.map((pageEl) => ({ formId: pageEl.dataset.formId ?? "", pageEl }));
    pagesRef.current = pages;

    // The selected box, and the one last copied (Ctrl+C), for the shortcuts below.
    let selected: CrfAnnotation | null = null;
    let copied: CrfAnnotation | null = null;

    for (const { formId, pageEl } of pages) {
      layers.push(
        mountLayer({
          pageEl,
          formId,
          store,
          toolbar,
          onSelect: (a: CrfAnnotation | null) => {
            selected = a;
            setHasSelection(!!a);
            // An option's annotation counts for its field's row.
            const field = a?.anchorId ? a.anchorId.split("__")[0] : null;
            setActiveAnchor(field);
            const section = field ? freeSectionOf(field) : undefined;
            if (section) {
              setOpenGroups((open) => (open.includes(section.id) ? open : [...open, section.id]));
            }
            const reflected = reflectCrfSelectionStyle(liveToolbarRef, a);
            if (reflected) setToolbarStyle(reflected);
          },
        })
      );
    }

    // Keyboard shortcuts (lib/crf-annotation-shortcuts.ts). They never fire while the learner
    // is typing in a box or using a control. A / V arm Annotate / Select; Ctrl+C copies the
    // selected box; Ctrl+V pastes it under the mouse, or on the page most in view, linked to the
    // nearest field there (a domain box links to its page).
    let pointer = { x: -1, y: -1 };
    const onPointerMove = (e: PointerEvent) => {
      pointer = { x: e.clientX, y: e.clientY };
    };
    const pasteCopied = (source: CrfAnnotation) => {
      const hovered = document.elementFromPoint(pointer.x, pointer.y)?.closest(".page[data-form-id]");
      const view = viewport
        .closest('[data-slot="scroll-area-viewport"]')
        ?.getBoundingClientRect() ?? { top: 0, bottom: window.innerHeight };
      let target = pages.find((p) => p.pageEl === hovered);
      if (!target) {
        let best = 0;
        for (const p of pages) {
          const visible = crfVisibleHeight(p.pageEl.getBoundingClientRect(), view);
          if (visible > best) {
            best = visible;
            target = p;
          }
        }
      }
      if (!target) return;
      const box = target.pageEl.getBoundingClientRect();
      const at = hovered
        ? { x: pointer.x - box.left, y: pointer.y - box.top }
        : {
            x: source.rect.x,
            y: (Math.max(box.top, view.top) + Math.min(box.bottom, view.bottom)) / 2 - box.top,
          };
      const rect = crfPasteRect(source.rect, at, {
        w: target.pageEl.offsetWidth,
        h: target.pageEl.offsetHeight,
      });
      const isDomain = source.kind === "domain";
      const anchorId = isDomain
        ? `${target.formId}_PAGE`
        : nearestAnchor({ ...source, formId: target.formId, rect });
      let added: CrfAnnotation | undefined;
      store.change(() => {
        added = store.add({
          ...source,
          id: undefined,
          formId: target.formId,
          rect,
          anchorId,
          anchorMethod: isDomain ? "page" : anchorId ? "nearest" : null,
        });
      });
      const index = pages.findIndex((p) => p.pageEl === target.pageEl);
      if (added) layers[index]?.select(added.id);
    };
    const onShortcut = (e: KeyboardEvent) => {
      const action = crfShortcutFor(e);
      if (!action) return;
      if (action === "annotate" || action === "select") {
        toolbar.setArmed(action === "annotate" ? "variable" : "", true);
        e.preventDefault();
      } else if (action === "copy") {
        if (!selected || window.getSelection()?.toString()) return;
        copied = structuredClone(selected);
        e.preventDefault();
      } else if (copied && !e.repeat) {
        pasteCopied(structuredClone(copied));
        e.preventDefault();
      }
    };
    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("keydown", onShortcut);

    // A draft saved before this rule existed may still have boxes in a margin.
    queueFix();

    return () => {
      disposed = true;
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("keydown", onShortcut);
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
  }, [initialForms]);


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
    const submissionForms = pickLessonForms(allForms, FREE_CRF_FORM_IDS);

    if (isBlankCrfSubmission(submissionForms)) {
      toast(BLANK_WARNING_MESSAGE);
      return;
    }

    const signature = submissionSignature(submissionForms);
    if (signature === gradedSignatureRef.current) {
      toast(NO_CHANGES_MESSAGE);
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
        `/api/crf/${FREE_CRF_ID}/grade`,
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
      setResult({ reports: data.reports, overall: data.score });
      // Pilot study: keep this score and each section's, and ask for feedback once
      // (from an overall score of 20%).
      const sectionScores = buildCrfInspectorModel({
        reports: data.reports,
        overall: data.score,
        sections: FREE_CRF_SECTIONS,
        pageTitles,
        rules: ruleRefs,
        fieldNames,
      }).groups;
      recordFreeResult({
        score: data.score,
        sections: Object.fromEntries(sectionScores.map((g) => [g.id, g.score])),
      });
      gradedSignatureRef.current = signature;
      saveFreeSubmission({ signature, score: data.score, reports: data.reports });
      if (shouldAutoOpenSurvey(data.score)) setSurveyOpen(true);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  /** A field row: scroll to the field on the CRF and select its annotation, if any. */
  function onRowClick(anchorId: string) {
    flashTarget(`[data-anchor-id="${CSS.escape(anchorId)}"]`);
    const store = storeRef.current;
    const formId = anchorId.split("_")[0];
    const idx = pagesRef.current.findIndex((p) => p.formId === formId);
    const ann = store
      ? (store.list(formId) as CrfAnnotation[]).find((a) => a.anchorId?.split("__")[0] === anchorId)
      : undefined;
    if (ann && idx >= 0) layersRef.current[idx]?.select(ann.id);
  }

  /** Locate: scroll to a field or an annotation on the CRF and flash it. */
  function onLocate({ anchorId, annId }: CrfLocateTarget) {
    flashTarget(
      anchorId
        ? `[data-anchor-id="${CSS.escape(anchorId)}"]`
        : annId
          ? `.ann[data-id="${CSS.escape(annId)}"]`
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
                  each submit replaces the reports. */}
              <div aria-label="Grading report">
                <CrfInspector
                  model={model}
                  activeAnchor={activeAnchor}
                  openGroups={openGroups}
                  onOpenGroupsChange={setOpenGroups}
                  onRowClick={onRowClick}
                  onLocate={onLocate}
                />
              </div>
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
