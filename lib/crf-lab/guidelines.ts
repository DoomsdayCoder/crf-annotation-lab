/**
 * The MSG annotation guideline pages (/guidelines). Short paraphrases of the
 * SDTM Metadata Submission Guidelines (SDTM-MSG v2.0, section 3.1) aCRF
 * conventions, the same ones the grader checks (msg-rules.json). Examples
 * use domains outside the lab's graded pages so they don't give answers away.
 *
 * Safe to import from client code (no answer-key data here).
 */

/** A sample annotation box, drawn the way it would look on an aCRF. */
export interface GuidelineExample {
  text: string;
  /** Fill colour from the lab's palette, as "r,g,b". */
  fill: string;
  bold?: boolean;
  dashed?: boolean;
}

export interface GuidelineRule {
  text: string;
  examples?: GuidelineExample[];
}

export interface GuidelinePage {
  slug: string;
  title: string;
  /** One-line preview shown on the index card. */
  summary: string;
  /** Small syntax pill shown on the index card. */
  tag: string;
  rules: GuidelineRule[];
  /** The topic's mini CRF: each row is a field with its annotation box(es). */
  cheatSheet: CheatSheetRow[];
  /** One-line key shown under the cheat sheet. */
  legend: string;
}

/** One row of a cheat-sheet mini CRF and the rule (index into the page's rules) it illustrates. */
export interface CheatSheetRow {
  /** CRF field text the boxes sit next to ("" for a box on its own line). */
  field: string;
  boxes: GuidelineExample[];
  rule: number;
}

/** Domain fill colours, in the order to use them on a page (msg-rules.json palette). */
const BLUE = "191,255,255";
const YELLOW = "255,255,150";
const GREEN = "150,255,150";
const ORANGE = "255,190,155";

export const MSG_GUIDELINE_PAGES: readonly GuidelinePage[] = [
  {
    slug: "domain-labels",
    legend: "Bold = domain label · plain = variable · each domain has its own colour.",
    cheatSheet: [
      { field: "", boxes: [{ text: "AE (Adverse Events)", fill: BLUE, bold: true }], rule: 0 },
      { field: "Adverse event: ____________", boxes: [{ text: "AETERM", fill: BLUE }], rule: 0 },
      { field: "", boxes: [{ text: "CM (Concomitant Medications)", fill: YELLOW, bold: true }], rule: 0 },
      { field: "Medication: ____________", boxes: [{ text: "CMTRT", fill: YELLOW }], rule: 0 },
    ],
    summary: "The XX (Domain Label) format, bold black text, and which datasets get a label.",
    tag: "AE (Adverse Events)",
    title: "Domain labels",
    rules: [
      {
        text: "Every domain annotated on a page gets its own label on that page, written as XX (Domain Label).",
        examples: [
          { text: "AE (Adverse Events)", fill: BLUE, bold: true },
          { text: "CM (Concomitant Medications)", fill: YELLOW, bold: true },
        ],
      },
      { text: "Domain labels are bold black text." },
      { text: "Use the domain name, not a split dataset name. A SUPP-- dataset gets no label of its own." },
    ],
  },
  {
    slug: "variables",
    legend: "Plain = variable · \" / \" joins variables in one box · \"when\" ties a result to its test.",
    cheatSheet: [
      { field: "Adverse event: ____________", boxes: [{ text: "AETERM", fill: BLUE }], rule: 0 },
      { field: "Total score: ______", boxes: [{ text: "QSORRES / QSSTRESC", fill: BLUE }], rule: 1 },
      { field: "Route: ☐ Oral ☐ IV", boxes: [{ text: "CMROUTE = ORAL", fill: BLUE }], rule: 2 },
      { field: "Glucose: ______ mg/dL", boxes: [{ text: "LBORRES when LBTESTCD = GLUC", fill: BLUE }], rule: 3 },
    ],
    summary: "Variable names, \" / \" separators, values without quotes, and \"when\" conditions.",
    tag: "LBORRES when LBTESTCD = …",
    title: "Variables and conditions",
    rules: [
      {
        text: "Variable annotations are black text, not bold, with variable names in capitals.",
        examples: [{ text: "AETERM", fill: BLUE }],
      },
      {
        text: "Several variables in one box are separated by \" / \".",
        examples: [{ text: "QSORRES / QSSTRESC", fill: BLUE }],
      },
      {
        text: "Write values without quotes.",
        examples: [{ text: "CMROUTE = ORAL", fill: BLUE }],
      },
      {
        text: "A result that depends on another variable uses \"when\": <variable> when <variable> = <value>.",
        examples: [{ text: "LBORRES when LBTESTCD = GLUC", fill: BLUE }],
      },
      { text: "Keep each box to one domain." },
    ],
  },
  {
    slug: "not-submitted",
    legend: "Solid = collected · dashed = not collected, or a note · [NOT SUBMITTED] = collected but not submitted.",
    cheatSheet: [
      { field: "Reviewer initials: ______", boxes: [{ text: "[NOT SUBMITTED]", fill: BLUE }], rule: 0 },
      { field: "Chemistry panel", boxes: [{ text: "LBCAT = CHEMISTRY", fill: BLUE, dashed: true }], rule: 1 },
      { field: "Glucose: ______ mg/dL", boxes: [{ text: "Each test is a separate LB record", fill: BLUE, dashed: true }], rule: 2 },
    ],
    summary: "[NOT SUBMITTED], dashed borders for derived data, and how to write notes.",
    tag: "[NOT SUBMITTED]",
    title: "Not submitted & notes",
    rules: [
      {
        text: "Data collected on the CRF but not submitted is annotated exactly [NOT SUBMITTED].",
        examples: [{ text: "[NOT SUBMITTED]", fill: BLUE }],
      },
      {
        text: "Data that is not collected on the page (derived or assigned) has a dashed border. Collected data has a solid border.",
        examples: [{ text: "LBCAT = CHEMISTRY", fill: BLUE, dashed: true }],
      },
      {
        text: "Notes have a dashed border and are written in sentence case, with variable and dataset names in capitals.",
        examples: [{ text: "Each test is a separate LB record", fill: BLUE, dashed: true }],
      },
      { text: "Don't annotate sponsor-internal operational fields." },
    ],
  },
  {
    slug: "supplemental-qualifiers",
    legend: "QNAM in SUPPxx = supplemental qualifier, in its parent domain's colour · RELREC = link between records.",
    cheatSheet: [
      { field: "Treatment emergent? ☐ Yes ☐ No", boxes: [{ text: "AETRTEM in SUPPAE", fill: BLUE }], rule: 0 },
      { field: "Related medication (ref #): ______", boxes: [{ text: "RELREC when CMSPID = AESPID", fill: YELLOW }], rule: 2 },
    ],
    summary: "Fields with no standard variable, and relationships between records.",
    tag: "QNAM in SUPPxx",
    title: "SUPPQUAL & RELREC",
    rules: [
      {
        text: "A field with no standard variable goes to a supplemental qualifier: QNAM in SUPPxx.",
        examples: [{ text: "AETRTEM in SUPPAE", fill: BLUE }],
      },
      { text: "It takes its parent domain's colour and needs no domain label." },
      {
        text: "A relationship between records is annotated RELREC when <variable> = <variable>.",
        examples: [{ text: "RELREC when CMSPID = AESPID", fill: YELLOW }],
      },
    ],
  },
  {
    slug: "style-and-placement",
    legend: "Domain colours are used in this order · each box sits right next to its field.",
    cheatSheet: [
      { field: "Adverse event: ____________", boxes: [{ text: "AETERM", fill: BLUE }], rule: 2 },
      {
        field: "Domain colours:",
        boxes: [
          { text: "1st domain", fill: BLUE },
          { text: "2nd domain", fill: YELLOW },
          { text: "3rd domain", fill: GREEN },
          { text: "4th domain", fill: ORANGE },
        ],
        rule: 1,
      },
    ],
    summary: "Font size, one fill colour per domain, and where each box goes.",
    tag: "12 pt · colours",
    title: "Style and placement",
    rules: [
      { text: "Use a 12 pt font unless there is a reason not to." },
      {
        text: "Each domain on a page has one fill colour, used for its label and all its variables. Different domains use different colours, taken in this order:",
        examples: [
          { text: "1st domain", fill: BLUE },
          { text: "2nd domain", fill: YELLOW },
          { text: "3rd domain", fill: GREEN },
          { text: "4th domain", fill: ORANGE },
        ],
      },
      { text: "Put each box right next to the field it maps to, never in the side margins." },
      { text: "Don't cover the CRF text, and don't let boxes overlap each other or run off the page." },
    ],
  },
];

export function getGuidelinePage(slug: string): GuidelinePage | undefined {
  return MSG_GUIDELINE_PAGES.find((page) => page.slug === slug);
}

/** Rough reading time of a page in minutes (200 words a minute, at least 1). */
export function readingMinutes(page: GuidelinePage): number {
  const words = page.rules
    .flatMap((rule) => [rule.text, ...(rule.examples ?? []).map((e) => e.text)])
    .join(" ")
    .split(/\s+/).length;
  return Math.max(1, Math.round(words / 200));
}

/** Pages the student has opened, kept in this browser only (no database). */
const READ_KEY = "crf-lab:guidelines-read";

export function loadReadGuidelines(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(READ_KEY) ?? "[]");
    return Array.isArray(raw)
      ? raw.filter((slug): slug is string => typeof slug === "string" && !!getGuidelinePage(slug))
      : [];
  } catch {
    return [];
  }
}

export function markGuidelineRead(slug: string): void {
  if (typeof window === "undefined") return;
  try {
    const read = loadReadGuidelines();
    if (!read.includes(slug)) window.localStorage.setItem(READ_KEY, JSON.stringify([...read, slug]));
  } catch {
    // Storage blocked: the read marks are lost, nothing else.
  }
  readListeners.forEach((listener) => listener());
}

export function resetReadGuidelines(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(READ_KEY);
  } catch {
    // Storage blocked: nothing was saved anyway.
  }
  readListeners.forEach((listener) => listener());
}

const readListeners = new Set<() => void>();

/** Subscribe to read-mark changes (for useSyncExternalStore). */
export function subscribeReadGuidelines(listener: () => void): () => void {
  readListeners.add(listener);
  return () => readListeners.delete(listener);
}
