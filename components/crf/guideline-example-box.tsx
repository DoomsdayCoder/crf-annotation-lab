import type { GuidelineExample } from "@/lib/crf-lab/guidelines";
import { cn } from "@/lib/utils";

/** A sample annotation box: black text on the domain fill, solid or dashed border. */
export function GuidelineExampleBox({
  example,
  className,
}: {
  example: GuidelineExample;
  className?: string;
}) {
  return (
    <span
      className={cn("inline-block px-1.5 py-0.5 text-black", className)}
      style={{
        background: `rgb(${example.fill})`,
        border: `1px ${example.dashed ? "dashed" : "solid"} black`,
        fontWeight: example.bold ? 700 : 400,
        fontSize: "12pt",
      }}
    >
      {example.text}
    </span>
  );
}
