# Decision log

## 2026-12-06: Trimmed to CRF lab scope

The folder started as a full copy of a larger Next.js learning platform ("rprecise" v0.51:
Postgres/Prisma, Better Auth, courses, quizzes, fill-in-the-blanks, an in-browser R IDE on
WebR, video lectures, PDF certificates). The user approved a keep/remove list to meet the
project's scope rules: **no database** and **only the chosen CRF pages**.

**Chosen pages:** F01 Enrollment / Screening, F03 Demographics, F08 Vital Signs. These are the
only pages the existing answer key grades. The other 37 forms were dropped from `forms.json`.

**Removed:** `prisma/` (schema, migrations, seeds), generated Prisma client, `lib/data/`,
auth (`lib/auth*`, sign-in, session refresh), all course/module/lesson routes and shell,
quizzes, fill-blanks, hints, slide decks, WebR/R IDE (`lib/webr`, `components/ide`,
`instrumentation.ts`, webr patch), video, certificates, maintenance `scripts/`, unused shadcn
components, Next starter SVGs, and the tests for all of those. Dependencies dropped: Prisma,
pg, better-auth, webr, monaco, react-pdf, qrcode, tanstack-table, react-resizable-panels,
patch-package, tsx, cn.

**Replaced:**
- Lesson route + DB-backed submit (`/api/lesson/[lessonId]/crf-submit`) became
  `/lab/[formId]` + stateless `/api/crf/[formId]/grade`.
- Saved attempts in Postgres became browser `localStorage` drafts.
- Lesson instructions from the DB seed moved to `lib/crf-lab/pages.ts`.
- "Lesson complete" state removed (no progress tracking without a DB).

**Backup:** the untouched original is in the project files as
`trim-scope/full-copy-backup-2026-12-06.tgz` (and `full-copy-backup.tgz` in the folder root,
git-ignored). It includes the full 40-form `forms.json`.

**Verified after the trim:** 13 test files / 266 tests pass, `tsc --noEmit` clean, lint
clean, `next build` succeeds (routes `/`, `/lab/F01`, `/lab/F03`, `/lab/F08`,
`/api/crf/[formId]/grade`).

## 2026-12-06: Guided fill-in-the-blanks mode

Requested by the user: demo CRFs for supervised learning where the annotation boxes are already
placed, locked, and the student types the right text.

- **Demo pages:** guided versions of the three existing pages (F01, F03, F08) at
  `/lab/<formId>/guided`, next to free annotation. No new forms, so the scope rules are unchanged.
- **Boxes come from the answer key's structure, never its answers.** The box layout reveals, by
  design, which fields are graded, each field's domain (fill colour), whether it is collected
  (border) and how many boxes the answer needs. Variable names and values stay server-side.
- **Grading:** unchanged grader and endpoint. Boxes are pre-styled to MSG, so a fully correct page
  scores 100% and the score reflects the typed text.
- **Feedback:** each box is marked correct / partly right / wrong / format problem / missing, plus
  the usual report. Correct answers are not revealed.

## 2026-12-06: Annotations sit next to their fields

User feedback with a reference aCRF (BPRS-A): annotations are drawn right beside the question,
date field or response options they map to, not in a column at the side of the page.

- **Guided mode:** boxes moved from the right gutter into the free space right after each field's
  text or input, on the same line. Domain labels sit beside the form title.
- **Free mode:** a box dropped in a side margin, or far from its field, is moved back beside it
  (within 24 px) with a short message. Implemented in the panel wrapper; vendor `layer.js` untouched.
- **Guided left panel (user request):** shows only the numbered list of boxes to fill in, with
  progress and per-box results. No instructions, hints or format guide there.

## 2026-12-07: Toolbar restructure

User request: two tools instead of four, no undo/redo, and shadcn studio "Color Picker 1".

- **Select + Annotate:** Domain / Variable / Note became one "Annotate" tool. The kind the grader
  needs comes from the typed text (`crfKindFromText` in `lib/crf-annotation-toolbar.ts`, mirroring
  the grader parser): "DM (Demographics)" is a domain label (anchored to the page), prose is a note,
  anything else is a variable. Re-typing a box re-derives its kind. Done in the panel wrapper.
- **No undo/redo:** buttons, Ctrl+Z/Ctrl+Y and the store's undo/redo/canUndo/canRedo removed.
  `store.checkpoint()` stays as a plain notify because vendor `layer.js` calls it.
- **Colours:** fill and text colour use Color Picker 1
  (`components/shadcn-studio/color-picker/color-picker-01.tsx` + `components/ui/color-picker.tsx`)
  in a popover. The MSG palette is the fill picker's saved colours. The opacity slider is left out
  because annotation colours have no alpha.
- **Font size (2026-12-07):** a Select of common sizes (8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32,
  36, user's choice) instead of a number box.

## 2026-12-07: Free-mode results move to the left panel

User request: no slide-in report panel. The left panel is static (no collapse) and shows the grade
and full results of the last submit (before any submit: the same view at 0%, nothing graded). They
stay visible while editing (user's choice; "Show on page"
lets the learner see what is still missing). The instructions text, the small score next to Submit
and a short-lived "What to annotate" count section were removed.

## 2026-12-07: Free-mode left panel redesign ("inspector")

From the user's spec: sticky score bar (progress bar, % pill; below it chips "Mapping x/n", "Conventions n", "Layout n" (user renamed L1/L2/L3); "x / n mapped"),
tabs Mapping / Conventions / Layout with counts (Conventions badge red for hard, amber for soft),
All / Missing / Mapped filter pills, compact rows (status dot, plain field name, the learner's
mapped value only once mapped, Locate button), fixed dark colour tokens. The "?" hint was dropped
(user's choice) because the field name is always visible. Clicking a row scrolls to the field and
selects its annotation; selecting an annotation on the CRF highlights its row. Built by
`lib/crf-annotation-inspector.ts`; the guided page keeps the old report. Dot/value colour follows
the result (green correct, amber partial, red wrong), my reading of "emerald for mapped".

## 2026-12-08: Free mode becomes one multi-page CRF

User request (all five choices approved): instead of separate free pages, one CRF close to a real
one: a cover page ("CRF annotation Lab", study LAB-101, read only) plus ten pages from the annotated
reference PDF (Enrollment/Eligibility DS+IE, Demographics, Vital Signs x2, Medical History, Adverse
Events x2, Con Meds x2, End of Study). Content and key come from the reference's `crf-annotated.json`.

- **Grading:** one Submit for the whole CRF; score = mean of the ten pages; each accordion item shows
  the mean of its own pages. A page with nothing on it still counts (it fails its domain-label rule),
  so skipping pages is penalised.
- **Data:** pages are forms P02-P11 in `forms.json` (page n of the CRF = P0n), keys in
  `answer-key.json`, `IE` added to `validDomains`. The old free pages for F01/F03/F08 are gone; guided
  mode keeps using F01/F03/F08 unchanged. Old free drafts are not carried over (nothing was live).
- **Left panel:** same inspector, rows regrouped into a shadcn Accordion (`components/ui/accordion.tsx`,
  hand-written in the shadcn Base UI style because the registry was unreachable) by CRF section, SUPP-- rows
  would sit inside their parent section. Headings use plain names, not domain codes, so the panel doesn't
  give the domains away. Rebuilt in React instead of an HTML string.
- **Home:** the Free step's card opens `/lab` directly.
- **Reference text the parser can't read** is keyed in a readable form: `DSTERM = DSDECOD = "X"` as two
  boxes, `IEORRES = "N" ... / "Y" ...` as `IEORRES`, `MHENRTPT = "ONGOING" when Y` as
  `MHENRTPT = "ONGOING"`, `SUBJID (see DM)` as `SUBJID`.
- **Not done (not asked):** page navigation controls, continued pages numbering their log rows from 6
  (the renderer numbers from 1; the table's note says "continued").
