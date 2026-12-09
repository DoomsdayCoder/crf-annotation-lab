import { notFound } from "next/navigation";
import { SiteNav } from "@/components/site/site-nav";
import { CrfGuidedPanel } from "@/components/crf/crf-guided-panel";
import { getCrfForms, getCrfRuleRefs } from "@/lib/crf-grading/forms";
import { getGuidedBlanks } from "@/lib/crf-grading/guided";
import { CRF_LAB_PAGES, getCrfLabPage } from "@/lib/crf-lab/pages";

export function generateStaticParams() {
  return CRF_LAB_PAGES.map((page) => ({ formId: page.formId }));
}

export const dynamicParams = false;

/** Guided (fill-in-the-blanks) version of a lab page: locked, pre-placed
 *  boxes; the student types the annotation text. */
export default async function GuidedLabPage({ params }: { params: Promise<{ formId: string }> }) {
  const { formId } = await params;
  const page = getCrfLabPage(formId);
  if (!page) notFound();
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
        ruleRefs={getCrfRuleRefs()}
      />
    </main>
  );
}
