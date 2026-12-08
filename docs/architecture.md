# Architecture

## Request flow

1. `/` is the learning path; its Guided step lists the pages from `lib/crf-lab/pages.ts`, its Free
   step opens `/lab`.
2. `/lab` (statically generated) loads the ten CRF pages with `getCrfForms(FREE_CRF_FORM_IDS)`
   and the rule catalog with `getCrfRuleRefs()` on the server, then renders
   `CrfAnnotationPanel`. The answer key is not sent to the browser.
3. In the browser the panel:
   - renders the cover (`renderCover()`, read only) and every CRF page with `renderForm()`
     (`lib/crf-trainer/crf/renderer.js`) in one scroll,
   - creates an annotation store (`createStore(null)`) and restores the draft from
     `localStorage` (`lib/crf-lab/drafts.ts`, key `crf-lab:annotations:free`, all pages together),
   - mounts one annotation layer (`mountLayer()`) per page for drawing, dragging and anchoring boxes,
   - saves the draft to `localStorage` on every store change.
4. **Submit** builds a geometry snapshot of every page (`buildSnapshot()`) and POSTs
   `{ forms, geometry }` once to `/api/crf/free/grade`.
5. The route checks size/JSON, then `gradeLabSubmission("free", ...)` validates the shape
   (`lib/crf-grading/submission.ts`), refuses a blank submission, grades every page, and
   returns `{ score, reports }` (score = mean of the pages, one report per page) as client-safe
   views. Nothing is stored. A guided page posts to `/api/crf/<formId>/grade` as before.
6. The static left panel (`components/crf/crf-inspector.tsx`, model from
   `lib/crf-annotation-inspector.ts`) shows the score bar, tabs and filter pills, then one shadcn
   Accordion item per CRF section (`FREE_CRF_SECTIONS`) with that section's score and its rows or
   findings (kept while editing). A row or Locate scrolls to and flashes the field, and row <->
   annotation selection is synced (selecting an annotation opens its section).

**Placement rule (free mode):** annotations sit next to the field they describe, as on a real
annotated CRF. After every drop, arrow-key nudge, new box or draft restore,
`CrfAnnotationPanel` runs `placementFix()` (`lib/crf-lab/placement.ts`) on each box: it is pulled out
of the side margins into the CRF content area and, for a field annotation, back to within 24 px of
its field. The fix waits for pointerup (never mid-drag), and the toolbar
flashes a short message. `layer.js` itself is unchanged.

## Guided mode (`/lab/<formId>/guided`)

A fill-in-the-blanks version of each lab page for supervised practice.

1. On the server, `getGuidedBlanks(formId)` (`lib/crf-grading/guided.ts`) builds the boxes from
   `getCrfKeyOutline()`: one domain-label box per page domain, then one or more variable boxes per
   graded field (more than one when the answer mixes domains or assigned values, e.g. the consent
   question's DSTERM/DSDECOD and DSCAT). Each box carries its anchor, a label from forms.json and
   a correct MSG style (palette fill per domain, bold domain labels, dashed border when not
   collected). No expected text is included.
2. In the browser, `CrfGuidedPanel` renders the page with the same vendor renderer, measures the
   free space right after each field's text or input (its "slot": beside the title for domain
   labels, beside the bold label in a header cell, after the input in a field row) and places the
   boxes there with `layoutGuidedBoxes()` (`lib/crf-lab/guided.ts`), the way a real annotated CRF
   is drawn. Never in the side margins. Several boxes for one field sit side by side, or stacked
   when the cell is tall enough. The boxes are inputs in a React portal: they can't be moved,
   resized or deleted.
3. **Check answers** turns the typed boxes into ordinary annotations (`guidedAnnotations()`,
   anchorMethod `leader`/`page`) and POSTs them with a geometry snapshot to the same
   `/api/crf/<formId>/grade`. `guidedStatuses()` reads the report back onto each box
   (correct / partial / wrong / format / empty) and the usual report panel opens.
4. Typed text is saved in localStorage under `crf-lab:guided:<formId>`, separate from free mode.

## Data files (`lib/crf-grading/data/`)

- **forms.json**: `{ source, forms[] }`. Source CRF: `CRF_cHL_Pediatric_v1.1.2`. Each form has
  `formId`, `number`, `title`, `instructions`, `header` (system fields such as SUBJECT_ID)
  and `sections` (field tables and other layouts). Every field, option and column carries an
  `anchorId` such as `F03_SEX` or `F01_COUNTRY__CANADA`; annotations attach to these.
- **answer-key.json**: one entry per anchor: `domain`, `accept` (list of acceptable fact
  sets, e.g. `[{var:"VSORRES", ctx:{VSTESTCD:"SYSBP"}}]` or `{notSubmitted:true}`),
  `collected`, `optional`, `status`. Plus `_pageDomains` (F01: DM, DS; F03: DM; F08: VS),
  `_consistencyGroups` and `_varDomainHints`.
- **msg-rules.json**: rule catalog (`R-*` MSG convention rules with section refs, `L-*` layout
  rules), `weights`, recommended `palette`, `validDomains`, `layout` thresholds.

## Grader (`lib/crf-grading/grader/`)

Pure functions, no DOM: `grade(snapshot, answerKey, rules)`.

- `parser.js`: parses annotation text ("VSORRES when VSTESTCD = SYSBP", "RACEOTH in SUPPDM",
  "[NOT SUBMITTED]", "A / B").
- `canonical.js`: resolves anchors (option to parent field) and groups annotations.
- `mapping.js` (L1): did each field get an accepted variable mapping? correct / partial /
  inconsistent / missing / extra.
- `conventions.js` (L2): MSG rules: domain labels, bold/colour/font, separators, NOT SUBMITTED,
  SUPP, dashed borders, and so on. Hard and soft rules.
- `layout.js` (L3): overlaps, out-of-bounds, distance from anchor.

Score = weighted mix: L1 mapping 70%, L2 hard rules 25%, L2 soft + L3 layout 5%
(`msg-rules.json` `weights`).

## Key types (`lib/types/crf-annotation.ts`)

`CrfAnnotation` (`id`, `formId`, `kind` domain|variable|note, `text`, `anchorId`, `rect`,
`style`), `CrfAnnotationsByForm`, `CrfGeometry`, `CrfFormData`, `CrfReportView`,
`CrfSubmitResponse` (`score`, `reports`), `CrfRuleCatalog`.
