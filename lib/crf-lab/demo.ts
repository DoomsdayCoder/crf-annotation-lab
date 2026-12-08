/**
 * Hidden demo forms, used only to record the tutorial videos. They live at
 * /demo/guided and /demo/free, are linked from nowhere on the site, and are
 * in no list the real lab uses (CRF_LAB_PAGES, FREE_CRF_*): no home card, no
 * learning-path or unlock effect. Their drafts use their own localStorage keys.
 *
 * Safe to import from client code (no answer-key data here).
 */
import type { CrfLabPage } from "@/lib/crf-lab/pages";
import type { FreeCrfConfig } from "@/lib/crf-lab/free-crf";

/** The guided demo: one page, graded through /api/crf/D01/grade. */
export const DEMO_GUIDED_PAGE: CrfLabPage = {
  formId: "D01",
  label: "Demo",
  title: "Study Drug Administration",
  domains: ["EX"],
  instructions: [],
};

/** The free demo: a cover and two pages, graded through /api/crf/demo-free/grade. */
export const DEMO_FREE_ID = "demo-free";

const DEMO_FREE_SECTIONS = [
  { id: "protocol-deviations", title: "Protocol Deviations", formIds: ["D02"] },
  { id: "procedures", title: "Procedures", formIds: ["D03"] },
] as const;

export const DEMO_FREE_CRF: FreeCrfConfig = {
  id: DEMO_FREE_ID,
  draftKey: "crf-lab:annotations:demo-free",
  sections: DEMO_FREE_SECTIONS,
  formIds: DEMO_FREE_SECTIONS.flatMap((s) => s.formIds),
  chrome: {
    header: "CRF annotation Lab · Study DEMO-001 · Case Report Form (CRF)",
    footer: "Study DEMO-001",
    total: 2,
  },
  cover: {
    heading: "CRF annotation Lab",
    title: "Case Report Form (CRF)",
    subtitle: "Demo case report form for SDTM annotation practice",
    info: [
      { label: "Sponsor", value: "CRF annotation Lab" },
      { label: "Study", value: "DEMO-001" },
      { label: "Protocol title", value: "A demo study used to record the tutorial videos" },
      { label: "CRF version", value: "Version 1.0" },
    ],
    guidelinesTitle: "About this CRF",
    guidelines: [
      "This CRF is a fictional demo. It is not linked to a real study, product or subject.",
    ],
  },
};

/** The ids the grading endpoint accepts for the demos (and what each grades). */
export function demoFormIds(id: string): readonly string[] | undefined {
  if (id === DEMO_GUIDED_PAGE.formId) return [DEMO_GUIDED_PAGE.formId];
  if (id === DEMO_FREE_ID) return DEMO_FREE_CRF.formIds;
  return undefined;
}
