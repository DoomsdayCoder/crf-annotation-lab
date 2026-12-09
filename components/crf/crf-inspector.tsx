"use client";

import { useEffect, useRef, useState } from "react";
import { CrosshairIcon } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  RESULT_LABEL,
  type CrfInspectorFilter,
  type CrfInspectorFinding,
  type CrfInspectorModel,
  type CrfInspectorRow,
  type CrfInspectorTab,
} from "@/lib/crf-annotation-inspector";

/** What a Locate button scrolls to on the CRF. */
export interface CrfLocateTarget {
  anchorId?: string;
  annId?: string;
}

interface Props {
  model: CrfInspectorModel;
  /** Field of the selected annotation on the CRF (its row is highlighted). */
  activeAnchor: string | null;
  /** Accordion items that are open. */
  openGroups: string[];
  onOpenGroupsChange: (open: string[]) => void;
  onRowClick: (anchorId: string) => void;
  onLocate: (target: CrfLocateTarget) => void;
}

/**
 * The free-mode left panel: score bar, chips, tabs and filter pills on top,
 * then one accordion item per CRF section holding that section's rows (or
 * findings, on the other two tabs) and its score.
 */
export function CrfInspector({
  model,
  activeAnchor,
  openGroups,
  onOpenGroupsChange,
  onRowClick,
  onLocate,
}: Props) {
  const [tab, setTab] = useState<CrfInspectorTab>("mapping");
  const [filter, setFilter] = useState<CrfInspectorFilter>("all");
  const rootRef = useRef<HTMLDivElement | null>(null);

  // Bring the row of a newly selected annotation into view.
  useEffect(() => {
    if (!activeAnchor) return;
    rootRef.current
      ?.querySelector<HTMLElement>(".insp__row.is-active")
      ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeAnchor]);

  const pct = Math.max(0, Math.min(100, model.overall));
  const allRows = model.groups.flatMap((g) => g.pages.flatMap((p) => p.rows));
  const missingCount = allRows.filter((r) => r.status === "missing").length;
  const tabButton = (id: CrfInspectorTab, label: string, count: number, badge = "") => (
    <button
      type="button"
      role="tab"
      className="insp__tab"
      aria-selected={tab === id}
      onClick={() => setTab(id)}
    >
      {label} <span className={`insp__count${badge}`}>{count}</span>
    </button>
  );
  const pill = (id: CrfInspectorFilter, label: string, count: number) => (
    <button
      type="button"
      className="insp__pill"
      aria-pressed={filter === id}
      onClick={() => setFilter(id)}
    >
      {label} ({count})
    </button>
  );
  const convBadge = model.hardConventions
    ? " insp__count--hard"
    : model.conventions
      ? " insp__count--soft"
      : "";

  return (
    <div className="insp" ref={rootRef}>
      <div className="insp__head">
        <div className="insp__score">
          <span className="insp__pct">{model.overall}%</span>
          <div
            className="insp__bar"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
          >
            <span style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="insp__chips">
          <span className="insp__chip">
            Mapping {model.correct}/{model.total}
          </span>
          <span className="insp__chip">Conventions {model.conventions}</span>
          <span className="insp__chip">Layout {model.layout}</span>
        </div>
        <div className="insp__counter">
          {model.mapped} / {model.total} mapped
        </div>
        <div className="insp__tabs" role="tablist">
          {tabButton("mapping", "Mapping", allRows.length)}
          {tabButton("conventions", "Conventions", model.conventions, convBadge)}
          {tabButton("layout", "Layout", model.layout)}
        </div>
      </div>

      {tab === "mapping" && (
        <div className="insp__pills">
          {pill("all", "All", allRows.length)}
          {pill("missing", "Missing", missingCount)}
          {pill("mapped", "Mapped", allRows.length - missingCount)}
        </div>
      )}

      <Accordion multiple value={openGroups} onValueChange={onOpenGroupsChange} className="insp__groups">
        {model.groups.map((group) => {
          const count =
            tab === "mapping"
              ? `${group.mapped} / ${group.total} mapped`
              : tab === "conventions"
                ? `${group.conventions} finding${group.conventions === 1 ? "" : "s"}`
                : `${group.layout} finding${group.layout === 1 ? "" : "s"}`;
          return (
            <AccordionItem key={group.id} value={group.id}>
              <AccordionTrigger>
                <span className="insp__group-main">
                  <span className="insp__group-title">{group.title}</span>
                  <span className="insp__group-sub">{count}</span>
                </span>
                <span className="insp__pct">{group.score}%</span>
              </AccordionTrigger>
              <AccordionContent>
                {group.pages.map((page) => (
                  <div key={page.formId}>
                    {group.pages.length > 1 && <div className="insp__page">{page.title}</div>}
                    {tab === "mapping" && (
                      <ul className="insp__list">
                        {page.parseErrors.map((e) => (
                          <li key={e.anchorId + e.text} className="insp__row insp__row--wrong">
                            <span className="insp__dot" title="Parse error" aria-label="Parse error" />
                            <div className="insp__main">
                              <div className="insp__label">{e.name}</div>
                              <div className="insp__alt">
                                &quot;{e.text}&quot;: {e.error}
                              </div>
                            </div>
                            <LocateButton onClick={() => onLocate({ anchorId: e.anchorId })} />
                          </li>
                        ))}
                        {page.rows
                          .filter((r) => filter === "all" || r.status === filter)
                          .map((r) => (
                            <FieldRow
                              key={r.anchorId}
                              row={r}
                              active={r.anchorId === activeAnchor}
                              onClick={() => onRowClick(r.anchorId)}
                              onLocate={() => onLocate({ anchorId: r.anchorId })}
                            />
                          ))}
                      </ul>
                    )}
                    {tab === "conventions" && (
                      <FindingList
                        findings={page.conventions}
                        empty="No convention findings — add annotations to see results."
                        onLocate={onLocate}
                      />
                    )}
                    {tab === "layout" && (
                      <FindingList
                        findings={page.layout}
                        empty="No layout findings — add annotations to see results."
                        onLocate={onLocate}
                      />
                    )}
                  </div>
                ))}
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>
    </div>
  );
}

export function LocateButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      className="insp__locate"
      aria-label="Locate on page"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <CrosshairIcon aria-hidden width={14} height={14} />
      <span>Locate</span>
    </button>
  );
}

function FieldRow({
  row,
  active,
  onClick,
  onLocate,
}: {
  row: CrfInspectorRow;
  active: boolean;
  onClick: () => void;
  onLocate: () => void;
}) {
  const label = RESULT_LABEL[row.result] ?? row.result;
  return (
    <li
      className={`insp__row insp__row--${row.result}${active ? " is-active" : ""}`}
      data-anchor={row.anchorId}
      data-status={row.status}
      onClick={onClick}
    >
      <span className="insp__dot" title={label} aria-label={label} />
      <div className="insp__main">
        <div className="insp__label">{row.name}</div>
        {row.got && <div className="insp__got mono">{row.got}</div>}
        {row.goodJob && (
          <div className="insp__tag">
            <span aria-hidden="true">✓</span> Correct answer, good job
          </div>
        )}
        {row.alternatives && <div className="insp__alt">Also acceptable: {row.alternatives}</div>}
      </div>
      <LocateButton onClick={onLocate} />
    </li>
  );
}

function FindingList({
  findings,
  empty,
  onLocate,
}: {
  findings: CrfInspectorFinding[];
  empty: string;
  onLocate: (target: CrfLocateTarget) => void;
}) {
  if (findings.length === 0) return <p className="insp__empty">{empty}</p>;
  return (
    <ul className="insp__list">
      {findings.map((f, i) => (
        <li key={`${f.id}-${i}`} className={`insp__row insp__row--${f.severity}`}>
          <span className="insp__dot" title={f.severity} aria-label={f.severity} />
          <div className="insp__main">
            <div className="insp__label">
              {f.message}
              {f.ref && <span className="insp__ref"> {f.ref}</span>}
            </div>
            <div className="insp__rule mono">{f.id}</div>
            {f.why && (
              <details className="insp__why">
                <summary>Why?</summary>
                <p>{f.why}</p>
              </details>
            )}
          </div>
          {(f.showAnn || f.showAnchor) && (
            <LocateButton onClick={() => onLocate({ annId: f.showAnn, anchorId: f.showAnchor })} />
          )}
        </li>
      ))}
    </ul>
  );
}
