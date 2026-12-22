# Crosswalk · Higher Ed Student Persona

A prototype that combines records from two synthetic schools, **Riverbend Community College** (quarters) and **Northgate State University** (semesters), into one shared format. It uses those records to power tools built around questions students ask. The first tool is the **Pathway Planner**.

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
| `npm run check` | Typecheck plus all checks; run this before committing |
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
  preview/CrosswalkPreview.tsx  Data crosswalk preview (replaced by the Phase 4 screen)
  preview/PlanActions.tsx Preview controls and Ask box (replaced by Quick actions in Phase 4)
  lib/terms.ts            Term codes, labels and ordering
  lib/credits.ts          Credit and grade conversion, title casing
  data/                   Loads data/ and runs unify() for the app
  App.tsx                 Preview page (replaced by the real screens in Phase 4)
```

## Saved data

Nothing is written to a database. A student's own changes (saved scenarios and decisions on course matches) are stored in the browser's `localStorage` under `crosswalk:v1:*`, so they're per browser. Seed data is never changed. "Reset demo data" clears those keys.
