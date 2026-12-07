"use client";

import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

/**
 * Strips react-markdown's mdast `node` prop (present on every element
 * component's props) so it is never spread onto a real DOM element -- `node`
 * is deleted from a shallow copy rather than destructured into a named
 * binding, since react-markdown's node object carries no properties any of
 * these renderers use.
 */
function omitNode<T extends { node?: unknown }>(props: T): Omit<T, "node"> {
  const rest: T = { ...props };
  delete (rest as { node?: unknown }).node;
  return rest;
}

/**
 * Maps GFM markdown elements onto the project's shadcn primitives and the
 * UI-SPEC's typography/spacing tokens.
 */
const components: Components = {
  p: (props) => <p className="mt-4 leading-relaxed whitespace-pre-wrap" {...omitNode(props)} />,
  ul: (props) => <ul className="mt-4 list-disc pl-4 leading-relaxed" {...omitNode(props)} />,
  ol: (props) => <ol className="mt-4 list-decimal pl-4 leading-relaxed" {...omitNode(props)} />,
  li: (props) => <li className="mt-1" {...omitNode(props)} />,
  h1: (props) => <h1 className="mt-4 font-bold" {...omitNode(props)} />,
  h2: (props) => <h2 className="mt-4 font-bold" {...omitNode(props)} />,
  h3: (props) => <h3 className="mt-4 font-bold" {...omitNode(props)} />,
  h4: (props) => <h4 className="mt-4 font-bold" {...omitNode(props)} />,
  h5: (props) => <h5 className="mt-4 font-bold" {...omitNode(props)} />,
  h6: (props) => <h6 className="mt-4 font-bold" {...omitNode(props)} />,
  code: ({ className, ...props }) => (
    <code className={cn("rounded bg-muted px-1 py-0.5 font-mono", className)} {...omitNode(props)} />
  ),
  pre: (props) => (
    <pre
      className="mt-4 overflow-x-auto rounded-md bg-muted p-3 font-mono text-sm [&_code]:bg-transparent [&_code]:p-0"
      {...omitNode(props)}
    />
  ),
  table: (props) => (
    <div className="mt-4">
      <Table {...omitNode(props)} />
    </div>
  ),
  thead: (props) => <TableHeader {...omitNode(props)} />,
  tbody: (props) => <TableBody {...omitNode(props)} />,
  tr: (props) => <TableRow {...omitNode(props)} />,
  th: (props) => <TableHead {...omitNode(props)} />,
  td: (props) => <TableCell {...omitNode(props)} />,
  a: (props) => <a className="underline underline-offset-4" {...omitNode(props)} />,
  blockquote: (props) => (
    <blockquote className="mt-4 border-l-2 pl-4 text-muted-foreground" {...omitNode(props)} />
  ),
  hr: (props) => <hr className="mt-4 border-t" {...omitNode(props)} />,
};

/**
 * The single react-markdown call site for every piece of lesson markdown --
 * text blocks, slides, instructions, hints, interview questions (D-07
 * reversibility: swapping renderers later touches only this file).
 *
 * Security (D-07 / T-04-05 / T-04-06): no raw-HTML plugin is configured, so
 * raw HTML in authored markdown (a `<script>` tag, an `<img onerror>`) is
 * never parsed into a DOM element -- it is escaped as plain text instead.
 * react-markdown's default URL sanitizer is also left untouched (no custom
 * URL-transform prop passed), so unsafe link schemes such as `javascript:`
 * are stripped from link targets. Leaving both alone IS the security
 * control -- do not add the raw-HTML plugin and do not override the URL
 * transform.
 */
export function LessonMarkdown({
  markdown,
  className,
}: {
  markdown: string;
  className?: string;
}) {
  return (
    <div className={cn("[&>*:first-child]:mt-0", className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {markdown}
      </ReactMarkdown>
    </div>
  );
}
