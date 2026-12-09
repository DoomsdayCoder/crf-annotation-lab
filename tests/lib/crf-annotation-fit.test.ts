import { describe, expect, it } from "vitest";
import { annotationFitWidth, FIT_MIN_W } from "@/lib/crf-annotation-fit";

const measure = (s: string) => s.length * 7;

describe("annotationFitWidth", () => {
  it("grows with the text, with no upper limit", () => {
    expect(annotationFitWidth("abcd", measure)).toBe(4 * 7 + 14);
    expect(annotationFitWidth("a".repeat(60), measure)).toBe(60 * 7 + 14);
    expect(annotationFitWidth("a".repeat(60), measure)).toBeGreaterThan(
      annotationFitWidth("a".repeat(16), measure)
    );
  });

  it("shrinks back when text is deleted", () => {
    expect(annotationFitWidth("abcdefgh", measure)).toBeGreaterThan(annotationFitWidth("abc", measure));
  });

  it("never goes below the minimum width", () => {
    expect(annotationFitWidth("", measure)).toBe(FIT_MIN_W);
  });
});
