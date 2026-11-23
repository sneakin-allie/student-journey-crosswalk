// Generates the synthetic raw data in data/. Deterministic: same input → same output.
// Usage: npm run seed
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  DemoPersona,
  NGCourse,
  NGEnrollment,
  NGPlan,
  NGStudent,
  RBStudent,
  RBTranscriptRow,
} from '../src/lib/raw';
import { MIN_TRANSFER_POINTS, QTR_TO_SEM } from '../src/lib/credits';
import { ngCodeFromTermId, nextNGTerm, orderOfTermId, parseTermId } from '../src/lib/terms';
import {
  EQUIVALENCY_KEY,
  FREE_POOL,
  NG_COURSES,
  NG_INSTITUTION,
  NG_PROGRAM,
  RB_COURSES,
  RB_INSTITUTION,
  ROADMAP,
} from './seed/catalogs';
import { SCHEMA_MAPPINGS } from './seed/schemaMappings';
import { STUDENTS, type StudentSpec } from './seed/students';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'data');
const CURRENT_TERM = 'NG:2026-FA';
const PROGRAM_TOTAL = NG_PROGRAM.totalHours;

// ---- Seeded randomness (mulberry32) ----------------------------------------------
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function seedFrom(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
const NG_LETTERS = ['A', 'A', 'A-', 'A-', 'B+', 'B+', 'B', 'B', 'B-', 'C+'];

// ---- Catalog lookups -------------------------------------------------------------
const NG = new Map<string, NGCourse>(NG_COURSES.map((c) => [c.courseId, c]));
const RB = new Map(RB_COURSES.map((c) => [`${c.CRS_SUBJ} ${c.CRS_NUM}`, c]));
const KEY = new Map(EQUIVALENCY_KEY.entries.map((e) => [e.from, e]));
const ngCourse = (id: string) => {
  const c = NG.get(id);
  if (!c) throw new Error(`Unknown Northgate course ${id}`);
  return c;
};
const area = (c: NGCourse) => c.attributes.find((a) => a.startsWith('GEN_ED:'))?.split(':')[1];
const has = (c: NGCourse, attr: string) => c.attributes.includes(attr);
const SEASON_WORD = { FA: 'FALL', SP: 'SPRING', SU: 'SUMMER' } as const;
const offeredIn = (c: NGCourse, termId: string) => {
  const s = parseTermId(termId).season;
  return s !== 'WI' && c.termsOffered.includes(SEASON_WORD[s]);
};

// ---- Degree bookkeeping used while generating --------------------------------------
interface Ledger {
  satisfied: Set<string>; // Northgate course ids done (completed, transferred, waived, or in progress)
  credits: number;
  areaCredits: Record<string, number>;
  electiveCredits: number;
}
function newLedger(): Ledger {
  return { satisfied: new Set(), credits: 0, areaCredits: {}, electiveCredits: 0 };
}
function addToLedger(l: Ledger, courseId: string | null, credits: number, genArea?: string, elective = false) {
  if (courseId) l.satisfied.add(courseId);
  l.credits += credits;
  if (genArea) l.areaCredits[genArea] = (l.areaCredits[genArea] ?? 0) + credits;
  if (elective) l.electiveCredits += credits;
}
const GEN_ED_MINS = (NG_PROGRAM.requirements.find((r) => r.type === 'GEN_ED') as { areas: Record<string, number> }).areas;

/** Riverbend transcript → applied transfers (mirrors src/lib/unify.ts rules). */
function applyTransfers(spec: StudentSpec, l: Ledger) {
  if (!spec.rb) return;
  const passed = spec.rb.transcript
    .map(([, course, points]) => ({ course, points: points ?? 3 }))
    .filter((r) => r.points >= MIN_TRANSFER_POINTS)
    .map((r) => r.course);
  const inSequence = new Set<string>();
  for (const seq of EQUIVALENCY_KEY.sequences) {
    const taken = seq.from.filter((f) => passed.includes(f));
    taken.forEach((f) => inSequence.add(f));
    if (taken.length === seq.from.length) {
      const qtr = taken.reduce((s, f) => s + RB.get(f)!.QTR_HRS, 0) * QTR_TO_SEM;
      seq.to.forEach((t) => addToLedger(l, t, qtr / seq.to.length, area(ngCourse(t))));
    } else {
      taken.forEach((f) => addToLedger(l, null, RB.get(f)!.QTR_HRS * QTR_TO_SEM));
    }
  }
  for (const course of passed) {
    if (inSequence.has(course)) continue;
    const e = KEY.get(course);
    if (!e) throw new Error(`No equivalency for ${course}`);
    const sem = RB.get(course)!.QTR_HRS * QTR_TO_SEM;
    const target = e.to ? ngCourse(e.to) : undefined;
    addToLedger(l, e.to, sem, target ? area(target) : undefined, !!target && has(target, 'CS_ELECTIVE'));
  }
  for (const w of NG_PROGRAM.waivers) if (l.satisfied.has(w.whenTransferOf)) l.satisfied.add(w.courseId);
}

function addNGCourse(l: Ledger, id: string) {
  const c = ngCourse(id);
  addToLedger(l, id, c.semesterHours, area(c), has(c, 'CS_ELECTIVE') && Number(id.split('-')[1]) >= 3000);
}

/** Courses still to take: roadmap order, trimmed/filled so the total lands at 120 with every group met. */
function remainingCourses(l: Ledger): string[] {
  const pool = ROADMAP.flat().filter((id) => !l.satisfied.has(id));
  const sum = () => l.credits + pool.reduce((s, id) => s + ngCourse(id).semesterHours, 0);
  const areaTotal = (a: string, without?: string) =>
    (l.areaCredits[a] ?? 0) +
    pool.filter((id) => id !== without && area(ngCourse(id)) === a).reduce((s, id) => s + ngCourse(id).semesterHours, 0);
  const electiveTotal = (without?: string) =>
    l.electiveCredits +
    pool
      .filter((id) => id !== without && has(ngCourse(id), 'CS_ELECTIVE'))
      .reduce((s, id) => s + ngCourse(id).semesterHours, 0);
  const removable = (id: string) => {
    const c = ngCourse(id);
    if (has(c, 'FREE_ELECTIVE')) return true;
    const a = area(c);
    if (a) return areaTotal(a, id) >= GEN_ED_MINS[a];
    if (has(c, 'CS_ELECTIVE')) return electiveTotal(id) >= 6;
    return false;
  };
  for (const id of [...pool].reverse()) {
    if (removable(id) && sum() - ngCourse(id).semesterHours >= PROGRAM_TOTAL - 0.005) pool.splice(pool.indexOf(id), 1);
  }
  for (const id of FREE_POOL) {
    if (sum() >= PROGRAM_TOTAL - 0.005) break;
    if (!l.satisfied.has(id) && !pool.includes(id)) pool.push(id);
  }
  return pool;
}

/** Greedy term-by-term scheduler: prereqs first, offered that season, up to the target load. */
function schedule(spec: StudentSpec, l: Ledger, startTerm: string, pool: string[]) {
  const byTerm: Record<string, { taken: string[]; withdrawn: string[] }> = {};
  let term = startTerm;
  for (let guard = 0; pool.length && guard < 40; guard++, term = nextNGTerm(term)) {
    const summer = parseTermId(term).season === 'SU';
    const target = summer ? spec.summerTarget ?? 0 : spec.target;
    if (target === 0 || spec.offTerms?.includes(term)) continue;
    const done = new Set(l.satisfied);
    const picked: string[] = [];
    const withdrawn: string[] = [];
    let load = 0;
    for (const id of [...pool]) {
      const c = ngCourse(id);
      if (load + c.semesterHours > target) continue;
      if (!offeredIn(c, term)) continue;
      if (!c.prerequisites.every((p) => done.has(p))) continue;
      load += c.semesterHours;
      if (spec.withdrawals?.some((w) => w.courseId === id && w.termId === term)) {
        withdrawn.push(id);
        continue;
      }
      picked.push(id);
      pool.splice(pool.indexOf(id), 1);
    }
    picked.forEach((id) => addNGCourse(l, id));
    byTerm[term] = { taken: picked, withdrawn };
  }
  if (pool.length) throw new Error(`${spec.key}: could not schedule ${pool.join(', ')}`);
  return byTerm;
}

// ---- Build raw records per student ----------------------------------------------------
const rbStudents: RBStudent[] = [];
const rbTranscript: RBTranscriptRow[] = [];
const ngStudents: NGStudent[] = [];
const ngEnrollments: NGEnrollment[] = [];
const ngPlans: NGPlan[] = [];
const personas: DemoPersona[] = [];
const summary: string[] = [];

for (const spec of STUDENTS) {
  const rand = rng(seedFrom(spec.key));
  const ledger = newLedger();

  // Riverbend
  if (spec.rb) {
    rbStudents.push({
      STU_ID: spec.rb.id,
      FIRST_NM: spec.rb.first,
      LAST_NM: spec.rb.last,
      PROG_CD: 'AS-CS-XFER',
      ENRL_STATUS: spec.rb.status,
      BIRTH_YR: spec.birthYear,
    });
    for (const [term, course, pts] of spec.rb.transcript) {
      const c = RB.get(course);
      if (!c) throw new Error(`Unknown Riverbend course ${course}`);
      const points = pts ?? Math.round((2.6 + rand() * 1.4) * 10) / 10;
      rbTranscript.push({
        STU_ID: spec.rb.id,
        TERM_CD: term,
        CRS_SUBJ: c.CRS_SUBJ,
        CRS_NUM: c.CRS_NUM,
        ATT_HRS: c.QTR_HRS,
        ERN_HRS: points >= 0.85 ? c.QTR_HRS : 0,
        GRD_PTS: points,
      });
    }
    applyTransfers(spec, ledger);
  }

  // Northgate history + plan
  const history: Record<string, { taken: string[]; withdrawn: string[] }> = {};
  let planTerms: Record<string, string[]> = {};
  let unplaced: string[] = [];

  for (const [term, ids] of Object.entries(spec.ngHistory ?? {})) {
    history[term] = { taken: ids, withdrawn: [] };
    ids.forEach((id) => addNGCourse(ledger, id));
  }

  if (spec.explicitPlan) {
    planTerms = spec.explicitPlan;
  } else {
    const lastHistory = Object.keys(spec.ngHistory ?? {}).sort((a, b) => orderOfTermId(a) - orderOfTermId(b)).pop();
    const start = lastHistory ? nextNGTerm(lastHistory) : spec.ngAdmit;
    const byTerm = schedule(spec, ledger, start, remainingCourses(ledger));
    for (const [term, v] of Object.entries(byTerm)) {
      if (orderOfTermId(term) <= orderOfTermId(CURRENT_TERM)) history[term] = v;
      else if (v.taken.length) planTerms[term] = v.taken;
    }
    if (spec.planTermLimit) {
      const ordered = Object.keys(planTerms).sort((a, b) => orderOfTermId(a) - orderOfTermId(b));
      let kept = 0;
      for (const t of ordered) {
        if (parseTermId(t).season !== 'SU') kept++;
        if (kept > spec.planTermLimit) {
          unplaced.push(...planTerms[t]);
          delete planTerms[t];
        }
      }
    }
    if (spec.overloadTerm) {
      const ordered = Object.keys(planTerms).sort((a, b) => orderOfTermId(a) - orderOfTermId(b));
      // Latest plan term holding an elective with no prerequisites that's offered in the overload term.
      let from: string | undefined;
      let mover: string | undefined;
      for (const t of [...ordered].reverse()) {
        if (t === spec.overloadTerm) continue;
        mover = planTerms[t].find((id) => {
          const c = ngCourse(id);
          return !has(c, 'CS_CORE') && !has(c, 'MATH_REQ') && c.prerequisites.length === 0 && offeredIn(c, spec.overloadTerm!);
        });
        if (mover) {
          from = t;
          break;
        }
      }
      if (!mover || !from) throw new Error(`${spec.key}: nothing to move for overload`);
      planTerms[from] = planTerms[from].filter((id) => id !== mover);
      if (!planTerms[from].length) delete planTerms[from];
      (planTerms[spec.overloadTerm] ??= []).push(mover);
    }
  }

  for (const [term, v] of Object.entries(history)) {
    const inProgress = term === CURRENT_TERM;
    for (const id of v.taken) {
      ngEnrollments.push({
        studentNumber: spec.ngId,
        termCode: ngCodeFromTermId(term),
        courseId: id,
        status: inProgress ? 'ENROLLED' : 'COMPLETED',
        grade: inProgress ? null : NG_LETTERS[Math.floor(rand() * NG_LETTERS.length)],
      });
    }
    for (const id of v.withdrawn) {
      ngEnrollments.push({
        studentNumber: spec.ngId,
        termCode: ngCodeFromTermId(term),
        courseId: id,
        status: 'WITHDRAWN',
        grade: 'W',
      });
    }
  }

  ngStudents.push({
    studentNumber: spec.ngId,
    name: { given: spec.given, family: spec.family },
    program: 'BSCS',
    ...(spec.priorProgram ? { priorProgram: spec.priorProgram, programChangeTerm: spec.programChangeTerm } : {}),
    admitTerm: ngCodeFromTermId(spec.ngAdmit),
    loadStatus: spec.load === 'FT' ? 'FULL_TIME' : 'PART_TIME',
    birthYear: spec.birthYear,
  });

  ngPlans.push({
    planId: `pln_${spec.ngId.slice(-4)}`,
    studentNumber: spec.ngId,
    label: 'Advisor plan',
    createdOn: '2026-09-15',
    terms: Object.entries(planTerms)
      .sort(([a], [b]) => orderOfTermId(a) - orderOfTermId(b))
      .map(([t, ids]) => ({ termCode: ngCodeFromTermId(t), courseIds: ids })),
    unplaced,
  });

  personas.push({
    studentNumber: spec.ngId,
    situation: spec.situation,
    typicalCreditsPerTerm: spec.typical,
    demoOrder: spec.demoOrder,
  });

  const planned = Object.values(planTerms).flat().length;
  summary.push(`${spec.given.padEnd(7)} history terms ${Object.keys(history).length}, planned courses ${planned}, unplaced ${unplaced.length}`);
}

// ---- Write files ---------------------------------------------------------------------------
function write(rel: string, data: unknown) {
  const file = join(OUT, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}

write('riverbend/institution.json', RB_INSTITUTION);
write('riverbend/courses.json', RB_COURSES);
write('riverbend/students.json', rbStudents);
write('riverbend/transcript.json', rbTranscript);
write('northgate/institution.json', NG_INSTITUTION);
write('northgate/courses.json', NG_COURSES);
write('northgate/programs.json', [NG_PROGRAM]);
write('northgate/students.json', ngStudents);
write('northgate/enrollments.json', ngEnrollments);
write('northgate/plans.json', ngPlans);
write('equivalency-key.json', EQUIVALENCY_KEY);
write('schema-mappings.json', SCHEMA_MAPPINGS);
write('demo-personas.json', personas.sort((a, b) => a.demoOrder - b.demoOrder));

console.log('Seed data written to data/ (all synthetic)');
summary.forEach((s) => console.log('  ' + s));
