import Link from "next/link";
import { notFound } from "next/navigation";
import { CrfAnnotationPanel } from "@/components/crf/crf-annotation-panel";
import { getCrfForms, getCrfRuleRefs } from "@/lib/crf-grading/forms";
import { gradeCrfSubmission } from "@/lib/crf-grading/grade";
import { getCrfFieldNames } from "@/lib/crf-grading/guided";
import { CRF_LAB_PAGES, getCrfLabPage } from "@/lib/crf-lab/pages";

export function generateStaticParams() {
  return CRF_LAB_PAGES.map((page) => ({ formId: page.formId }));
}

export const dynamicParams = false;

export default async function LabPage({ params }: { params: Promise<{ formId: string }> }) {
  const { formId } = await params;
  const page = getCrfLabPage(formId);
  if (!page) notFound();

  // What the left panel shows before any submit: every expected field
  // unmapped (from grading an empty page), the grade at 0%, nothing else.
  // Unannotated rows carry no answer-key details (see toClientSafeMappingRow).
  const [empty] = gradeCrfSubmission({ formIds: [page.formId], forms: {}, geometry: {} });
  const initialReport = {
    ...empty,
    score: { overall: 0, l1: 0, l2Hard: 0, l2SoftAndL3: 0, l1Total: empty.score.l1Total },
    mapping: empty.mapping,
    parseErrors: [],
    conventions: [],
    layout: [],
  };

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
        <Link
          href={`/lab/${page.formId}/guided`}
          className="ml-auto text-muted-foreground hover:underline"
        >
          Switch to guided practice
        </Link>
      </header>
      <CrfAnnotationPanel
        key={page.formId}
        page={page}
        forms={getCrfForms([page.formId])}
        ruleRefs={getCrfRuleRefs()}
        initialReport={initialReport}
        fieldNames={getCrfFieldNames(page.formId)}
      />
    </main>
  );
}
