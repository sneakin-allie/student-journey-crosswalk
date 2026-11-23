// Plan engine: requirement progress, finish term, per-term load and validation.
// Pure functions over UnifiedData; the UI and scripts/check-data.ts share them.
import { qtrTotalToSem, round2 } from './credits';
import type { Course, DegreePlan, GenEdArea, Program, Student, UnifiedData } from './types';

export type LoadLabel = 'No courses' | 'Off · optional' | 'Light' | 'Normal for you' | 'Heavy' | 'Over max';

export interface TermSummary {
  termId: string;
  label: string;
  isSummer: boolean;
  credits: number;
  load: LoadLabel;
}

export type IssueKind = 'prereq_order' | 'not_offered' | 'over_max' | 'duplicate' | 'incomplete';

export interface PlanIssue {
  kind: IssueKind;
  termId?: string;
  courseId?: string;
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

export function loadLabel(credits: number, isSummer: boolean, typical: [number, number], max: number): LoadLabel {
  if (credits === 0) return isSummer ? 'Off · optional' : 'No courses';
  if (credits > max) return 'Over max';
  if (credits < typical[0] - 1) return 'Light';
  if (credits <= typical[1] + 1) return 'Normal for you';
  return 'Heavy';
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
  const waived = new Set(student.waivedCourseIds);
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
  for (const pt of ordered) {
    const term = termById.get(pt.termId)!;
    let credits = 0;
    for (const id of pt.courseIds) {
      const c = courseById.get(id);
      if (!c) continue;
      credits += c.credits;
      if (doneBefore.has(id) || seen.has(id)) {
        issues.push({ kind: 'duplicate', termId: term.id, courseId: id, message: `${c.code} is already completed or planned.` });
      }
      seen.add(id);
      const missingPre = c.prereqs.filter((p) => !doneBefore.has(p));
      if (missingPre.length) {
        const names = missingPre.map((p) => courseById.get(p)?.code ?? p).join(', ');
        issues.push({ kind: 'prereq_order', termId: term.id, courseId: id, message: `${c.code} needs ${names} first.` });
      }
      if (!c.seasonsOffered.includes(term.season)) {
        issues.push({ kind: 'not_offered', termId: term.id, courseId: id, message: `${c.code} isn't offered in ${term.label.split(' ')[0]}.` });
      }
      addCourse(running, c, c.credits);
    }
    plannedCredits += credits;
    if (credits > maxCredits) {
      issues.push({ kind: 'over_max', termId: term.id, message: `${term.label} has ${credits} credits (max ${maxCredits}).` });
    }
    pt.courseIds.forEach((id) => doneBefore.add(id));
    if (!finishTermId && credits > 0 && allMet(running)) finishTermId = term.id;
    terms.push({
      termId: term.id,
      label: term.label,
      isSummer: term.isSummer,
      credits,
      load: loadLabel(credits, term.isSummer, student.typicalCreditsPerTerm, maxCredits),
    });
  }

  const groups = evaluateGroups(program, running, waived, courseById);
  if (!finishTermId) {
    const short = groups.filter((g) => !g.met).map((g) => g.label);
    const creditGap = round2(program.totalCredits - running.totalCredits);
    issues.push({
      kind: 'incomplete',
      message:
        `Plan doesn't finish the degree yet` +
        (short.length ? `: ${short.join(', ')} not met` : '') +
        (creditGap > EPS ? `${short.length ? ';' : ':'} ${creditGap} credits short` : '') +
        '.',
    });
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
