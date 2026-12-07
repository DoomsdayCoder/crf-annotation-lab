import "server-only";

import formsData from "./data/forms.json";
import rulesData from "./data/msg-rules.json";
import type { CrfFormData, CrfRuleCatalog } from "@/lib/types/crf-annotation";

/**
 * Server-only CRF form-page data and MSG rule-reference lookups. Form data
 * and rule refs are not secret (RESEARCH.md Architectural Responsibility
 * Map) but stay server-side so the 40-form file never enters a client
 * bundle directly, and a lesson's page data is only ever resolved for the
 * lesson's own accessible, authored formIds.
 */

const FORMS_BY_ID = new Map<string, CrfFormData>(
  (formsData.forms as CrfFormData[]).map((form) => [form.formId, form])
);

/**
 * Looks each id up in the forms array, returning them in the given order.
 * Throws for a missing id -- a lesson authoring a formId that doesn't exist
 * is an authoring error, never silently dropped.
 */
export function getCrfForms(formIds: readonly string[]): CrfFormData[] {
  return formIds.map((formId) => {
    const form = FORMS_BY_ID.get(formId);
    if (!form) throw new Error(`Unknown CRF form id: ${formId}`);
    return form;
  });
}

/** Rule id (e.g. "R-DOM-01" or "L-OVER-01") -> that rule's client-safe info:
 *  its MSG reference string (e.g. "MSG §3.1.2 #1") and its authored
 *  description (D-07). Layout (L-*) rules carry no published MSG section
 *  number, so `ref` is absent for them -- never a key mapped to an
 *  empty/placeholder string. Every rule in msg-rules.json gets an entry;
 *  each is built field by field from `rule.ref`/`rule.description` only,
 *  never by spreading the raw rule object, which would leak scoring data
 *  (severity, weights, layout thresholds, validDomains, palette) into the
 *  pre-submit client payload. */
export function getCrfRuleRefs(): CrfRuleCatalog {
  const rulesMap = rulesData.rules as Record<string, { ref?: string; description?: string }>;
  const catalog: CrfRuleCatalog = {};
  for (const [id, rule] of Object.entries(rulesMap)) {
    if (typeof rule.description !== "string" || rule.description.length === 0) {
      throw new Error(`CRF rule ${id} has no description`);
    }
    catalog[id] =
      typeof rule.ref === "string"
        ? { ref: rule.ref, description: rule.description }
        : { description: rule.description };
  }
  return catalog;
}
