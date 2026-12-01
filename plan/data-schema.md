# Data Schema — Higher Ed Student Persona Crosswalk

_Companion to `project-plan.md` (§4). Status: v1.1, implemented in Phase 1 (2026-11-23). All data is synthetic._

> **Implemented in Phase 1.** The authoritative types are now in `src/lib/types.ts` (unified) and `src/lib/raw.ts` (raw). They add a few fields to the sketch below: `Course.level`, `Course.genEdArea`, `Course.prereqMinGrade`, `TransferMapping.creditsQtr` (so totals convert from the quarter sum), `TransferMapping.genEdArea`, `Student.waivedCourseIds`, `Student.situation`, and a `gen_ed_areas` requirement rule. `npm run check:data` checks every number in §5.

This doc defines:

1. the **raw formats** of the two synthetic schools, which are deliberately different
2. the **unified format** the app reads
3. the **mapping rules** between them
4. **Maya Reyes** as a worked example that checks the demo math end to end

---

## 1. Raw source formats

The two schools use different field names, casing, term codes, credit units, grade scales and prerequisite formats. Each difference is something the Data Crosswalk screen has to explain.

| Aspect | Riverbend CC (Inst A) | Northgate State (Inst B) |
|---|---|---|
| File style | Flat records, `UPPER_SNAKE` fields (an old SIS export) | Nested JSON, `camelCase` |
| Calendar | **Quarters**: Fall, Winter, Spring, Summer | **Semesters**: Spring, Summer, Fall |
| Term code | `2025WI` (year + 2-letter season) | `202701` (year + `01` Spring, `05` Summer, `08` Fall) |
| Credits | `QTR_HRS` (quarter hours) | `semesterHours` |
| Course code | Subject and number in separate fields: `MATH`, `151` | One hyphenated id: `MTH-1510` |
| Grades | Decimal grade points `0.0–4.0` (e.g. `3.7`) | Letters with +/- (e.g. `A-`) |
| Prerequisites | Free text: `"MATH 151 with C or better"` | Array of course ids: `["MTH-1510"]` |
| Terms offered | `"F,W,S"` | `["FALL","SPRING","SUMMER"]` |
| Student id | `RB-004417` | `N00872311` |
| Enrollment status | `ENRL_STATUS: "PT"` | `loadStatus: "PART_TIME"` |

### 1.1 Riverbend raw records

```jsonc
// riverbend/courses.json
{ "CRS_SUBJ": "MATH", "CRS_NUM": "151", "CRS_TITLE": "CALCULUS I", "QTR_HRS": 5,
  "PREREQ_TXT": "MATH 141 with C or better", "OFFERED": "F,W,S" }

// riverbend/students.json
{ "STU_ID": "RB-004417", "FIRST_NM": "MAYA", "LAST_NM": "REYES",
  "PROG_CD": "AS-CS-XFER", "ENRL_STATUS": "PT", "BIRTH_YR": 2001 }

// riverbend/transcript.json
{ "STU_ID": "RB-004417", "TERM_CD": "2024FA", "CRS_SUBJ": "MATH", "CRS_NUM": "151",
  "ATT_HRS": 5, "ERN_HRS": 5, "GRD_PTS": 3.4 }
```

### 1.2 Northgate raw records

```jsonc
// northgate/courses.json
{ "courseId": "MTH-2210", "title": "Calculus II", "semesterHours": 4,
  "prerequisites": ["MTH-1510"], "termsOffered": ["FALL", "SPRING"],
  "attributes": ["MATH_REQ"] }

// northgate/students.json
{ "studentNumber": "N00872311", "name": { "given": "Maya", "family": "Reyes" },
  "program": "BSCS", "admitTerm": "202608", "loadStatus": "PART_TIME", "birthYear": 2001 }

// northgate/enrollments.json
{ "studentNumber": "N00872311", "termCode": "202608", "courseId": "CS-2050",
  "status": "ENROLLED", "grade": null }

// northgate/plans.json
{ "planId": "pln_0042", "studentNumber": "N00872311", "label": "Advisor plan",
  "terms": [ { "termCode": "202701", "courseIds": ["CS-2010", "MTH-2210", "GEN-2300"] } ] }

// northgate/programs.json  (requirement groups, see §2.4)
```

---

## 2. Unified format (TypeScript)

These types replace the rough draft in `project-plan.md` §4.3. Every unified record keeps a `source` pointer back to its raw record, so the Data Crosswalk screen can show the original next to the result.

```ts
type InstitutionId = 'RB' | 'NG';
type Season = 'FA' | 'WI' | 'SP' | 'SU';
type Calendar = 'quarter' | 'semester';

interface SourceRef {               // provenance for every unified record
  institution: InstitutionId;
  file: string;                     // e.g. 'riverbend/transcript.json'
  rawId: string;                    // e.g. 'RB-004417|2024FA|MATH|151'
}

interface Institution {
  id: InstitutionId;
  name: string;                     // 'Riverbend Community College'
  calendar: Calendar;
  creditUnit: 'quarter' | 'semester';
  maxCreditsPerTerm: number;        // NG: 18
}

interface Term {
  id: string;                       // 'NG:2027-SP', 'RB:2025-WI'
  institution: InstitutionId;
  season: Season;
  year: number;
  order: number;                    // global chronological index for sorting
  label: string;                    // 'Spring 2027'
  isSummer: boolean;
  source: SourceRef;
}

interface Course {
  id: string;                       // 'NG:MTH-2210', 'RB:MATH-151'
  institution: InstitutionId;
  code: string;                     // display code: 'MTH-2210', 'MATH 151'
  title: string;                    // title case: 'Calculus II'
  credits: number;                  // native units
  creditsSem: number;               // normalized to semester credits (2 decimals)
  prereqs: string[];                // Course ids (parsed for RB)
  seasonsOffered: Season[];
  requirementTags: RequirementTag[];// NG only; RB courses get tags via TransferMapping
  source: SourceRef;
}

type RequirementTag = 'CS_CORE' | 'MATH' | 'CS_ELECTIVE' | 'GEN_ED' | 'FREE_ELECTIVE';

interface Grade { letter: string; points: number }   // { letter: 'B+', points: 3.3 }

interface CourseRecord {            // a completed or in-progress course
  courseId: string;
  termId: string;
  status: 'completed' | 'in_progress' | 'withdrawn';
  grade: Grade | null;
  source: SourceRef;
}

interface TransferMapping {
  id: string;
  fromCourseId: string;             // 'RB:MATH-151'
  toCourseId: string | null;        // 'NG:MTH-1510', or null = elective credit only
  creditsAwardedSem: number;        // converted credits actually awarded
  satisfies: RequirementTag;
  confidence: number;               // 0–1, simulated AI
  rationale: string;                // one line, shown in the UI
  status: 'suggested' | 'accepted' | 'rejected' | 'overridden';
  flags: ('credit_shortfall' | 'partial_sequence' | 'no_direct_equivalent' | 'below_min_grade')[];
}

interface Student {
  id: string;                       // 'stu_maya_reyes'
  displayName: string;              // 'Maya Reyes'
  programId: string;                // 'NG:BSCS'
  load: 'full_time' | 'part_time';
  typicalCreditsPerTerm: [number, number];  // Maya: [9, 10]; drives the "Normal for you" label
  identities: { institution: InstitutionId; localId: string; matchConfidence: number }[];
  records: CourseRecord[];
  transferMappings: TransferMapping[];
  plans: DegreePlan[];
}

interface DegreePlan {
  id: string;
  studentId: string;
  name: string;                     // 'Original plan', 'Finish by Fall 2028'
  isOriginal: boolean;
  terms: { termId: string; courseIds: string[] }[];   // includes empty summer terms
  unscheduled: string[];
  createdAt: string;
  updatedAt: string;
}

interface RequirementGroup {
  id: string;                       // 'CS_CORE'
  label: string;                    // 'CS Core'
  rule: { type: 'all_of'; courseIds: string[] }
      | { type: 'credits_from'; minCredits: number; tag: RequirementTag; minLevel?: number };
}

interface Program {
  id: string;                       // 'NG:BSCS'
  name: string;                     // 'B.S. Computer Science'
  totalCredits: number;             // 120
  groups: RequirementGroup[];
}
```

**Derived values.** These are computed by `planEngine`, never stored: per-term credits, load label, projected finish term, terms remaining, average credits per term, heaviest term, summer terms used, and validation issues.

**localStorage** holds only what the student changes: `crosswalk:v1:{studentId}:plans` (saved scenarios) and `crosswalk:v1:{studentId}:mappingDecisions` (accept, reject and override choices). Seed data stays read-only. "Reset demo data" clears every `crosswalk:v1:*` key.

---

## 3. Mapping rules

Each rule below is a row on the **Data Crosswalk** screen, with an AI badge, a confidence and a rationale.

| # | Raw → Unified | Rule | Example |
|---|---|---|---|
| M1 | Student ids → `Student.identities` | **Record linkage**: match on name + birth year across schools (simulated AI) | `RB-004417` + `N00872311` → `stu_maya_reyes` (0.98) |
| M2 | `TERM_CD` / `termCode` → `Term` | Parse season and year; assign a global `order` | `2025WI` → `RB:2025-WI`; `202701` → `NG:2027-SP` |
| M3 | `QTR_HRS` → `creditsSem` | **× 2/3**, rounded to 2 decimals per course. Totals are computed from the quarter sum to avoid rounding drift | 5 qtr → 3.33 sem; 96 qtr → 64.00 sem |
| M4 | `CRS_SUBJ` + `CRS_NUM` → `code` / `id` | Join with a space for display, a hyphen for the id | `MATH`,`151` → `MATH 151` / `RB:MATH-151` |
| M5 | `CRS_TITLE` → `title` | Upper case → title case, with an exceptions list (`II`, `US`) | `CALCULUS II` → `Calculus II` |
| M6 | `GRD_PTS` → `Grade` | Nearest point on the 4.0 table below | `3.4` → `B+` (3.3) |
| M7 | `PREREQ_TXT` → `prereqs[]` | Parse course references from free text (simulated AI); keep the min grade | `"MATH 141 with C or better"` → `['RB:MATH-141']` |
| M8 | `OFFERED` / `termsOffered` → `seasonsOffered` | Map letters and words to `Season` | `"F,W,S"` → `['FA','WI','SP']` |
| M9 | `ENRL_STATUS` / `loadStatus` → `load` | `PT`/`PART_TIME` → `part_time` | — |
| M10 | RB course → NG course | **Course equivalency** (simulated AI, §3.2) | `RB:CS-141` → `NG:CS-1010` (0.97) |

### 3.1 Grade table (M6)

| Points | ≥3.85 | ≥3.5 | ≥3.15 | ≥2.85 | ≥2.5 | ≥2.15 | ≥1.85 | ≥1.5 | ≥1.15 | ≥0.85 | <0.85 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Letter | A | A- | B+ | B | B- | C+ | C | C- | D+ | D | F |

Transfer credit requires **C (2.0) or better**. Lower grades get the `below_min_grade` flag and are not applied.

### 3.2 Course equivalency rules (M10)

1. **Curated answer key first.** `data/equivalency-key.json` holds the "true" matches. The simulated AI returns these with their confidence and rationale.
2. **Fallback scoring.** For courses not in the key: title keyword overlap (50%), subject match (25%), credit closeness (25%). A score below 0.70 is shown as **Needs review**.
3. **Credit shortfall.** When a transfer meets a *specific required course* (CS Core or Math) with fewer converted credits than Northgate's course, the requirement is still met, but only the converted credits count toward the 120. Flag: `credit_shortfall`. Gen-ed and elective matches aren't flagged, because those requirements already count by credits.
   - **What counts:** every mapping except those that are rejected or below the minimum grade. Suggested matches count provisionally until the student accepts or rejects them.
4. **Partial sequences.** Two of three quarters of a sequence give elective credit, not the semester course. Flag: `partial_sequence` (Sam Okafor's case).
5. **No direct equivalent.** Mapped to a lower-division elective placeholder (`toCourseId: null`, `satisfies: 'FREE_ELECTIVE'` or `'CS_ELECTIVE'`). Flag: `no_direct_equivalent`.
6. **Level rule.** Lower-division Riverbend courses never satisfy upper-division (3000+) Northgate requirements. For example, `MATH 146` (Intro Statistics) does **not** satisfy `STAT-3000`.

### 3.3 Load labels (used by the term board)

Labels are relative to the student's own `typicalCreditsPerTerm`:

| Credits | Label |
|---|---|
| 0 | `No courses` (summer: `Off · optional`) |
| below typical min − 1, and under 12 credits | `Light` (12+ is a full-time load, so it's never "Light") |
| within typical range ± 1 | `Normal for you` |
| above that, up to 18 | `Heavy` |
| over 18 (`maxCreditsPerTerm`) | `Over max (18)`, which is a validation error |

---

## 4. Program: B.S. Computer Science (Northgate, 120 credits)

| Group | Rule | Courses |
|---|---|---|
| **CS Core** (36) | all of | CS-1010, CS-1020, CS-1800, CS-2010, CS-2050, CS-2400, CS-3100, CS-3200, CS-3400, CS-3500, CS-4900, + CS-1500 Intro to Systems* |
| **Math** (18) | all of | MTH-1510 Calc I (4), MTH-2210 Calc II (4), MTH-2410 Linear Algebra (4), MTH-2500 Discrete Math (3), STAT-3000 Probability & Statistics (3) |
| **CS Electives** (6) | credits from `CS_ELECTIVE`, level ≥ 3000 | e.g. CS-3700 HCI, CS-4150 Machine Learning |
| **Gen Ed** (36) | credits from `GEN_ED`, by area: writing 9, oral comm 3, humanities 9, social science 9, lab science 6 | e.g. ENG-1010/1020/2020, COM-1100, ART-1000, PHI-1010, GEN-2300, PSY-1010, ECO-2010, GEN-2400, BIO-1100, CHM-1210 |
| **Free electives** | the rest, up to 120 | any |

_*CS-1500 is waived for students with a transferred Programming II, which applies to Maya. CS Core therefore counts 33 credits for her, and the 3 credits move to free electives. This is a deliberate small rule for the Degree Progress screen to explain._

Key prerequisite chains (these make moves ripple):
`CS-1010 → CS-1020 → CS-2010 → CS-3100`; `CS-2010 + MTH-2410 → CS-4150`; `CS-3200 → CS-4900`; `MTH-1510 → MTH-2210 → STAT-3000`; `CS-2010 → CS-2400 → CS-3400`.

---

## 5. Worked example: Maya Reyes

### 5.1 Identity (M1)

| Riverbend | Northgate | Unified | Confidence |
|---|---|---|---|
| `RB-004417` · MAYA REYES · 2001 | `N00872311` · Maya Reyes · 2001 | `stu_maya_reyes` | 0.98 (name + birth year exact) |

Part-time at both schools. `typicalCreditsPerTerm: [9, 10]`.

### 5.2 Riverbend transcript → transfer credits

12 quarters, Fall 2022 – Spring 2026, all at C or better.

| # | Riverbend | Qtr | → Northgate | Sem | Satisfies | Conf. | Flags / rationale |
|---|---|---|---|---|---|---|---|
| 1 | CS 141 Programming I | 5 | CS-1010 Intro to Programming | 3.33 | CS Core | 0.97 | Same topics and language |
| 2 | CS 142 Programming II | 5 | CS-1020 Object-Oriented Programming | 3.33 | CS Core | 0.94 | Matching outcomes; also waives CS-1500 |
| 3 | MATH 151 Calculus I | 5 | MTH-1510 Calculus I | 3.33 | Math | 0.88 | `credit_shortfall`: NG course is 4 cr; requirement met, 3.33 count |
| 4 | MATH 141 Precalculus | 5 | MTH-1410 Precalculus | 3.33 | Free elective | 0.95 | Below the major's math level |
| 5 | MATH 146 Intro Statistics | 5 | MTH-1460 Elementary Statistics | 3.33 | Free elective | 0.91 | Lower-division; does **not** satisfy STAT-3000 (rule 6) |
| 6 | ENGL 101 Composition I | 5 | ENG-1010 College Writing | 3.33 | Gen Ed · writing | 0.96 | — |
| 7 | ENGL 102 Composition II | 5 | ENG-1020 Research Writing | 3.33 | Gen Ed · writing | 0.93 | — |
| 8 | COMM 110 Public Speaking | 5 | COM-1100 Public Speaking | 3.33 | Gen Ed · oral comm | 0.95 | — |
| 9 | PSYC 100 General Psychology | 5 | PSY-1010 Intro to Psychology | 3.33 | Gen Ed · social sci | 0.96 | — |
| 10 | ECON 201 Microeconomics | 5 | ECO-2010 Principles of Micro | 3.33 | Gen Ed · social sci | 0.94 | — |
| 11 | ANTH 100 Cultural Anthropology | 5 | ANT-1000 Cultural Anthropology | 3.33 | Gen Ed · social sci | 0.92 | — |
| 12 | HIST 120 US History | 5 | HIS-1200 American History | 3.33 | Gen Ed · humanities | 0.90 | — |
| 13 | ART 100 Art Appreciation | 5 | ART-1000 Intro to Art | 3.33 | Gen Ed · humanities | 0.93 | — |
| 14 | PHIL 101 Intro to Philosophy | 5 | PHI-1010 Intro to Philosophy | 3.33 | Gen Ed · humanities | 0.97 | — |
| 15 | BIOL 160 General Biology w/ Lab | 5 | BIO-1100 Biology w/ Lab | 3.33 | Gen Ed · lab sci | 0.92 | — |
| 16 | CHEM 121 Intro Chemistry w/ Lab | 5 | CHM-1210 Chemistry w/ Lab | 3.33 | Gen Ed · lab sci | 0.90 | — |
| 17 | CS 110 Intro to Computing | 4 | CS-1000 Computing Fundamentals | 2.67 | Free elective | 0.89 | Not required for the major |
| 18 | HLTH 110 Personal Wellness | 4 | PE-1100 Wellness | 2.67 | Free elective | 0.87 | — |
| 19 | SPAN 121 Spanish I | 4 | SPA-1010 Elementary Spanish I | 2.67 | Free elective | 0.91 | — |
| 20 | **CS 160 Intro to Web Development** | 4 | _(none)_ → lower-division CS elective | 2.67 | Free elective | **0.64** | **Needs review** · `no_direct_equivalent`; NG has no 1000-level web course |

**Totals:** 96 qtr credits → **64.00 sem credits** · 19 high-confidence matches · **1 needs review** (#20). This is the summary strip on the Transfer Credits screen.

### 5.3 Northgate record

| Term | Course | Cr | Status |
|---|---|---|---|
| Fall 2026 | CS-1800 Ethics in Computing | 3 | in progress |
| Fall 2026 | CS-2050 Unix & Developer Tools | 3 | in progress |
| Fall 2026 | ENG-2020 Technical Writing | 3 | in progress |

9 credits in progress. Projections assume they're completed.

### 5.4 Original plan → finishes Spring 2029

| Term | Courses | Cr | Load |
|---|---|---|---|
| Spring 2027 | CS-2010, MTH-2210, GEN-2300 | 10 | Normal for you |
| Summer 2027 | — | 0 | Off · optional |
| Fall 2027 | CS-2400, MTH-2500, MTH-2410 | 10 | Normal for you |
| Spring 2028 | CS-3100, CS-3200, GEN-2400 | 9 | Normal for you |
| Summer 2028 | — | 0 | Off · optional |
| Fall 2028 | CS-3400, CS-3500, CS-3700 | 9 | Normal for you |
| Spring 2029 | CS-4900, CS-4150, STAT-3000 | 9 | Normal for you |

**Credit check:** 64.00 transfer + 9 in progress + 47 planned = **120.00** ✓ (program total).
Metrics: finish **Spring 2029** · 5 terms · avg 9.4 · heaviest 10 · 0 summers.

### 5.5 "Can I finish by Fall 2028?" → 3 moves

| Move | From → To | Prereq check | Offered? |
|---|---|---|---|
| STAT-3000 | Spring 2029 → **Summer 2027** | MTH-2210 done Spring 2027 ✓ | Summer ✓ |
| CS-4150 | Spring 2029 → **Summer 2028** | CS-2010 (Sp 27) ✓, MTH-2410 (Fa 27) ✓ | Summer (online) ✓ |
| CS-4900 | Spring 2029 → **Fall 2028** | CS-3200 (Sp 28) ✓ | Fall ✓ |

Result: Summer 2027 **3** · Summer 2028 **3** · Fall 2028 **12** (Heavy) · Spring 2029 **0**.
Metrics: finish **Fall 2028** (▲ 1 term sooner) · 6 terms · avg 7.8 · heaviest 12 · 2 summers. Confidence shown: **High · 86%**.

These numbers match the Pathway Planner wireframe.

---

## 6. File layout (Phase 1 output)

```
data/
  riverbend/   courses.json  students.json  transcript.json
  northgate/   courses.json  students.json  enrollments.json  plans.json  programs.json
  equivalency-key.json        # curated "true" mappings + rationales
  schema-mappings.json        # M1–M10 rows for the Data Crosswalk screen
scripts/
  generate-seed.ts            # deterministic (seeded) synthetic generator
src/lib/
  types.ts                    # §2 types
  unify.ts                    # raw → unified, applying §3 rules
```

Also generated: `data/demo-personas.json` (each student's situation and typical load, for the demo only). Catalog size: 33 Riverbend courses, 55 Northgate courses.

## 7. Phase 1 results (`npm run check:data`)

| Student | Original plan finishes | Total | Transferred | Notes |
|---|---|---|---|---|
| Maya Reyes | Spring 2029 | 120.00 | 64.00 | Demo hero; "Finish by Fall 2028" path checks out (6 terms, avg 7.83, heaviest 12) |
| Jordan Kim | Spring 2028 | 120.00 | — | On track |
| Priya Nair | Fall 2028 | 121.00 | 60.00 | Clean transfer, all high-confidence |
| Marcus Bell | Fall 2028 | 120.00 | — | Calculus II withdrawal pushes his math chain back |
| Elena Petrova | Fall 2030 | 120.00 | — | 9 credits per term |
| Dev Patel | Spring 2028 | 120.00 | — | Spring 2026 off; Machine Learning is spring/summer only |
| Sam Okafor | Spring 2029 | 120.33 | 33.33 | Partial physics → elective credit; SOC 101 at C- doesn't transfer |
| Lena Fischer | Fall 2027 | 120.00 | — | Uses summers |
| Chris Alvarez | Not yet | 116.00 | — | Plan only covers 3 terms; 2 courses unscheduled (expected) |
| Taylor Brooks | Spring 2028 | 120.00 | — | Spring 2027 at 21 credits, over the 18 max (expected) |

## 8. Decisions after Phase 1 review

- **Single-course final terms stay** (Priya, Marcus, Elena). The "Light" load label explains them, and they give the Pathway Planner something to tidy up.
- **Pending course matches count toward totals.** Every match counts unless it's rejected or below a C, including ones still marked "suggested". Rejecting one (e.g. Maya's CS 160) removes its credits right away, so totals and the finish term update. This is a deliberate demo moment.
- **"Today" is fixed at Fall 2026** (`currentTerm: "202608"` in `data/northgate/institution.json`). Fall 2026 is in progress and plans start Spring 2027, whatever the real date, so the demo always looks the same.
- **Transfer list order:** items needing review come first, then courses that didn't transfer, then matched courses in transcript order (oldest term first).

## 9. Phase 2 changes

- **`DegreePlan.offTermIds`**: terms the student chose to sit out. They show as "Term off" (gray); courses placed in an off term are flagged.
- **`Program.waivers`**: waiver rules now live on the program (e.g. CS-1500 is waived when CS-1020 is transferred in). Waivers are worked out from the matches that currently count, so rejecting CS 142 brings CS-1500 back.
- **Browser storage** (`src/lib/storage.ts`): each value is saved as `{ v: 1, data }` under `crosswalk:v1:{studentId}:plans` or `crosswalk:v1:{studentId}:mappingDecisions`. Bad JSON, another version, or a scenario that mentions an unknown course is ignored rather than crashing. If `localStorage` is blocked, changes last for the session only.
- **Course-match decisions** apply on top of the seed: accepted, rejected, or overridden (with the chosen Northgate course). Rejecting Maya's CS 160 drops her to 117.33 credits and the plan no longer finishes.

## 10. Open items

- Confirm "120 credits" and the gen-ed area split are fine as plausible synthetic numbers.
