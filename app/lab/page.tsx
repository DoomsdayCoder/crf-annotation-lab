import { SiteNav } from "@/components/site/site-nav";
import { CrfAnnotationPanel } from "@/components/crf/crf-annotation-panel";
import { getCrfForms, getCrfRuleRefs } from "@/lib/crf-grading/forms";
import { gradeCrfSubmission } from "@/lib/crf-grading/grade";
import { getCrfFieldNames } from "@/lib/crf-grading/guided";
import { FREE_CRF_FORM_IDS } from "@/lib/crf-lab/free-crf";

/** Free annotation: the whole multi-page CRF in one workspace. */
export default function FreeLabPage() {
  const forms = getCrfForms(FREE_CRF_FORM_IDS);

  // What the left panel shows before any submit: every expected field
  // unmapped (from grading an empty CRF), the grade at 0%, nothing else.
  // Unannotated rows carry no answer-key details (see toClientSafeMappingRow).
  const initialReports = gradeCrfSubmission({
    formIds: FREE_CRF_FORM_IDS,
    forms: {},
    geometry: {},
  }).map((empty) => ({
    ...empty,
    score: { overall: 0, l1: 0, l2Hard: 0, l2SoftAndL3: 0, l1Total: empty.score.l1Total },
    parseErrors: [],
    conventions: [],
    layout: [],
  }));

  const fieldNames = Object.assign({}, ...FREE_CRF_FORM_IDS.map((id) => getCrfFieldNames(id)));
  // Page 1 is the cover, so the annotated pages are numbered from 2.
  const pageTitles = Object.fromEntries(
    forms.map((form, i) => [form.formId, `Page ${i + 2}: ${form.title}`])
  );

  return (
    <main className="flex h-screen flex-col pt-14">
      <SiteNav
        crumbs={
          <>
            <span className="site-nav__sep">/</span>
            <span className="site-nav__crumb">Free annotation</span>
          </>
        }
      />
      <CrfAnnotationPanel
        forms={forms}
        ruleRefs={getCrfRuleRefs()}
        initialReports={initialReports}
        fieldNames={fieldNames}
        pageTitles={pageTitles}
      />
    </main>
  );
}
