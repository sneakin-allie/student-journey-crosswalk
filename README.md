# Crosswalk · Higher Ed Student Persona

A prototype that combines records from two synthetic schools, **Riverbend Community College** (quarters) and **Northgate State University** (semesters), into one shared format. It uses those records to power tools built around questions students ask. The first tool is the **Pathway Planner**.

## Screens

| Screen | Route | What it shows |
|---|---|---|
| My Records | `#/` | The combined profile: both schools, credits toward 120, projected finish, next steps, and the record history by term (gaps show as "Term off") |
| Data Crosswalk | `#/crosswalk` | Rules M1–M10 that translate each school's raw fields, each applied to the student's own records; "Show raw record" shows the source rows |
| Transfer Credits | `#/transfer` | How each Riverbend course counts at Northgate; filters; Accept, Reject or Choose a different course |
| Degree Progress | `#/progress` | Each requirement group with a progress bar and the status of every course; Gen Ed by area |
| Pathway Planner | `#/planner` | Plan summary vs the original, quick actions, "Ask about your plan", AI suggestions, and the term board (drag and drop, or the move button on each card) |
| Compare plans | `#/planner/compare` | Original vs edited: metric changes, credits-per-term chart (with a table view), both timelines, and the list of moves |

Switch students with **Viewing as** in the header. **Reset demo data** at the bottom of the sidebar clears saved plans and decisions.

> **All data is synthetic.** Every student, course, grade and school is invented. No real records are used.

The project plan is in [`plan/project-plan.md`](plan/project-plan.md) and the data format is in [`plan/data-schema.md`](plan/data-schema.md).

## Setup

Requires Node 20+.

```bash
npm install
npm run dev          # http://localhost:5173
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app locally |
| `npm run seed` | Regenerates the synthetic raw data in `data/` (same input, same output) |
| `npm run check:data` | Runs raw → unified → plan engine and checks the demo numbers (Maya's totals, finish terms, issues) |
| `npm run check:scenarios` | Checks the plan actions, saving and undo against the demo stories (Phase 2) |
| `npm run check:ai` | Checks the simulated AI: suggestions, questions, course matches, crosswalk examples (Phase 3) |
| `npm run check:ui` | Builds the app and clicks through Maya's story and the edge-case students in a real browser; also checks for "what-if" wording, dashed lines and console errors. First time: `npx playwright install chromium` |
| `npm run check` | Typecheck plus the data, scenario and AI checks; run this before committing (run `check:ui` too after UI changes) |
| `npm run typecheck` | Runs the TypeScript compiler |
| `npm run build` | Typechecks and builds a static site into `dist/` |

## Layout

```
data/                     Raw seed files, deliberately different per school
  riverbend/              UPPER_SNAKE fields, quarter hours, 2025WI term codes
  northgate/              camelCase JSON, semester hours, 202701 term codes
  equivalency-key.json    Curated course matches (the simulated AI's answer key)
  schema-mappings.json    Rules M1–M10 shown on the Data Crosswalk screen
  demo-personas.json      Demo-only notes for the 10 students
scripts/
  seed/                   Authored catalogs, program, students and rules
  generate-seed.ts        Writes data/ (includes a small prerequisite-aware scheduler)
  check-data.ts           End-to-end data checks
  check-ui.ts             Browser smoke test of every screen (npm run check:ui)
src/
  lib/types.ts            Unified types (data-schema.md §2)
  lib/raw.ts              Raw source types (data-schema.md §1)
  lib/unify.ts            Raw → unified, applying rules M1–M10
  lib/planEngine.ts       Requirement progress, finish term, load labels, validation
  lib/scenarios.ts        Plan actions: move, finish by, use summer, lighter term, take a term off, compare
  lib/storage.ts          Browser saving: scenarios and course-match decisions (crosswalk:v1:*)
  state/store.ts          App state (Zustand): selected student, working plan, undo, saving, AI suggestions
  ai/aiService.ts         The AI service interface + simulated version (swap in a real LLM later)
  ai/suggestPlan.ts       Plan suggestions: confidence, a "why" per move, trade-offs
  ai/intents.ts           Understands typed questions ("Can I finish by Fall 2028?")
  ai/matches.ts           Course-match suggestions and alternatives
  ai/schemaExamples.ts    Rules M1–M10 applied to a student's own records
  components/ai.tsx       Shared AI UI: AI badge, confidence chip, suggestion and move cards
  components/ui.tsx       Shared UI: tags, requirement labels, source badges, metric tiles, problem banner,
                          finish marker, cards, progress bars, buttons, toast with undo
  components/board.tsx    The term board: drag-and-drop (dnd-kit), move button, suggestion previews,
                          "Add a term" column, unscheduled tray
  screens/                One file per screen (see Screens above) plus shared.ts helpers
  app/router.tsx          Hash routes (#/planner etc.), so the build works on any static host
  lib/terms.ts            Term codes, labels and ordering
  lib/credits.ts          Credit and grade conversion, title casing
  data/                   Loads data/ and runs unify() for the app
  App.tsx                 App shell: collapsible sidebar, page header with the student switcher, toasts
```

## Saved data

Nothing is written to a database. A student's own changes (saved scenarios and decisions on course matches) are stored in the browser's `localStorage` under `crosswalk:v1:*`, so they're per browser. Seed data is never changed. "Reset demo data" clears those keys.
