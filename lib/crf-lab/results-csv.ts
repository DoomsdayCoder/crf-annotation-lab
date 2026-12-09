/**
 * The "Download my results" file: ONE header row and ONE data row per participant,
 * so the researcher can stack the files they receive in Excel. Pure (no storage,
 * no DOM): lib/crf-lab/study.ts gathers the data, this file only lays it out.
 */
import { CRF_LAB_PAGES } from "@/lib/crf-lab/pages";
import { FREE_CRF_SECTIONS } from "@/lib/crf-lab/free-crf";

/** Latest score of each guided page, the free CRF, and its sections, all 0-100. */
export interface StudyResults {
  guided: Record<string, number>;
  free: { score: number; sections: Record<string, number> } | null;
}

export interface StudySurvey {
  rating: number;
  liked: string;
  disliked: string;
}

export interface StudyExport {
  guestId: string;
  results: StudyResults;
  survey: StudySurvey | null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** One CSV cell. A text cell that Excel would read as a formula (=, +, -, @) is defused. */
function cell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function resultsFileName(guestId: string): string {
  return `crf-lab-results-${guestId}.csv`;
}

export function buildResultsCsv({ guestId, results, survey }: StudyExport): string {
  const guidedIds = CRF_LAB_PAGES.map((page) => page.formId);
  const guidedScores = guidedIds.map((id) => results.guided[id]);
  // The Guided score is the mean of its pages, and only once every page has been checked.
  const guidedDone = guidedScores.every((s) => typeof s === "number");
  const guidedMean = guidedDone
    ? round1(guidedScores.reduce((a, b) => a + b, 0) / guidedScores.length)
    : null;

  const columns: Array<[string, string | number | null | undefined]> = [
    ["guest_id", guestId],
    ...guidedIds.map((id, i): [string, number | undefined] => [`guided_${id}`, guidedScores[i]]),
    ["guided_score", guidedMean],
    ["free_score", results.free?.score],
    ...FREE_CRF_SECTIONS.map((section): [string, number | undefined] => [
      `free_${section.id.replace(/-/g, "_")}`,
      results.free?.sections[section.id],
    ]),
    ["survey_rating", survey?.rating],
    ["survey_liked", survey?.liked],
    ["survey_disliked", survey?.disliked],
  ];

  // BOM so Excel reads the file as UTF-8.
  return `﻿${columns.map(([name]) => name).join(",")}\r\n${columns
    .map(([, value]) => cell(value))
    .join(",")}\r\n`;
}
