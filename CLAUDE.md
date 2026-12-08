# CRF Annotation Lab

College project: a small Next.js web app where a student annotates case report form (CRF)
pages with CDISC SDTM domains and variables, then gets an instant graded report checked
against an answer key and the CDISC Metadata Submission Guidelines (MSG) annotation rules.

It was cut down (2026-12-06) from a much larger learning platform. Only the CRF annotation
tool survives. See `docs/decisions.md` for what was removed and why.

## Scope rules (hard limits, do not break)

1. **No database.** No Prisma, Postgres, SQLite, ORM, or server-side persistence of any kind.
   Grading is stateless; a student's work is saved in browser `localStorage` only.
2. **Only the chosen CRF pages.** Guided mode: F01 Enrollment / Screening, F03 Demographics,
   F08 Vital Signs (`lib/crf-lab/pages.ts` is the list). Free mode: one multi-page CRF, a cover
   plus ten pages P02-P11 (`lib/crf-lab/free-crf.ts` lists them and their accordion sections).
   `forms.json` holds only these forms, and the answer key only grades these.
3. No login/accounts, courses, quizzes, video, R/WebR, certificates. They were deliberately
   removed; don't reintroduce them.

Ask the user before changing any of these.

## Commands

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # vitest (node env, no jsdom)
npm run lint
npm run build
```

Run `npm test`, `npx tsc --noEmit` and `npm run lint` before calling a change done.

## Folder map

```
app/
  page.tsx                      Home: the learning path
  lab/page.tsx                  Free annotation: the whole multi-page CRF in one workspace
  lab/[formId]/guided/page.tsx  Same page in guided fill-in-the-blanks mode (locked boxes)
  guidelines/page.tsx           MSG annotation guidelines (content in lib/crf-lab/guidelines.ts)
  api/crf/[formId]/grade/route.ts  POST: validate + grade, returns report, stores nothing
  layout.tsx, globals.css       Shell, Tailwind v4 + shadcn theme (dark)
components/
  crf/crf-annotation-panel.tsx  Workspace: mounts vendor renderer/layer, one submit for all pages
  crf/crf-inspector.tsx         Left panel: score, tabs, pills, one shadcn Accordion item per CRF section
  crf/crf-toolbar.tsx           React toolbar (Select / Annotate, Color Picker 1, bold, border, size)
  crf/crf-guided-panel.tsx      Guided workspace: renders the page, locked boxes layer, per-box feedback
  crf/guidelines-hub.tsx        /guidelines: topic list left, chosen topic right, read marks in localStorage, cheat sheet
  crf/styles/*.css              Vendor CSS, every selector scoped under .crf-trainer
  ui/                           shadcn components actually used (button, input, select, ...)
lib/
  crf-lab/pages.ts              THE list of guided lab pages + instructions text (client-safe)
  crf-lab/free-crf.ts           Free CRF: page ids, accordion sections, cover and running header (client-safe)
  crf-lab/grade-submission.ts   server-only: gradeLabSubmission(formId, body)
  crf-lab/drafts.ts             localStorage load/save of the free CRF's annotations (one key, all pages)
  crf-lab/guided.ts             Guided mode: box layout, typed text -> annotations, per-box status, drafts
  crf-lab/placement.ts          Free mode rule: boxes stay next to their field, never in the margins
  crf-lab/guidelines.ts         MSG guideline page text + example boxes (no answer-key data)
  crf-trainer/                  Vendor JS (renderer, annotation layer, store, report HTML)
  crf-grading/                  server-only grader + data (forms.json, answer-key.json, msg-rules.json)
  crf-grading/guided.ts         server-only: the guided boxes per page (structure from the key, no answers)
  crf-annotation-*.ts           Toolbar facade, workspace helpers, submission limits
  types/crf-annotation.ts       Shared types incl. client-safe report views
tests/lib/                      Vitest suites (grader port, grading, boundary, UI markup, lab)
docs/                           Architecture, data model, decision log
```

## Rules that matter when editing

- **Answer-key boundary:** nothing outside `lib/crf-grading/` may import it, except the
  allow-listed server files in `tests/lib/crf-boundary.test.ts`
  (`lib/crf-lab/grade-submission.ts`, `app/lab/page.tsx`,
  `app/lab/[formId]/guided/page.tsx`). Client components must
  never import `lib/crf-grading`. The API returns only the client-safe views built in
  `lib/crf-grading/grade.ts`; never spread raw grader output or rule objects into a response.
- **Vendor code is mounted, not rewritten:** `lib/crf-trainer/**` and
  `lib/crf-grading/grader/*.js` are plain JS ported from the original standalone trainer.
  Keep them framework-free and avoid editing them; adapt in the TS wrappers instead.
  `crf-annotation-panel.tsx` drives them imperatively through refs.
- **Guided mode** (`/lab/<formId>/guided`): the boxes come from `getGuidedBlanks()`, built from
  the answer key's structure only (`getCrfKeyOutline()` in `grade.ts`: anchors, domain, collected,
  optional, number of boxes). Never put expected text in a blank. Each box has the correct MSG
  style already, so an all-correct page scores 100% (`tests/lib/crf-guided.test.ts`). Answers go to
  the same grading endpoint as free mode. Guided drafts use their own localStorage key
  (`crf-lab:guided:<formId>`).
- **Annotations go next to their field**, never in the page's side margins (user decision,
  2026-12-06, matching real aCRFs). Guided boxes are placed in the free space after each field;
  free-mode boxes are moved back by `placementFix()`. Keep both when changing layout code.
- **CSS scoping:** every selector in `components/crf/styles/` starts with `.crf-trainer`
  (enforced by `tests/lib/crf-annotation-styles.test.ts`). Token overrides load last.
- **Free CRF:** page 1 is a read-only cover (no form id, never annotated). Each annotated page is a
  form P02-P11 in `forms.json` with its own answer-key entries and `_pageDomains`; the continued
  pages (P05, P08, P10) repeat their section's keys. One Submit posts every page to
  `/api/crf/free/grade`; the score is the mean of the pages, and each accordion item shows the mean
  of its own pages. `tests/lib/crf-free-crf.test.ts` proves the key is solvable (100% on every page).
  Key text the parser can't read is written in a parseable form (the reference PDF's
  `DSTERM = DSDECOD = "..."` and `... when Y` are split into separate boxes / dropped).
- **Hidden demo forms** (`lib/crf-lab/demo.ts`) exist only to record the tutorial videos:
  `/demo/guided` (form D01, guided) and `/demo/free` (cover + D02, D03, free; graded as `demo-free`).
  They reuse the same panels, are linked from nowhere, are in no real page list, and keep their
  drafts under their own keys (`crf-lab:guided:D01`, `crf-lab:annotations:demo-free`).
  Their key entries sit in `forms.json` / `answer-key.json` next to the real ones.
- **Adding a CRF page** is a scope change: ask first. It needs the form in `forms.json`
  (the full 40-form source is in the backup, see `docs/decisions.md`), answer-key entries
  plus `_pageDomains`, and an entry in `lib/crf-lab/pages.ts`. `tests/lib/crf-lab.test.ts`
  pins the list.
- Code comments mention IDs like `D-07`, `06.1-CONTEXT.md` or `RESEARCH.md`. Those refer to
  planning docs of the original platform that are not in this repo; ignore them.

## Tech

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · shadcn/ui on Base UI ·
Vitest 4. Node 22.
