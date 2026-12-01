// Plan engine: requirement progress, finish term, per-term load and validation.
// Pure functions over UnifiedData; the UI and scripts/check-data.ts share them.
import { qtrTotalToSem, round2 } from './credits';
import type { Course, DegreePlan, GenEdArea, Program, Student, UnifiedData } from './types';

export type LoadLabel = 'No courses' | 'Off · optional' | 'Term off' | 'Light' | 'Normal for you' | 'Heavy' | 'Over max';

export interface TermSummary {
  termId: string;
  label: string;
  isSummer: boolean;
  /** The student chose to sit this term out. */
  isOff: boolean;
  credits: number;
  load: LoadLabel;
}

export type IssueKind = 'prereq_order' | 'not_offered' | 'over_max' | 'duplicate' | 'incomplete' | 'off_term';

export interface PlanIssue {
  kind: IssueKind;
  /** All current kinds break the plan; 'warning' is reserved for softer checks. */
  severity: 'error' | 'warning';
  termId?: string;
  courseId?: string;
  /** Plain-language headline, cause first: "Spring 2027 is over the credit limit". */
  title: string;
  /** One line of detail and, where possible, what to do. */
  message: string;
}

export interface GroupProgress {
  groupId: string;
  label: string;
  met: boolean;
  credits: number;
  minCredits: number;
  missing: string[]; // course ids (all_of) or area names (gen ed)
}

export interface PlanEvaluation {
  transferCredits: number;
  completedCredits: number; // Northgate, completed
  inProgressCredits: number;
  plannedCredits: number;
  totalCredits: number;
  groups: GroupProgress[];
  finishTermId: string | null;
  terms: TermSummary[];
  metrics: {
    finishLabel: string;
    termsRemaining: number;
    avgCreditsPerTerm: number;
    heaviest: { termId: string | null; label: string; credits: number };
    summersUsed: number;
  };
  issues: PlanIssue[];
}

const EPS = 0.005;

/** Never call 12+ credits "Light": that's a full-time load even for a heavy-load student. */
export const FULL_TIME_CREDITS = 12;

export function loadLabel(
  credits: number,
  isSummer: boolean,
  typical: [number, number],
  max: number,
  isOff = false,
): LoadLabel {
  if (credits === 0) return isOff ? 'Term off' : isSummer ? 'Off · optional' : 'No courses';
  if (credits > max) return 'Over max';
  if (credits < typical[0] - 1 && credits < FULL_TIME_CREDITS) return 'Light';
  if (credits <= typical[1] + 1) return 'Normal for you';
  return 'Heavy';
}

/**
 * Northgate courses the student already has before any plan term: completed or in progress,
 * transferred in (applied matches only), or waived.
 */
export function completedCourseIds(data: UnifiedData, student: Student): Set<string> {
  const ng = new Set(data.courses.filter((c) => c.institution === 'NG').map((c) => c.id));
  const ids = waivedCourseIds(data, student);
  for (const r of student.records) if (ng.has(r.courseId) && r.status !== 'withdrawn') ids.add(r.courseId);
  for (const m of appliedMappings(student)) if (m.toCourseId) ids.add(m.toCourseId);
  return ids;
}

/**
 * Waived courses, worked out from the transfer matches that currently count. Rejecting the match
 * that triggers a waiver (e.g. CS 142 → CS-1020 waives CS-1500) removes the waiver too.
 */
export function waivedCourseIds(data: UnifiedData, student: Student): Set<string> {
  const program = data.programs.find((p) => p.id === student.programId);
  const transferred = new Set(appliedMappings(student).map((m) => m.toCourseId).filter(Boolean) as string[]);
  return new Set((program?.waivers ?? []).filter((w) => transferred.has(w.whenCourseId)).map((w) => w.courseId));
}

/** Transfer mappings that count: everything not rejected and not below the minimum grade. */
export function appliedMappings(student: Student) {
  return student.transferMappings.filter((m) => m.status !== 'rejected' && !m.flags.includes('below_min_grade'));
}

interface Earned {
  courses: Map<string, number>; // Northgate course id → credits counted
  extraCredits: number; // credit with no Northgate course (elective-only transfers)
  areaCredits: Partial<Record<GenEdArea, number>>;
  totalCredits: number;
}

function emptyEarned(): Earned {
  return { courses: new Map(), extraCredits: 0, areaCredits: {}, totalCredits: 0 };
}

function cloneEarned(e: Earned): Earned {
  return {
    courses: new Map(e.courses),
    extraCredits: e.extraCredits,
    areaCredits: { ...e.areaCredits },
    totalCredits: e.totalCredits,
  };
}

function addCourse(e: Earned, c: Course, credits: number) {
  if (e.courses.has(c.id)) return;
  e.courses.set(c.id, credits);
  e.totalCredits += credits;
  if (c.genEdArea) e.areaCredits[c.genEdArea] = (e.areaCredits[c.genEdArea] ?? 0) + credits;
}

function evaluateGroups(program: Program, e: Earned, waived: Set<string>, courseById: Map<string, Course>): GroupProgress[] {
  return program.groups.map((g) => {
    const r = g.rule;
    if (r.type === 'all_of') {
      const missing = r.courseIds.filter((id) => !e.courses.has(id) && !waived.has(id));
      const credits = r.courseIds.reduce((s, id) => s + (e.courses.get(id) ?? 0), 0);
      return { groupId: g.id, label: g.label, met: missing.length === 0, credits: round2(credits), minCredits: g.minCredits, missing };
    }
    if (r.type === 'credits_from') {
      let credits = 0;
      for (const [id, cr] of e.courses) {
        const c = courseById.get(id);
        if (c?.requirementTags.includes(r.tag) && c.level >= (r.minLevel ?? 0)) credits += cr;
      }
      return {
        groupId: g.id,
        label: g.label,
        met: credits >= r.minCredits - EPS,
        credits: round2(credits),
        minCredits: r.minCredits,
        missing: credits >= r.minCredits - EPS ? [] : [`${round2(r.minCredits - credits)} credits`],
      };
    }
    const missing = (Object.keys(r.minByArea) as GenEdArea[]).filter(
      (a) => (e.areaCredits[a] ?? 0) < r.minByArea[a] - EPS,
    );
    const credits = (Object.keys(r.minByArea) as GenEdArea[]).reduce(
      (s, a) => s + Math.min(e.areaCredits[a] ?? 0, r.minByArea[a]),
      0,
    );
    return { groupId: g.id, label: g.label, met: missing.length === 0, credits: round2(credits), minCredits: g.minCredits, missing };
  });
}

export function evaluatePlan(data: UnifiedData, student: Student, plan: DegreePlan): PlanEvaluation {
  const courseById = new Map(data.courses.map((c) => [c.id, c]));
  const termById = new Map(data.terms.map((t) => [t.id, t]));
  const program = data.programs.find((p) => p.id === student.programId)!;
  const maxCredits = data.institutions.find((i) => i.id === 'NG')!.maxCreditsPerTerm;
  const waived = waivedCourseIds(data, student);
  const issues: PlanIssue[] = [];

  // ---- Credit already earned or in progress ----
  const base = emptyEarned();
  const applied = appliedMappings(student);
  const transferCredits = qtrTotalToSem(applied.map((m) => m.creditsQtr));
  for (const m of applied) {
    const to = m.toCourseId ? courseById.get(m.toCourseId) : undefined;
    if (to && !base.courses.has(to.id)) {
      base.courses.set(to.id, m.creditsAwardedSem);
      if (to.genEdArea) base.areaCredits[to.genEdArea] = (base.areaCredits[to.genEdArea] ?? 0) + m.creditsAwardedSem;
    } else if (m.genEdArea) {
      base.areaCredits[m.genEdArea] = (base.areaCredits[m.genEdArea] ?? 0) + m.creditsAwardedSem;
    }
  }
  base.totalCredits = transferCredits; // exact total from the quarter sum (M3)

  let completedCredits = 0;
  let inProgressCredits = 0;
  for (const r of student.records) {
    const c = courseById.get(r.courseId);
    if (!c || c.institution !== 'NG' || r.status === 'withdrawn') continue;
    if (base.courses.has(c.id)) continue;
    addCourse(base, c, c.credits);
    if (r.status === 'completed') completedCredits += c.credits;
    else inProgressCredits += c.credits;
  }

  // ---- Walk the plan ----
  const ordered = [...plan.terms].sort((a, b) => termById.get(a.termId)!.order - termById.get(b.termId)!.order);
  const running = cloneEarned(base);
  const doneBefore = new Set<string>([...base.courses.keys(), ...waived]);
  const seen = new Set<string>();
  let plannedCredits = 0;
  let finishTermId: string | null = null;
  const allMet = (e: Earned) =>
    evaluateGroups(program, e, waived, courseById).every((g) => g.met) && e.totalCredits >= program.totalCredits - EPS;
  if (allMet(running)) finishTermId = data.currentTermId;

  const terms: TermSummary[] = [];
  const offTerms = new Set(plan.offTermIds ?? []);
  for (const pt of ordered) {
    const term = termById.get(pt.termId)!;
    const isOff = offTerms.has(term.id);
    let credits = 0;
    if (isOff && pt.courseIds.length) {
      issues.push({
        kind: 'off_term',
        severity: 'error',
        termId: term.id,
        title: `${term.label} is marked as a term off`,
        message: `Move its courses to another term, or turn the term back on.`,
      });
    }
    for (const id of pt.courseIds) {
      const c = courseById.get(id);
      if (!c) continue;
      credits += c.credits;
      if (doneBefore.has(id) || seen.has(id)) {
        issues.push({
          kind: 'duplicate',
          severity: 'error',
          termId: term.id,
          courseId: id,
          title: `${c.code} is in the plan twice`,
          message: `${c.code} is already completed or planned in another term. Remove one.`,
        });
      }
      seen.add(id);
      const missingPre = c.prereqs.filter((p) => !doneBefore.has(p));
      if (missingPre.length) {
        const names = missingPre.map((p) => courseById.get(p)?.code ?? p).join(', ');
        issues.push({
          kind: 'prereq_order',
          severity: 'error',
          termId: term.id,
          courseId: id,
          title: `${c.code} comes before its prerequisite`,
          message: `${c.code} needs ${names} first. Move it to a later term.`,
        });
      }
      if (!c.seasonsOffered.includes(term.season)) {
        issues.push({
          kind: 'not_offered',
          severity: 'error',
          termId: term.id,
          courseId: id,
          title: `${c.code} isn't offered in ${term.label.split(' ')[0]}`,
          message: `Move ${c.code} to a term when it runs.`,
        });
      }
      addCourse(running, c, c.credits);
    }
    plannedCredits += credits;
    if (credits > maxCredits) {
      issues.push({
        kind: 'over_max',
        severity: 'error',
        termId: term.id,
        title: `${term.label} is over the credit limit`,
        message: `${credits} credits planned; the max is ${maxCredits}. Move ${credits - maxCredits} or more credits to another term.`,
      });
    }
    pt.courseIds.forEach((id) => doneBefore.add(id));
    if (!finishTermId && credits > 0 && allMet(running)) finishTermId = term.id;
    terms.push({
      termId: term.id,
      label: term.label,
      isSummer: term.isSummer,
      isOff,
      credits,
      load: loadLabel(credits, term.isSummer, student.typicalCreditsPerTerm, maxCredits, isOff),
    });
  }

  const groups = evaluateGroups(program, running, waived, courseById);
  if (!finishTermId) {
    // Lead with the cause the student can act on: courses that aren't in any term.
    const codes = plan.unscheduled.map((id) => courseById.get(id)?.code ?? id);
    const short = groups.filter((g) => !g.met).map((g) => g.label);
    const creditGap = round2(program.totalCredits - running.totalCredits);
    if (codes.length) {
      issues.push({
        kind: 'incomplete',
        severity: 'error',
        title: `${codes.length} ${codes.length === 1 ? "course isn't" : "courses aren't"} in any term yet`,
        message: `${joinList(codes)} ${codes.length === 1 ? 'needs' : 'need'} a term to finish the degree.`,
      });
    } else {
      issues.push({
        kind: 'incomplete',
        severity: 'error',
        title: short.length
          ? "This plan doesn't finish the degree"
          : `This plan is ${creditGap} credits short of ${program.totalCredits}`,
        message: short.length
          ? `Still needed: ${joinList(short)}${creditGap > EPS ? `, plus ${creditGap} more credits` : ''}.`
          : 'Add an elective to any term to reach the total.',
      });
    }
  }

  // ---- Metrics (through the finish term) ----
  const finishOrder = finishTermId ? termById.get(finishTermId)!.order : Infinity;
  const active = terms.filter((t) => t.credits > 0 && termById.get(t.termId)!.order <= finishOrder);
  const heaviest = active.reduce<TermSummary | null>((h, t) => (!h || t.credits > h.credits ? t : h), null);
  return {
    transferCredits,
    completedCredits,
    inProgressCredits,
    plannedCredits,
    totalCredits: round2(running.totalCredits),
    groups,
    finishTermId,
    terms,
    metrics: {
      finishLabel: finishTermId ? termById.get(finishTermId)!.label : 'Not yet',
      termsRemaining: active.length,
      avgCreditsPerTerm: active.length ? round2(active.reduce((s, t) => s + t.credits, 0) / active.length) : 0,
      heaviest: { termId: heaviest?.termId ?? null, label: heaviest?.label ?? '—', credits: heaviest?.credits ?? 0 },
      summersUsed: active.filter((t) => t.isSummer).length,
    },
    issues,
  };
}

/** Returns a copy of the plan with one course moved (used by scenarios and tests). */
export function moveCourse(plan: DegreePlan, courseId: string, toTermId: string | 'unscheduled'): DegreePlan {
  const terms = plan.terms.map((t) => ({ ...t, courseIds: t.courseIds.filter((id) => id !== courseId) }));
  const unscheduled = plan.unscheduled.filter((id) => id !== courseId);
  if (toTermId === 'unscheduled') unscheduled.push(courseId);
  else {
    const target = terms.find((t) => t.termId === toTermId);
    if (!target) throw new Error(`Term ${toTermId} is not in this plan`);
    target.courseIds.push(courseId);
  }
  return { ...plan, terms, unscheduled, updatedAt: new Date(0).toISOString() };
}

/** ['A','B','C'] → "A, B and C" */
function joinList(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}
