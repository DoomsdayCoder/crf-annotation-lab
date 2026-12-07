import Link from "next/link";
import { notFound } from "next/navigation";
import { CrfGuidedPanel } from "@/components/crf/crf-guided-panel";
import { getCrfForms, getCrfRuleRefs } from "@/lib/crf-grading/forms";
import { getCrfFieldNames, getGuidedBlanks } from "@/lib/crf-grading/guided";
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
    <main className="flex h-screen flex-col">
      <header className="flex flex-shrink-0 items-center gap-3 border-b px-4 py-2 text-sm">
        <Link href="/" className="font-semibold hover:underline">
          CRF Annotation Lab
        </Link>
        <span className="text-muted-foreground">/</span>
        <span>
          {page.formId} {page.title}
        </span>
        <span className="rounded bg-primary/15 px-1.5 py-0.5 text-xs text-primary">Guided</span>
        <Link href={`/lab/${page.formId}`} className="ml-auto text-muted-foreground hover:underline">
          Switch to free annotation
        </Link>
      </header>
      <CrfGuidedPanel
        key={page.formId}
        page={page}
        form={form}
        blanks={getGuidedBlanks(page.formId)}
        ruleRefs={getCrfRuleRefs()}
        fieldNames={getCrfFieldNames(page.formId)}
      />
    </main>
  );
}
