import { SiteNav } from "@/components/site/site-nav";
import { CrfGuidedPanel } from "@/components/crf/crf-guided-panel";
import { getCrfForms } from "@/lib/crf-grading/forms";
import { getGuidedBlanks } from "@/lib/crf-grading/guided";
import { DEMO_GUIDED_PAGE as page } from "@/lib/crf-lab/demo";

/** Hidden demo for recording the guided-mode video. Linked from nowhere. */
export default function DemoGuidedPage() {
  const [form] = getCrfForms([page.formId]);

  return (
    <main className="flex h-screen flex-col pt-14">
      <SiteNav
        crumbs={
          <>
            <span className="site-nav__sep">/</span>
            <span className="site-nav__crumb">
              {page.label} {page.title}
            </span>
            <span className="site-nav__tag">Guided</span>
          </>
        }
      />
      <CrfGuidedPanel
        key={page.formId}
        page={page}
        form={form}
        blanks={getGuidedBlanks(page.formId)}
      />
    </main>
  );
}
