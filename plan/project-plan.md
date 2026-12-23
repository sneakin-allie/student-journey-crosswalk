# Project Plan — Higher Ed Student Persona Crosswalk

_Originally scoped as a single planning feature. "Crosswalk" has two meanings here: a data crosswalk maps one system's records onto another's (Riverbend CC → Northgate State), and it's also the path a student walks from one school to the next. The **Pathway Planner** is the first feature within the broader app._

_Status: v1.5. **Phases 1–4 complete** (synthetic data, core engine, simulated AI, real screens); the code lives in this folder (see `README.md`). Last updated 2026-12-22._

---

## 1. Problem & Vision

Higher ed has lots of student data, but it's split across systems and institutions with inconsistent formats. That makes it hard to connect records and turn them into tools students can act on.

**Vision:** **Higher Ed Student Persona Crosswalk** builds unified student records from two synthetic institutions, then uses them to power student-driven tools, starting with the **Pathway Planner** where a student (or advisor) can rearrange a degree plan and see right away how the change affects workload and finish term.

**Core question the app answers:**
> "How would this change my planned workload and finish term? What would I need to do to finish my program by [term X]?"

---

## 2. Constraints & Ground Rules

| Area | Decision |
|---|---|
| Data | **Synthetic only**. No real student, course, or institution data. |
| Persistence | **No database.** Seed data ships as static JSON/TS; user edits and scenarios go to `localStorage`. |
| AI features | **Simulated.** Mapping/suggestion features use deterministic rules plus canned "AI" responses behind an interface that a real LLM could replace later. |
| Scope | Prototype / demo quality. Optimize for clarity of the idea, not production hardening. |
| Build | Nothing gets built until this plan and the TODO list are agreed. |

---

## 3. Personas

| Persona | Primary need | Priority |
|---|---|---|
| **Student** | Explore options: lighter term, a semester off, summer courses, target finish date | **Primary ✅** |
| **Academic Advisor** | Review a student's plan, test alternatives, flag risks, share a recommended scenario | Later (design the engine so an advisor view can be added) |
| **Administrator** | Aggregate patterns (bottleneck courses, typical delays) | Cut for prototype ✂️ (future idea) |

---

## 4. Synthetic Data Model

### 4.1 Two institutions (synthetic)
Pairing ✅ community college → 4-year university transfer:
- **Institution A — "Riverbend Community College"**: 2-year, transfer-oriented. **Quarter terms** ✅ (Fall/Winter/Spring/Summer), quarter credits. Course codes like `MATH 151`.
- **Institution B — "Northgate State University"**: 4-year, **semester terms** ✅ (Fall/Spring/Summer), semester credits. Course codes like `MTH-2010`.

Quarter → semester credit conversion (×2/3, e.g. 5 qtr = 3.33 sem) is a first-class mapping problem, including partial-credit and "two quarters = one semester course" sequence cases.

The two schools should **intentionally differ** in format (field names, credit units, term naming, grade scales). That gives the unification/mapping layer something real to do.

### 4.2 Raw (source) records, per institution
- Institution profile and term calendar
- Course catalog (code, title, credits, prerequisites, typical terms offered)
- Program / degree requirements (requirement groups, electives, credit minimums)
- Students (synthetic demographics: minimal, non-sensitive)
- Enrollments / transcript entries (term, course, grade, status)
- Existing degree plans (planned courses by term)

### 4.3 Unified record

✅ **Finalized in [`data-schema.md`](./data-schema.md)**: raw formats for both schools, TypeScript types, mapping rules M1–M10, the B.S. CS requirements, and Maya's worked example (64.00 transfer + 9 in progress + 47 planned = 120). The sketch below is kept for reference only.

```
UnifiedStudent
  id, name (synthetic), homeInstitutionId, programId, startTerm, targetFinishTerm
  completedCourses[]   -> UnifiedCourseRef + grade + term + sourceInstitution
  transferCredits[]    -> mapping from Inst A course -> Inst B equivalent (+ confidence)
  plans[]              -> DegreePlan

UnifiedCourse
  id, institutionId, code, title, credits (normalized), prereqs[], termsOffered[], tags[]

DegreePlan
  id, studentId, name ("Original", "Lighter Fall", ...), isOriginal
  terms[] -> { termId, courses[] }

Program
  id, institutionId, name, totalCredits, requirementGroups[]

Term
  id, institutionId, season (Fall/Spring/Summer/Winter), year, maxCredits, type
```

### 4.4 Volume (proposed)
- 1 curriculum ✅ **B.S. Computer Science** at Northgate State, with a transfer pathway (A.S. / transfer track) from Riverbend CC. Long prereq chains (CS1 → CS2 → Data Structures → Algorithms; Calc I → II → Discrete/Linear Algebra) make moved courses ripple visibly
- 33 Riverbend courses and 55 Northgate courses (Phase 1)
- **10 synthetic students** ✅ (1 hero + 9 supporting cases):

| # | Student (synthetic) | Situation | What it exercises |
|---|---|---|---|
| 1 | **Maya Reyes** ⭐ demo hero | Part-time Riverbend transfer with quarter credits | Equivalency mapping, qtr→sem conversion, finish-by-term |
| 2 | Jordan Kim | Full-time Northgate native, on track | Baseline "happy path" plan |
| 3 | Priya Nair | Full-time transfer, clean A.S. articulation | High-confidence mappings |
| 4 | Marcus Bell | Behind: withdrew from Calc II | Prereq chain delays ripple forward |
| 5 | Elena Petrova | Part-time native, works 30 hrs/wk | Light-load planning |
| 6 | Dev Patel | Stopped out one term, returning | "Take a term off" in reverse; gap handling |
| 7 | Sam Okafor | Transfer with a partial quarter sequence (2 of 3 physics quarters) | Partial-credit / low-confidence mappings |
| 8 | Lena Fischer | Wants to graduate early | Summer-heavy, overload warnings |
| 9 | Chris Alvarez | Switched into CS late from Business | Requirement re-matching, many unscheduled courses |
| 10 | Taylor Brooks | Full-time, heavy load near the credit cap | Load indicators, over-max validation |
- 1–3 existing plans per student

---

## 5. AI Mapping Features (simulated)

All AI features sit behind a single service interface (e.g., `aiService.mapCourse()`, `aiService.suggestPlan()`) that returns realistic responses with confidence scores and short rationales, plus a small artificial delay. A real LLM call can replace it later without UI changes.

All four features below are **must-have** ✅. AI output is **visibly labeled** ✅ in the UI: an AI badge, a confidence score, and a short "why" rationale. Nothing gets applied without the student accepting it.

| Feature | What it does | Simulation approach |
|---|---|---|
| **Schema mapping view** | Shows how each institution's raw fields map onto the unified schema (incl. quarter→semester credits, term names, grade scales) | Pre-authored field map + confidence + rationale text |
| **Course equivalency mapping** | Suggests Inst A → Inst B course equivalents for transfer credit | Rule-based (title/keyword/credit similarity) + curated answer key; shows confidence and "why" |
| **Requirement matching** | Shows which degree requirements a completed or planned course satisfies | Deterministic rules against requirement groups |
| **Plan suggestions** | "Finish by [term X]": proposes course moves that hit the target | Constraint-based solver (prereqs, max credits, term offerings) wrapped in AI-style explanation |
| **Natural-language plan questions** | "Can I take Spring off?" → applies the scenario | Pattern-matched intents mapped to scenario actions |

Human-in-the-loop: mappings are **suggestions** the user can accept, reject, or override. Accepted overrides persist to localStorage.

### 5.1 How the simulated AI works (Phase 3 ✅, `src/ai/`)

- **One interface, `AiService`** (`src/ai/types.ts`), with a simulated version (`src/ai/aiService.ts`) that waits ~650 ms so the UI behaves like it's calling a model. A real LLM can replace it without changing the screens. The plan engine stays the source of truth for every number the AI shows.
- **Plan suggestions** (`suggestPlan.ts`) wrap the deterministic plan actions (§6.1) with a title, a two-sentence rationale, a **"why" for each move** (prerequisites and when it's offered), **trade-offs** (heavier terms, added summers, a later finish), and before/after numbers. Students can accept or reject each move, or accept all; rejecting a move recomputes the result and says what it costs ("Without the moves you rejected, you'd finish in Spring 2029 instead of Fall 2028").
- **Simulated confidence:** starts at 95%, minus 2 points per new summer, 5 per newly heavy term, 4 per term later (for lighter term / term off), 25 per problem created. Bands: High ≥ 80%, Medium ≥ 60%, Low below. Maya's "Finish by Fall 2028" = **High · 86%**, matching the wireframe.
- **Questions** (`intents.ts`) are pattern-matched: finish by a term, finish sooner, take a term off, lighter term, use summer, move a course (by code or title, e.g. "move algorithms to fall 2028"), and "when will I finish?". Terms can be written "Fall 2028", "fall '28", "FA28" or "next spring". Anything else gets example questions. If a goal is impossible, the reply says so and offers the earliest possible finish as a one-click alternative.
- **Course matches** (`matches.ts`): the current suggestion per transfer course, plus **alternatives** for "Choose a different course": a shared title word (or a non-required course in the same subject), never an upper-division course for lower-division work, and never a different number in a sequence (Calculus I ≠ Calculus II).
- **Data Crosswalk examples** (`schemaExamples.ts`): rules M1–M10, each filled in with the student's own raw records.
- **Shared AI UI** (`src/components/ai.tsx`): AI badge, confidence chip (band + %), suggestion card, move card, "working on it" state. Verified by `npm run check:ai`, including a scan that no AI text uses "what-if" wording.

---

## 6. Pathway Planner Features (core)

1. **Curriculum view**: one program's requirements, shown with progress.
2. **Existing-plan selector**: pick a student and one of their saved plans.
3. **Term board with movable course cards**: drag and drop courses between terms, including summer and "unscheduled" bins.
4. **Per-term credit totals**: with load indicators (light / normal / heavy / over max).
5. **Live validation**: prereq order violations, course not offered that term, credit cap exceeded.
6. **Quick scenario actions**: "Lighter term," "Take a term off," "Use summer," "Finish by [term]."
7. **Original vs. edited comparison**: side by side or diff view showing finish term, total terms, average load, and moved courses.
8. **Save / name / reset scenarios**: stored in localStorage.

### 6.1 Plan action rules (Phase 2 ✅, `src/lib/scenarios.ts`)

Every action returns a new plan plus a list of moves (course, from, to) and one plain sentence. Nothing changes the seed data, and every action can be undone.

| Action | What it does | Rules |
|---|---|---|
| **Move a course** | Puts one course in a term or in Unscheduled | No rescheduling; problems (prerequisite order, not offered, over max) are flagged, not blocked |
| **Finish by [term]** | Moves every course after the target (and any unscheduled ones) into terms up to it | Most-constrained course first. Prefers spots that keep a term at a usual load, then summers (up to 6 credits), then a heavier fall/spring term; never over 18. If it can't be done, the plan is left unchanged and the reply names the blocking courses and the **earliest possible finish** |
| **Use summer** | Pulls courses forward into a summer term, latest courses first, up to 6 credits | Only courses offered in summer whose prerequisites come earlier |
| **Lighter term** | Moves one course out of a term (or enough to get under 18) | Tries each course and keeps the one that delays the finish least; anything that depends on a moved course moves later too, never earlier |
| **Take a term off** | Marks a fall/spring term as off and moves its courses later | Fills later terms up to the student's usual max, adding terms at the end as needed; critical-path courses (ones that hold others up) go first |

If rearranging can't finish the degree (e.g. after rejecting a transfer match leaves the plan 2.67 credits short), the actions say so plainly: "Moving courses can't finish this plan: it's 2.67 credits short of 120. Add an elective to any term."

Verified by `npm run check:scenarios` (Maya finish by Fall 2028 → the 3 demo moves; Dev use summer → Fall 2027; Taylor lighter term → no over-max; Maya term off or lighter term → one term later; Chris finish by Fall 2028 → unscheduled courses placed).

---

## 6a. Demo Story ✅

One end-to-end journey drives the prototype and the demo script.

**Maya Reyes** (synthetic) is a part-time student who completed several quarters at **Riverbend CC** and is transferring into Northgate State's **B.S. Computer Science**.

1. **Her records come together.** Maya's Riverbend transcript (quarter credits) and her Northgate record appear as one unified profile. The schema mapping view shows how Riverbend's fields became the unified record.
2. **Her credits map to Northgate.** AI-labeled course equivalency suggestions map her Riverbend courses to Northgate equivalents, with quarter→semester conversion, confidence scores and rationales. She accepts most of them and reviews one low-confidence match.
3. **She sees where she stands.** With requirements matched, her existing plan shows she's on track to **finish in Spring 2029**.
4. **She asks a question.** She types *"Can I finish by Fall 2028?"* or uses the "Finish by [term]" action.
5. **The app suggests a path.** The AI proposes adding **summer courses** and **one heavier term**, explaining the prereq chain and per-term credit loads. Each suggestion can be accepted or rejected.
6. **She compares plans.** The **original vs. edited** view shows the finish term (Spring 2029 → Fall 2028), the total number of terms, the average load, and which courses moved.
7. **She saves it.** She names and saves the scenario (stored in localStorage) and can reset it or try another.

---

## 6b. App Sections & UI

The app is student-first and organized so the main navigation follows Maya's story (§6a) from top to bottom.

**Layout decisions ✅**
- **Navigation:** left sidebar (collapsible), so the planner board gets the full width.
- **Student switcher:** header dropdown ("Viewing as: Maya Reyes ▾").
- **Term board:** horizontal, kanban-style term columns that scroll left to right.
- **Visual style:** clean and calm: a neutral base, one accent color, and data-forward, like an advising tool. Riverbend and Northgate each get a distinct, accessible source color. Load and status colors are always paired with labels or icons.
- **UI copy rule:** no "what-if" wording anywhere in the app (labels, prompts, placeholders, routes, or code-facing names users can see). Use plain phrasing like "Can I finish by…?", "Explore your path", and "Pathway Planner."

### Section map

| # | Section | Route | Demo step | Purpose |
|---|---|---|---|---|
| 0 | **App shell** | — | — | Navigation, student switcher, synthetic-data badge, reset |
| 1 | **My Records** (Overview) | `/` | 1, 3 | Unified profile; where the student stands |
| 2 | **Data Crosswalk** | `/crosswalk` | 1 | How each school's raw records map to the unified record |
| 3 | **Transfer Credits** | `/transfer` | 2 | AI course-equivalency suggestions; accept / reject / override |
| 4 | **Degree Progress** | `/progress` | 3 | Requirements met, planned, and remaining |
| 5 | **Pathway Planner** ⭐ | `/planner` | 4, 5, 7 | Term board, quick actions, ask bar, AI suggestions |
| 6 | **Compare** | `/planner/compare` | 6 | Original vs. edited plan |

**Built in Phase 4 ✅** (`src/App.tsx`, `src/screens/`, `src/components/ui.tsx`, `src/components/board.tsx`). Routes are hash routes (`#/planner`) so the build runs on any static host. Differences from the spec below:
- **Quick actions** add "Finish sooner". Each action asks the simulated AI, so the result arrives as a suggestion to accept or reject.
- **Moving courses:** drag a card by its handle, or use the small move button on the card (a menu of terms; the keyboard and screen-reader route). Drops on the "Add a term" column add the next term.
- **Data Crosswalk** is a table (rule, raw fields, the student's example, confidence) rather than three columns with connector lines.
- **Transfer Credits:** "override" is "Choose a different course", which lists AI alternatives instead of a catalog search.
- **Degree Progress:** groups are always open (not collapsible); the optional prereq chain view isn't built.
- **Load meter:** accent color up to the 18-credit max, red past it; the load label ("Light", "Normal for you", "Heavy") carries the meaning.
- **Compare chart:** grouped bars, original orange `#f47230` and edited blue `#257de0`, a solid red 18-credit line, legend, hover tooltip and a "Show as table" view.
- **Toasts** confirm each change (with Undo where it applies) and close after 7 seconds.
- **Confirmations** (Reset demo data, Delete a saved plan) are a second click on the same button, not a browser dialog.

### 0. App shell
- **Header:** app name, a persistent "Synthetic data" badge, and a **"Viewing as" student switcher dropdown** (all 10 students; Maya is the default).
- **Left sidebar navigation (collapsible):** sections 1–5 (Compare is reached from the Planner).
- **Utility menu:** "Reset demo data" (clears localStorage back to seed).

### 1. My Records (Overview)
- Student summary card: name, program, start term, part-time/full-time, and home institutions.
- **Source badges** showing which records came from Riverbend (quarters) and which from Northgate (semesters).
- **Progress at a glance:** credits completed out of required credits (ring or bar), with transfer and native credits split out.
- **Projected finish term** (e.g. "Spring 2029") with a call to action: "Explore your path →".
- **Next steps:** e.g. "2 transfer mappings need review" (links to Transfer Credits).

### 2. Data Crosswalk (schema mapping view)
- Three columns: **Riverbend raw field → Unified field ← Northgate raw field**, with connector lines.
- Each mapping row shows an **AI badge, confidence, and a "why" rationale** (e.g. "`QTR_HRS` → `credits` (×2/3 conversion)").
- Rows to highlight: term names (Fall/Winter/Spring/Summer quarter → semester), credit units, grade scales, and course code formats.
- Toggle: "Show raw record" displays the original JSON next to the unified record for the selected student.

### 3. Transfer Credits (course equivalency)
- List or table rows: **Riverbend course (qtr credits) → Northgate equivalent (sem credits)**, plus a confidence chip and rationale.
- Status per row: Suggested / Accepted / Rejected / Overridden. Actions: accept, reject, or **Choose a different course** (AI alternatives).
- Filters: "Needs review" (low confidence), "Partial sequence," "Accepted."
- Summary strip: "96 qtr credits → 64.0 sem credits · 19 matched · 1 needs review."
- Special case: **partial sequences** (e.g. 2 of 3 physics quarters) show as a partial match with guidance.

### 4. Degree Progress (curriculum view)
- **Requirement groups** (CS Core, Math, Gen Ed, Electives) shown as collapsible cards with progress bars.
- Each course shows a status: Completed (native), Transferred, Planned (with term), Unscheduled.
- Optional: a small **prereq chain view** for the CS and math sequences, highlighting what's blocking what.

### 5. Pathway Planner ⭐ (core screen)
- **Wireframe:** [Crosswalk — Pathway Planner Wireframe](https://claude.ai/artifact/66oNT3Et9uHN4px1KwhtLN). The AI suggestion appears as a full-width strip above the board instead of a side drawer, so all terms stay visible.
- **Top summary bar:** plan selector (Original / saved scenarios), **projected finish term**, terms remaining, average credits per term, and **deltas vs. original** (e.g. "Finish: Spring 2029 → Fall 2028 ▲ 1 term sooner").
- **Quick actions:** Lighter term · Take a term off · Use summer · Finish by [term ▾].
- **Ask bar (AI):** "Ask about your plan" free-text input (e.g. "Can I finish by Fall 2028?") with example prompts; returns a labeled AI suggestion.
- **Term board:**
  - Columns per term in time order, scrolling horizontally. Summer terms appear as narrower, "optional" columns that can be switched on.
  - Column header: term name, **credit total**, **load meter** (light / normal / heavy / over max).
  - **Course cards** (draggable): code, short title, credits, a requirement-group color tag, and warning icons (prereq out of order, not offered this term).
  - **Unscheduled tray** for courses still needed but not placed.
  - Off terms appear as an empty "Term off" column.
- **Validation:** problems show inline on cards and columns, with a collapsible "Issues (3)" panel listing them all.
- **AI suggestion strip** (above the board): proposed moves listed with rationale and shown as **ghost previews on the board**. Accept all, accept one by one, or dismiss.
- **Save / name / reset** the scenario; undo after each move (toast).

#### Pathway Planner component breakdown (build checklist)

| Part | Components | Notes |
|---|---|---|
| Sidebar | `AppSidebar` | App name and subtitle, 5 section links with the current page highlighted, "Reset demo data" |
| Page header | `PageHeader`, `StudentSwitcher` | Title, "Synthetic data" badge, student context line, "Viewing as ▾" dropdown (10 students) |
| Plan summary | `PlanSummary`, `MetricTile` | Plan selector, Save scenario, Reset to original; 5 tiles (finish, terms remaining, avg credits/term, heaviest term, summers used), each with a comparison to the original |
| Quick actions & ask bar | `QuickActions`, `AskBar` | Lighter term · Take a term off · Use summer · Finish by [term ▾]; AI-labeled text input ("Can I finish by Fall 2028?") |
| AI suggestion strip | `SuggestionPanel`, `MoveCard` | 3 states: empty (example prompts) → suggestion (confidence, trade-off, one card per move with Accept/Reject, Accept all / Dismiss) → applied (Compare with original →, Undo) |
| Term board | `TermBoard`, `TermColumn`, `CourseCard` | Requirement legend (color + shape); columns with credits ("9 → 12 cr" during preview), load meter and label; narrower summer columns (white, solid border); card states: normal, suggested arrival, leaving, moved; empty-term placeholder |
| Tray & issues | `UnscheduledTray`, `IssuesSummary` | Drop target for unscheduling; "No issues found" or an "Issues (n)" list that opens |

Wired up in the wireframe: switching between the three suggestion-strip states. Built in the app (Phases 2–4): drag-and-drop, per-move accept/reject, save, and Compare.

### 6. Compare (original vs. edited)
- **Metric cards with deltas:** finish term, total terms, average load, heaviest term, and summer terms used.
- **Side-by-side timelines:** original and edited plans as stacked rows of terms, with moved courses highlighted.
- **Per-term credits chart:** original vs. edited plans overlaid.
- **Change list:** "MTH-2410 moved Spring 2028 → Summer 2027," etc.
- Actions: save this scenario, keep editing, or discard.

### Shared UI patterns
- **AI suggestion card:** AI badge, confidence (High / Med / Low + %), a one-line rationale with a "More" expand, and Accept / Reject buttons. Used in sections 2, 3, and 5.
- **Source badge:** Riverbend vs. Northgate (color plus label, never color alone).
- **Dropdowns:** one style everywhere, the "Viewing as" look: 40px tall, white, rounded, a strong border, semibold text and a chevron on the right. Shared component: `Select` in `src/components/ui.tsx`. Buttons next to a dropdown match its height.
- **Tag:** one pill shape for every note; the tone sets color and icon. **Review** (amber, warning icon) means the student should act; **Info** (gray, info icon) is good to know, e.g. Credit shortfall or Partial sequence; **Blocked** (red, x icon) means it didn't count, e.g. Below C · not transferred. Tags sit together under the explanation text. A row in the "Needs review" group gets one amber tag naming only the reason (e.g. "No direct match"); the group heading already gives the status. Shared component: `Tag` in `src/components/ui.tsx`.
- **Load meter:** a consistent scale used in the Planner and Compare views.
- **Severity colors:** **red** = breaks the plan (over the credit limit, can't finish, prerequisite out of order, not offered that term); **amber** = needs the student's review; **gray** = good to know. Matches the three Tag tones.
- **Problems show where they happen:** the affected term column or course card gets a red outline and a red tag; affected metrics turn red with a short reason ("over the 18 max", "2 courses not scheduled"); a summary banner lists each problem as a plain headline (cause first) plus one line on what to do. Unscheduled courses sit in a visible tray, not a text line.
- **Offering note:** course cards for courses that don't run every fall and spring show a small gray note with a calendar icon ("Spring & summer only", "Fall only"), so it's clear why a course sits where it does. Helper: `offeringNote()` in `src/lib/terms.ts`.
- **No dashed lines anywhere.** Use solid borders and fills to tell things apart: summer columns are white with a light border; unscheduled courses sit in a light-red tray with a solid border.
- **Term columns keep a fixed width** (no stretching to fill the row), so the board doesn't jump while dragging and plans compare at the same scale. Open space to the right is part of the timeline.
- **Finish marker:** an endcap (no divider line; icon and text centered vertically in the column height) right after the finish term, with a graduation-cap icon, "Finish" and the term. If the plan can't finish, it sits after the last term in red ("Can't finish yet · 2 courses not scheduled"). An "Add a term" drop column follows it.
- **Toast with undo** after any change.
- **Empty and reset states** for each section.

---

## 7. Technical Approach ✅

- **Frontend-only SPA**: React + TypeScript + Vite
- **Drag and drop**: `dnd-kit`
- **Styling**: Tailwind CSS
- **State** ✅: Zustand store (`src/state/store.ts`): selected student, working plan, undo history (50 steps), saved scenarios, course-match decisions
- **Data**: `data/riverbend/*.json`, `data/northgate/*.json`, `data/equivalency-key.json`, `data/schema-mappings.json`, plus a unification step (`src/lib/unify.ts`) run at app load. Layout is in `data-schema.md` §6
- **Hosting** ✅: **local only for now** (`npm run dev`). A static deploy (Vercel / Netlify / GitHub Pages) comes later if and when the project is shared. Keep the build static-host friendly: no server code and relative asset paths.
- **Seed generator**: a small script that generates the synthetic data deterministically (seeded random), so data can be regenerated
- **Services layer**: `planEngine` (validation, credit totals, finish-term calc) ✅, `scenarios` (plan actions) ✅, `storage` (localStorage wrapper with versioning and reset) ✅, `aiService` (simulated) ✅

---

## 8. Out of Scope (for prototype)

- Authentication and real user accounts
- Real SIS / LMS integrations
- Real LLM calls
- Multi-user sharing / backend persistence
- Accessibility certification (aim for good basics, not an audit)
- Administrator / institutional analytics view

---

## 9. Open Questions (to refine together)

1. ~~Primary persona~~ → **Student-first** ✅
2. ~~Institutions & program~~ → **CC → 4-year, B.S. Computer Science** ✅
3. ~~Term system~~ → **Quarters at Riverbend CC, semesters at Northgate** ✅
4. ~~Tech stack~~ → **React + TS + Vite, dnd-kit, Tailwind** ✅ (hosting target still TBD)
5. ~~AI surface area~~ → **All four are must-have; visibly labeled with confidence and rationale** ✅
6. ~~Demo narrative~~ → **Maya Reyes transfer journey (§6a)** ✅
7. ~~Administrator view~~ → **Cut for prototype** ✅
8. ~~Hosting target~~ → **Local first; static host later if sharing** ✅
9. ~~Synthetic student roster~~ → **10 students (§4.4)** ✅

_All initial open questions are resolved. New questions will be added here as they come up._

---

## 10. TODO (pre-build)

### Phase 0 — Planning (now)
- [x] Draft collated project plan
- [x] Resolve open questions (§9)
- [x] Define major app sections and expected UI (§6b)
- [x] Finalize unified schema (`data-schema.md`)
- [x] Choose tech stack

### Phase 1 — Synthetic data
- [x] Define both institutions' raw formats (deliberately different): `data-schema.md` §1
- [x] Author course catalogs and program requirements (`scripts/seed/catalogs.ts`)
- [x] Author curated course-equivalency answer key (`data/equivalency-key.json`)
- [x] Generate the 10 synthetic students, transcripts, and existing plans (`npm run seed`; Maya lands on Spring 2029, and the Fall 2028 path checks out)
- [x] Build the unification step → unified records (`src/lib/unify.ts`)
- [x] Data checks (`npm run check:data`); results in `data-schema.md` §7
- [x] Phase 1 review: transfer list grouping and tags, red problem states, offering notes, and decisions recorded in `data-schema.md` §8

### Phase 2 — Core engine ✅
- [x] Plan engine: credit totals, prereq/offering validation, finish-term calculation (`src/lib/planEngine.ts`, built early for the data checks)
- [x] Scenario operations: move, lighten, skip term, use summer, target finish, plus plan diff and compare (`src/lib/scenarios.ts`; rules in §6.1)
- [x] localStorage persistence (versioned, with reset to seed): saved scenarios and course-match decisions (`src/lib/storage.ts`)
- [x] Store with undo (`src/state/store.ts`) and Phase 2 preview controls (`src/preview/PlanActions.tsx`), including Accept/Reject on transfer matches that need review
- [x] Checks: `npm run check:scenarios`; `npm run check` runs typecheck + both checks

### Phase 3 — Simulated AI ✅
- [x] `aiService` interface + simulated implementations (`src/ai/`; how it works in §5.1)
- [x] Course equivalency suggestions with confidence and rationale, plus alternatives for "Choose a different course"
- [x] "Finish by term X" suggestion flow (also use summer, lighter term, term off, move a course), with per-move Accept/Reject
- [x] Schema mapping view data: rules M1–M10 applied to each student's records
- [x] Natural-language plan questions: intent patterns → scenario actions
- [x] Shared AI UI pattern: badge, confidence, rationale, accept/reject (`src/components/ai.tsx`)
- [x] Preview: Ask box, suggestion card, ghost previews on the board, Data crosswalk section, Choose a different course
- [x] Checks: `npm run check:ai`

### Phase 4 — UI ✅
- [x] App shell and navigation (collapsible sidebar, hash routes, "Reset demo data")
- [x] Student / plan selector ("Viewing as" in the header; plan selector with save, save as, delete, undo, reset)
- [x] Pathway Planner components per §6b breakdown (`PlanSummary`, `QuickActions`, `AskBar`, suggestion strip, `TermBoard`, `TermColumn`, `CourseCard`, `UnscheduledTray`, `IssuesSummary`)
- [x] Term board with drag-and-drop course cards, plus a move button on each card
- [x] Credit totals, load indicators, validation messages
- [x] Original vs. edited comparison view
- [x] Mapping review screen (accept / reject / choose a different course)
- [x] My Records, Data Crosswalk and Degree Progress screens; toasts with undo
- [x] Preview page and `src/preview/` removed

### Phase 5 — Polish & demo
- [x] UI smoke test: `npm run check:ui` (Playwright) walks Maya's story, Taylor's drag, Chris's unscheduled courses, saving, term off and reset; scans every screen for "what-if" wording, dashed lines and console errors
- [ ] Demo script / walkthrough following Maya's story (§6a)
- [ ] Empty, error, and reset states
- [ ] README with setup and data notes (clearly state all data is synthetic)

### Later (when sharing)
- [ ] Git repo (private, under the Envy Labs org)
- [ ] Static deploy (Vercel / Netlify / GitHub Pages)
- [ ] Consider scenario export/import (JSON or share link), since localStorage is per-browser
