/**
 * Free annotation mode: ONE multi-page CRF (cover + ten pages), annotated
 * by the student and graded together with one Submit.
 *
 * Each annotated page is a form in forms.json (P02..P11 = pages 2..11 of the
 * CRF; page 1 is the read-only cover). Pages are grouped into the sections
 * the left panel shows in its accordion: one group per SDTM domain area, the
 * continued pages sitting with their section. Safe to import from client
 * code (no answer-key data here).
 */

/** The id the grading endpoint takes to mean "the whole free CRF". */
export const FREE_CRF_ID = "free";

export interface FreeCrfSection {
  id: string;
  /** Plain section name for the accordion. No domain codes: choosing them is the exercise. */
  title: string;
  /** Pages (form ids) in this section, in CRF order. */
  formIds: readonly string[];
}

export const FREE_CRF_SECTIONS: readonly FreeCrfSection[] = [
  { id: "enrollment", title: "Enrollment", formIds: ["P02"] },
  { id: "demographics", title: "Demographics", formIds: ["P03"] },
  { id: "vital-signs", title: "Vital Signs", formIds: ["P04", "P05"] },
  { id: "medical-history", title: "Medical History", formIds: ["P06"] },
  { id: "adverse-events", title: "Adverse Events", formIds: ["P07", "P08"] },
  { id: "con-meds", title: "Con Meds", formIds: ["P09", "P10"] },
  { id: "end-of-study", title: "End of Study", formIds: ["P11"] },
];

export const FREE_CRF_FORM_IDS: readonly string[] = FREE_CRF_SECTIONS.flatMap((s) => s.formIds);

/** Running header / footer text printed on every CRF page. */
export const FREE_CRF_CHROME = {
  header: "CRF annotation Lab · Study LAB-101 · Case Report Form (CRF)",
  footer: "Study LAB-101",
  /** "Form n of 7": the seven forms; a continued page repeats its form number. */
  total: 7,
};

/** Page 1: company name and study details. Read only, never annotated. */
export const FREE_CRF_COVER = {
  heading: "CRF annotation Lab",
  title: "Case Report Form (CRF)",
  subtitle: "Blank case report form for SDTM annotation practice",
  info: [
    { label: "Sponsor", value: "CRF annotation Lab" },
    { label: "Study", value: "LAB-101" },
    {
      label: "Protocol title",
      value: "A simple training study for learning SDTM annotation of case report forms",
    },
    { label: "Phase", value: "Phase II (training example)" },
    { label: "CRF version", value: "Version 1.0" },
    { label: "Version date", value: "08-DEC-2026" },
  ],
  guidelinesTitle: "About this CRF",
  guidelines: [
    "This CRF is a fictional training example. It is not linked to a real study, product or subject.",
  ],
};

/** Everything the free workspace needs to show one multi-page CRF. */
export interface FreeCrfConfig {
  /** The id the grading endpoint takes for this CRF. */
  id: string;
  /** localStorage key of this CRF's draft. */
  draftKey: string;
  sections: readonly FreeCrfSection[];
  formIds: readonly string[];
  chrome: { header: string; footer: string; total: number };
  cover: typeof FREE_CRF_COVER;
}

/** The real free CRF; the workspace uses it unless it is given another config. */
export const FREE_CRF: FreeCrfConfig = {
  id: FREE_CRF_ID,
  draftKey: "crf-lab:annotations:free",
  sections: FREE_CRF_SECTIONS,
  formIds: FREE_CRF_FORM_IDS,
  chrome: FREE_CRF_CHROME,
  cover: FREE_CRF_COVER,
};

/** The accordion group a form (or an anchor id such as "P04_HEIGHT") belongs to. */
export function freeSectionOf(
  formOrAnchorId: string,
  sections: readonly FreeCrfSection[] = FREE_CRF_SECTIONS
): FreeCrfSection | undefined {
  const formId = formOrAnchorId.split("_")[0];
  return sections.find((s) => s.formIds.includes(formId));
}
