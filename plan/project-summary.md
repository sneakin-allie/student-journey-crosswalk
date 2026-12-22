# Project Summary — Higher Ed Student Persona Crosswalk

_Paused 2026-12-01 after Phase 2; Phase 3 (simulated AI) and Phase 4 (real screens) completed 2026-12-22. All data is synthetic._

## What we made

**Planning docs** (in `plan/`)
- `project-plan.md`: vision, personas, constraints, the demo story (Maya Reyes), app sections and screens, a component checklist, plan-action rules, shared UI rules, and the phased to-do list.
- `data-schema.md`: two deliberately different raw formats, the unified TypeScript types, mapping rules M1–M10, the degree requirements, a fully worked example for Maya, data-check results, and decisions.

**Wireframe**
- [Crosswalk — Pathway Planner Wireframe](https://claude.ai/artifact/66oNT3Et9uHN4px1KwhtLN): the core planning screen with the AI suggestion in its three states (empty, suggestion, applied).

**Working prototype** (React + TypeScript + Vite + Tailwind; runs locally with `npm run dev`)
- **Synthetic data:** two invented schools, Riverbend CC (quarters, old-style exports) and Northgate State (semesters, modern JSON). 33 + 55 courses, a B.S. Computer Science program, and 10 students who each test a different situation. A seeded generator recreates the data the same way every time.
- **Unification layer:** joins the two schools' records into one profile per student: identity matching, quarter-to-semester credits, grades, prerequisites, and course matches with simulated-AI confidence and "why" notes. Every record points back to its raw source.
- **Plan engine:** degree progress, projected finish term, per-term load labels, and validation (prerequisite order, term offered, credit max, unfinished plans).
- **Plan actions:** finish by a term, use summer, lighter term, take a term off, move a course, and compare two plans. Saving to the browser, undo, and accept/reject decisions on transfer matches.
- **Simulated AI (Phase 3):** suggestions with a confidence score, a "why" for each move and trade-offs; per-move Accept/Reject; a "Can I finish by…?" question box; alternative course matches; and Data Crosswalk examples per student. All behind one `aiService` interface a real LLM can replace.
- **Real screens (Phase 4):** a collapsible sidebar and a "Viewing as" student switcher, plus six screens: My Records, Data Crosswalk, Transfer Credits, Degree Progress, the Pathway Planner (drag-and-drop term board, quick actions, question box, AI suggestions with previews on the board) and Compare plans (metric changes, a credits-per-term chart with a table view, both timelines and the list of moves). Toasts with Undo confirm each change.
- **Automated checks:** `npm run check` confirms every number in the demo story, every action's result and every AI reply (84 checks, plus a problem check for each of the 10 students).

**Design rules we settled** (in the plan's shared UI patterns): one tag shape with three tones (red = breaks the plan, amber = review, gray = info), problems shown where they happen, a finish marker, fixed-width term columns, no dashed lines, and no "what-if" wording anywhere in the app.

## What we learned

**Feasible**
- Combining two inconsistent record formats is very doable with explicit, explainable rules. Keeping a link to each raw source makes the result easy to explain.
- The planning math doesn't need an LLM. Deterministic rules handle prerequisites, offerings, loads and finish terms reliably and testably. That leaves AI for what it's good at: explaining, suggesting and understanding questions.

**Useful**
- The demo story shows the value end to end. One combined record answers "When do I finish?" and "Can I finish sooner?" Maya can finish a term earlier with two summer courses and one heavier term.
- Transfer decisions visibly ripple. Rejecting one low-confidence match (CS 160) leaves Maya 2.67 credits short, and her plan no longer finishes. That's a compelling moment for students and advisors.

**Hard**
- **Credit edge cases:** a 5-quarter-credit course meeting a 4-credit requirement, partial course sequences, waivers that depend on other matches, and rounding (96 quarter credits must equal exactly 64 semester credits).
- **Keeping the story consistent:** Maya's first draft only added up to about 81 of 120 credits. Checks that run on every change were essential.
- **Scheduling:** simple rules work for the demo stories but aren't optimal. Part-time students already at their usual load lose a full term when they lighten a term or take one off, which is honest but blunt.
- **Clarity of warnings:** design iteration mattered as much as the logic. Where a warning appears, how severe it looks and how it's worded changed whether problems were noticeable at all.

**Simplified away** (because the data is synthetic): class sections and seat limits, time conflicts, catalog-year rules, financial-aid load rules, and real articulation agreements.

**Worth exploring further:** transfer-credit matching (the biggest real-world pain point), an advisor view that reviews and recommends plans, and natural-language questions about a plan.

## What should happen next

**Right away**
- Commit Phase 4: `npm run check`, then commit the new `src/app/`, `src/screens/` and `src/components/` files, the changed `src/App.tsx`, `src/state/store.ts`, `README.md` and plan docs, and the removed `src/preview/` folder.

**Phase 3, simulated AI: done ✅** (details in `project-plan.md` §5.1). An `aiService` interface with a simulated version: plan suggestions with confidence, a "why" per move and trade-offs; per-move Accept/Reject; the "Can I finish by…?" question box; course-match alternatives; and Data Crosswalk examples per student. Checked by `npm run check:ai`.

**Phase 4, real screens: done ✅** (details in `project-plan.md` §6b, "Built in Phase 4"). Every screen was checked in a browser with no console errors, and dragging and the move button both work.

**Remaining prototype phase** (in `project-plan.md` §10)
- **Phase 5, polish:** the demo script following Maya's story, empty and error states, a smaller-screen pass, and a final README pass. Decide whether the wireframe should drop its dashed lines.

**Beyond a prototype**
- **Real data:** data-sharing agreements with schools, student-privacy compliance (FERPA in the US), and evaluating existing education data standards for the unified format.
- **Real AI:** swap the simulated `aiService` for an LLM, keeping human review of every suggestion, grounding answers in the plan engine's results, and testing for accuracy.
- **Product basics:** sign-in, a backend to replace browser storage, sharing plans with advisors, and an accessibility audit.
- **Validation:** test the demo with real students and advisors, and confirm the course-match and scheduling rules with registrar or advising staff.
- **Decisions:** where the repo lives (personal vs. Envy Labs GitHub) and whether to host a shareable demo.
