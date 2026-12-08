/**
 * The CRF pages this lab ships with. This list IS the lab's scope: only
 * these forms are kept in lib/crf-grading/data/forms.json, and they are
 * the only pages answer-key.json grades. Adding a page means adding its
 * form to forms.json AND writing its answer-key entries first.
 *
 * Safe to import from client code (no answer-key data here).
 */
export interface CrfLabPage {
  /** Form id in forms.json / answer-key.json, e.g. "F03". Also the URL segment. */
  formId: string;
  /** Name shown to the student instead of the formId, e.g. "Form-2". */
  label: string;
  /** Short title shown on the home page and above the instructions. */
  title: string;
  /** SDTM domains the page maps to (answer-key `_pageDomains`). */
  domains: string[];
  /** Instruction paragraphs (markdown), shown in the left pane. */
  instructions: string[];
}


const HOW_TO =
  "Pick Annotate in the toolbar, click the page to place a box, and type the annotation. A domain label such as \"DM (Demographics)\" goes on the page, variables go on their field, and anything else becomes a note. Drag a box's handle onto the field, option or column it belongs to. As on a real annotated CRF, each box goes right next to the field it describes: a box left in the side margins or away from its field is moved back beside it.";

const SUBMITTING =
  "Submit annotations to grade the page. You can revise and resubmit as often as you like. Your annotations are saved in this browser only.";

export const CRF_LAB_PAGES: readonly CrfLabPage[] = [
  {
    formId: "F01",
    label: "Form-1",
    title: "Enrollment / Screening",
    domains: ["DM", "DS"],
    instructions: [
      "You are annotating Form-1, Enrollment / Screening, from a pediatric study's case report form. Label the page with its domains, then map each field to the SDTM variable it is submitted as.",
      `${HOW_TO} This page feeds two domains: subject-level facts go to DM, while informed consent is a disposition event in DS. Fields that are collected but not submitted are annotated as NOT SUBMITTED.`,
      SUBMITTING,
    ],
  },
  {
    formId: "F03",
    label: "Form-2",
    title: "Demographics",
    domains: ["DM"],
    instructions: [
      "You are annotating Form-2, Demographics, from a pediatric study's case report form. Label the page with its domain, then map each field to the SDTM variable it is submitted as.",
      `${HOW_TO} Race other, specify has no standard DM variable, so annotate it as a supplemental qualifier that names its SUPP dataset.`,
      SUBMITTING,
    ],
  },
  {
    formId: "F08",
    label: "Form-3",
    title: "Vital Signs",
    domains: ["VS"],
    instructions: [
      "You are annotating Form-3, Vital Signs, from a pediatric study's case report form. Label the page with its domain, then map each field to the SDTM variable it is submitted as.",
      `${HOW_TO} VS is a findings domain: each measurement is a result (VSORRES, with its unit in VSORRESU) qualified by the test code it belongs to, for example VSORRES when VSTESTCD = SYSBP.`,
      SUBMITTING,
    ],
  },
];

export function getCrfLabPage(formId: string): CrfLabPage | undefined {
  return CRF_LAB_PAGES.find((page) => page.formId === formId);
}
