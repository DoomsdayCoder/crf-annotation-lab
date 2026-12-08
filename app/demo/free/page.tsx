import { SiteNav } from "@/components/site/site-nav";
import { CrfAnnotationPanel } from "@/components/crf/crf-annotation-panel";
import { getCrfForms, getCrfRuleRefs } from "@/lib/crf-grading/forms";
import { gradeCrfSubmission } from "@/lib/crf-grading/grade";
import { getCrfFieldNames } from "@/lib/crf-grading/guided";
import { DEMO_FREE_CRF as crf } from "@/lib/crf-lab/demo";

/** Hidden demo for recording the free-mode video. Linked from nowhere. */
export default function DemoFreePage() {
  const forms = getCrfForms(crf.formIds);

  // Same starting report as the real free page: every field missing, 0%.
  const initialReports = gradeCrfSubmission({
    formIds: crf.formIds,
    forms: {},
    geometry: {},
  }).map((empty) => ({
    ...empty,
    score: { overall: 0, l1: 0, l2Hard: 0, l2SoftAndL3: 0, l1Total: empty.score.l1Total },
    parseErrors: [],
    conventions: [],
    layout: [],
  }));

  const fieldNames = Object.assign({}, ...crf.formIds.map((id) => getCrfFieldNames(id)));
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
        crf={crf}
      />
    </main>
  );
}
