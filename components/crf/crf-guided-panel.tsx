"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { LocateButton } from "@/components/crf/crf-inspector";
import { ScrollArea, ScrollAreaContent, ScrollBar } from "@/components/ui/scroll-area";
import { fetchWithTimeout } from "@/lib/fetch-with-timeout";
import { cn } from "@/lib/utils";
import { renderForm } from "@/lib/crf-trainer/crf/renderer.js";
import { buildSnapshot } from "@/lib/crf-trainer/crf/geometry.js";
import type { CrfLabPage } from "@/lib/crf-lab/pages";
import {
  guidedAnnotations,
  guidedNotes,
  guidedStatuses,
  layoutGuidedBoxes,
  loadGuidedDraft,
  saveGuidedDraft,
  type GuidedBoxNote,
  type GuidedBoxStatus,
  type GuidedSlot,
} from "@/lib/crf-lab/guided";
import { markGuidedChecked } from "@/lib/crf-lab/progress";
import {
  clearGuidedSubmission,
  guidedNotesStillValid,
  guidedStatusesStillValid,
  guidedSubmittedValues,
  loadGuidedSubmission,
  sameGuidedValues,
  saveGuidedSubmission,
  type GuidedSubmission,
} from "@/lib/crf-lab/last-submission";
import { recordGuidedScore } from "@/lib/crf-lab/study";
import type {
  CrfFormData,
  CrfGeometry,
  CrfGuidedBlank,
  CrfReportView,
  CrfRect,
  CrfRuleCatalog,
  CrfSubmitResponse,
} from "@/lib/types/crf-annotation";

import "@/components/crf/styles/app.css";
import "@/components/crf/styles/crf.css";
import "@/components/crf/styles/annotation.css";
import "@/components/crf/styles/report.css";
import "@/components/crf/styles/crf-annotation-tokens.css";
import "@/components/crf/styles/guided.css";

const BLANK_WARNING_MESSAGE =
  "You haven't placed any annotations yet — add at least one before submitting.";
const SUBMIT_ERROR_MESSAGE = "Couldn't grade your answers — try again.";
const NO_CHANGES_MESSAGE = "No changes made since your last check — there's nothing new to grade.";

const STATUS_TEXT: Record<GuidedBoxStatus, string> = {
  correct: "Correct",
  partial: "Partly right",
  wrong: "Not right yet",
  format: "Right idea, check the MSG format",
  empty: "Missing",
  unchecked: "Not needed",
};

const STATUS_ICON: Record<GuidedBoxStatus, string> = {
  correct: "✓",
  partial: "~",
  wrong: "✗",
  format: "!",
  empty: "?",
  unchecked: "–",
};

export interface CrfGuidedPanelProps {
  page: CrfLabPage;
  form: CrfFormData;
  blanks: CrfGuidedBlank[];
  /** MSG rule paraphrases, for the "Why" line of a format mistake. */
  ruleRefs: CrfRuleCatalog;
}

interface Mounted {
  pageEl: HTMLElement;
  layerEl: HTMLElement;
  rects: Record<string, CrfRect>;
}

/** Right edge of everything visible inside `el`: its text and the drawn
 *  inputs (answer lines, date cells, checkboxes). */
function inkRight(el: Element): number {
  let right = -Infinity;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.nodeValue?.trim()) continue;
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) if (r.width > 0) right = Math.max(right, r.right);
  }
  for (const g of el.querySelectorAll(".blank, .dt, .cb")) {
    right = Math.max(right, g.getBoundingClientRect().right);
  }
  return right;
}

/**
 * The free space beside each field the boxes belong to, in page
 * coordinates: after the field's text or input, up to its cell's edge.
 * - page domain labels: beside the form title,
 * - header fields: beside the bold label in the header cell,
 * - field rows: in the answer cell after the input (or after the label of a
 *   section row such as "Race").
 */
function measureSlots(pageEl: HTMLElement, anchorIds: Iterable<string>): Record<string, GuidedSlot> {
  const origin = pageEl.getBoundingClientRect();
  const slots: Record<string, GuidedSlot> = {};
  const content = pageEl.querySelector<HTMLElement>(".page__content");
  for (const anchorId of anchorIds) {
    let cell: Element | null = null;
    let line: Element | null = null;
    if (anchorId.endsWith("_PAGE")) {
      cell = pageEl.querySelector(".crf-title");
      line = cell;
    } else {
      const el = pageEl.querySelector(`[data-anchor-id="${CSS.escape(anchorId)}"]`);
      if (!el) continue;
      if (el.matches("tr")) {
        cell = el.querySelector("td") ?? el.querySelector("th");
        line = cell;
      } else {
        cell = el.closest("td, th") ?? el;
        line = el.matches("td") ? el.querySelector("b") ?? el : el;
      }
    }
    if (!cell || !line) continue;
    const cellBox = cell.getBoundingClientRect();
    const lineBox = line.getBoundingClientRect();
    const isTitle = anchorId.endsWith("_PAGE");
    const limit = isTitle && content ? content.getBoundingClientRect().right - 40 : cellBox.right - 6;
    const ink = inkRight(isTitle ? cell : line === cell ? cell : line);
    slots[anchorId] = {
      x0: (Number.isFinite(ink) ? ink : cellBox.left) + 10 - origin.left,
      x1: limit - origin.left,
      cy: (isTitle || line !== cell ? lineBox.top + lineBox.height / 2 : cellBox.top + cellBox.height / 2) - origin.top,
      h: isTitle ? lineBox.height : cellBox.height,
    };
  }
  return slots;
}

function blankTitle(b: CrfGuidedBlank): string {
  return b.label;
}

/**
 * Guided (fill-in-the-blanks) workspace for one lab page. The CRF page is
 * rendered by the vendor renderer exactly as in free mode, but instead of
 * the free annotation layer it gets a layer of locked boxes: their place,
 * size and MSG style come from the server (lib/crf-grading/guided.ts) and
 * the student can only type into them. Submit sends the typed boxes as
 * ordinary annotations to the same stateless grading endpoint, then marks
 * every box right or wrong (outline and mark) on the page itself.
 *
 * Draft text is kept in localStorage under its own key, separate from the
 * free-mode draft, so the two modes never overwrite each other.
 */
export function CrfGuidedPanel({ page, form, blanks, ruleRefs }: CrfGuidedPanelProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const inputRefs = useRef(new Map<string, HTMLInputElement>());
  const [initialForm] = useState(form);
  const formId = page.formId;

  const [mounted, setMounted] = useState<Mounted | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [statuses, setStatuses] = useState<Record<string, GuidedBoxStatus>>({});
  const [notes, setNotes] = useState<Record<string, GuidedBoxNote>>({});
  const [openIds, setOpenIds] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  // What the last check graded; a Check with the same answers is not graded again.
  const checkedRef = useRef<GuidedSubmission | null>(null);

  const numberOf = useMemo(() => {
    const map = new Map<string, number>();
    blanks.forEach((b, i) => map.set(b.id, i + 1));
    return map;
  }, [blanks]);

  // Render the CRF page once, add the locked-box layer, measure the anchors
  // and place the boxes. Re-placed when the page resizes (fonts loading).
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    viewport.innerHTML = renderForm(initialForm, {});
    const pageEl = viewport.querySelector<HTMLElement>(".page[data-form-id]");
    if (!pageEl) return;
    const layerEl = document.createElement("div");
    layerEl.className = "guided-layer";
    pageEl.append(layerEl);

    let disposed = false;
    let lastKey = "";
    const place = () => {
      if (disposed) return;
      const rects = layoutGuidedBoxes(
        blanks,
        measureSlots(pageEl, new Set(blanks.map((b) => b.anchorId)))
      );
      const key = JSON.stringify(rects);
      if (key === lastKey) return;
      lastKey = key;
      setMounted({ pageEl, layerEl, rects });
    };

    const observer = new ResizeObserver(() => place());
    observer.observe(pageEl);
    const initial = requestAnimationFrame(place);
    void document.fonts?.ready.then(place);

    // Restored after mount so the first client render matches the server's.
    queueMicrotask(() => {
      if (disposed) return;
      const draft = loadGuidedDraft(formId, blanks);
      setValues(draft);
      const saved = loadGuidedSubmission(formId);
      if (!saved) return;
      checkedRef.current = saved;
      const kept = guidedStatusesStillValid(blanks, saved, draft);
      setStatuses(kept);
      setNotes(guidedNotesStillValid(saved, kept));
      setScore(saved.score);
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(initial);
      observer.disconnect();
      viewport.innerHTML = "";
      setMounted(null);
    };
  }, [initialForm, blanks, formId]);

  const setValue = useCallback(
    (id: string, text: string) => {
      setValues((prev) => {
        const next = { ...prev, [id]: text };
        saveGuidedDraft(formId, next);
        return next;
      });
      setOpenIds((prev) => (prev.includes(id) ? prev.filter((o) => o !== id) : prev));
      setStatuses((prev) => {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
    },
    [formId]
  );

  const focusBox = useCallback((id: string) => {
    const el = inputRefs.current.get(id);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.focus({ preventScroll: true });
  }, []);

  function clearAll() {
    setValues({});
    setStatuses({});
    setNotes({});
    setOpenIds([]);
    setScore(null);
    checkedRef.current = null;
    clearGuidedSubmission(formId);
    saveGuidedDraft(formId, {});
  }

  async function submit() {
    if (pending || !mounted) return;
    const annotations = guidedAnnotations(formId, blanks, values, mounted.rects);
    if (annotations.length === 0) {
      toast(BLANK_WARNING_MESSAGE);
      return;
    }
    const submitted = guidedSubmittedValues(blanks, values);
    if (checkedRef.current && sameGuidedValues(submitted, checkedRef.current.values)) {
      // An edit that was undone cleared that box's mark; the unchanged answers get it back.
      setStatuses(guidedStatusesStillValid(blanks, checkedRef.current, values));
      toast(NO_CHANGES_MESSAGE);
      return;
    }
    const geometry = {
      [formId]: buildSnapshot(mounted.pageEl, formId, annotations).geometry as CrfGeometry,
    };
    setError(false);
    setPending(true);
    try {
      const response = await fetchWithTimeout(`/api/crf/${encodeURIComponent(formId)}/grade`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ forms: { [formId]: annotations }, geometry }),
      });
      if (!response.ok) {
        setError(true);
        return;
      }
      const data = (await response.json()) as CrfSubmitResponse;
      markGuidedChecked(formId);
      recordGuidedScore(formId, data.score);
      const report = data.reports.find((r) => r.formId === formId);
      const nextStatuses = report ? guidedStatuses(blanks, values, report, page.domains) : null;
      if (nextStatuses) {
        const nextNotes = guidedNotes(blanks, values, report as CrfReportView, nextStatuses, ruleRefs);
        setStatuses(nextStatuses);
        setNotes(nextNotes);
        const checked = { score: data.score, values: submitted, statuses: nextStatuses, notes: nextNotes };
        checkedRef.current = checked;
        saveGuidedSubmission(formId, checked);
      }
      setScore(data.score);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  const counts = useMemo(() => {
    const list = Object.values(statuses);
    return {
      correct: list.filter((s) => s === "correct").length,
      checked: list.filter((s) => s !== "unchecked").length,
    };
  }, [statuses]);

  const filled = blanks.filter((b) => (values[b.id] ?? "").trim()).length;

  return (
    <div className="crf-trainer flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <aside className="insp-panel flex max-h-[40vh] w-full flex-shrink-0 flex-col overflow-hidden border-b lg:max-h-none lg:w-[35%] lg:min-w-[280px] lg:max-w-[520px] lg:border-b-0 lg:border-r">
          <ScrollArea className="min-h-0 flex-1">
            <div className="insp px-5 pb-5">
              <div className="insp__head guided-head">
                <div className="insp__score" role="status" aria-live="polite">
                  <span className="insp__pct">{score ?? 0}%</span>
                  <div
                    className="insp__bar"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.max(0, Math.min(100, score ?? 0))}
                  >
                    <span style={{ width: `${Math.max(0, Math.min(100, score ?? 0))}%` }} />
                  </div>
                </div>
                <div className="insp__chips">
                  <span className="insp__chip">
                    Correct {counts.correct}/{counts.checked}
                  </span>
                </div>
                <div className="insp__counter">
                  {filled} / {blanks.length} filled
                </div>
              </div>
              <Accordion multiple value={openIds} onValueChange={setOpenIds} className="insp__groups guided-list mt-3">
                {blanks.map((b) => {
                  const status = statuses[b.id];
                  const note = status ? notes[b.id] : undefined;
                  return (
                    <AccordionItem
                      key={b.id}
                      value={b.id}
                      onClick={(e) => {
                        // Every row jumps to its box, also while its accordion is disabled.
                        if ((e.target as HTMLElement).closest('[data-slot="accordion-trigger"]')) focusBox(b.id);
                      }}
                    >
                      <AccordionTrigger disabled={!note} className={status && `is-${status}`}>
                        <span className="insp__group-main">
                          <span className="insp__group-title">
                            {numberOf.get(b.id)}. {blankTitle(b)}
                          </span>
                          <span className="insp__group-sub">{status ? STATUS_TEXT[status] : "Not checked yet"}</span>
                        </span>
                        {status && (
                          <span className="insp__pct" title={STATUS_TEXT[status]}>
                            {STATUS_ICON[status]}
                          </span>
                        )}
                      </AccordionTrigger>
                      {note && status && (
                        <AccordionContent>
                          <ul className="insp__list">
                            <li
                              className={cn(
                                "insp__row",
                                status === "wrong" || status === "empty" ? "insp__row--wrong" : "insp__row--partial"
                              )}
                            >
                              <span className="insp__dot" title={STATUS_TEXT[status]} aria-label={STATUS_TEXT[status]} />
                              <div className="insp__main">
                                <div className="insp__label">
                                  {note.what}
                                  {note.ref && <span className="insp__ref"> {note.ref}</span>}
                                </div>
                                {note.wrote && <div className="insp__got mono">{note.wrote}</div>}
                                {note.fix && <div className="insp__alt">How to fix: {note.fix}</div>}
                                {note.why && (
                                  <details className="insp__why">
                                    <summary>Why?</summary>
                                    <p>{note.why}</p>
                                  </details>
                                )}
                              </div>
                              <LocateButton onClick={() => focusBox(b.id)} />
                            </li>
                          </ul>
                        </AccordionContent>
                      )}
                    </AccordionItem>
                  );
                })}
              </Accordion>
            </div>
          </ScrollArea>
        </aside>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="gradebar">
            <Button
              type="button"
              variant="default"
              className="min-w-40 font-semibold"
              disabled={pending || !mounted}
              onClick={submit}
            >
              {pending ? "Checking…" : "Check answers"}
            </Button>
            <Button type="button" variant="outline" disabled={pending || filled === 0} onClick={clearAll}>
              Clear all
            </Button>
          </div>

          {error && <p className="px-4 text-xs text-destructive">{SUBMIT_ERROR_MESSAGE}</p>}

          <ScrollArea className="viewport min-h-0 flex-1">
            <ScrollAreaContent className="crf-stage-content">
              <div ref={viewportRef} className="crf-stage" />
            </ScrollAreaContent>
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        </div>
      </div>

      {mounted &&
        createPortal(
          <>
            {blanks.map((b) => {
              const rect = mounted.rects[b.id];
              if (!rect) return null;
              const status = statuses[b.id];
              const n = numberOf.get(b.id);
              return (
                <div
                  key={b.id}
                  className={cn(
                    "guided-box",
                    `guided-box--${b.kind}`,
                    status && `is-${status} has-status`
                  )}
                  data-guided-id={b.id}
                  style={{
                    left: rect.x,
                    top: rect.y,
                    width: rect.w,
                    height: rect.h,
                    background: `rgb(${b.style.fill})`,
                    color: `rgb(${b.style.textColor})`,
                    fontWeight: b.style.bold ? 700 : 400,
                    fontSize: b.style.fontSize,
                    borderStyle: b.style.border,
                  }}
                >
                  <span className="guided-box__num" aria-hidden="true">
                    {n}
                  </span>
                  <input
                    ref={(el) => {
                      if (el) inputRefs.current.set(b.id, el);
                      else inputRefs.current.delete(b.id);
                    }}
                    className="guided-box__input"
                    value={values[b.id] ?? ""}
                    placeholder={b.kind === "domain" ? "XX (Domain)" : b.optional ? "optional" : "…"}
                    title={blankTitle(b)}
                    aria-label={`Box ${n}: ${blankTitle(b)}`}
                    spellCheck={false}
                    autoComplete="off"
                    onChange={(e) => setValue(b.id, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      e.preventDefault();
                      const i = blanks.findIndex((o) => o.id === b.id);
                      const next = blanks[i + 1];
                      if (next) focusBox(next.id);
                    }}
                  />
                  {status && (
                    <span className="guided-box__status" title={STATUS_TEXT[status]}>
                      {STATUS_ICON[status]}
                    </span>
                  )}
                </div>
              );
            })}
          </>,
          mounted.layerEl
        )}
    </div>
  );
}
