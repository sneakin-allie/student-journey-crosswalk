// Plan actions (Phase 2): move, lighter term, take a term off, use summer, finish by a term.
// Every action is a pure function: (data, student, plan, ...) → ScenarioResult with a new plan.
// The moves list feeds the AI suggestion strip (Phase 3) and the Compare screen (Phase 4).
import { completedCourseIds, evaluatePlan, type PlanEvaluation } from './planEngine';
import { isSummer, labelOfTermId, nextNGTerm, orderOfTermId, parseTermId } from './terms';
import type { Course, DegreePlan, Student, UnifiedData } from './types';

export const UNSCHEDULED = 'unscheduled' as const;
type Slot = string | typeof UNSCHEDULED;

export interface Move {
  courseId: string;
  from: Slot;
  to: Slot;
}

export interface ScenarioResult {
  ok: boolean;
  plan: DegreePlan;
  moves: Move[];
  /** One plain sentence for the UI, e.g. "Moved 3 courses. You'd finish in Fall 2028." */
  summary: string;
  /** Why the action couldn't fully do what was asked (ok: false). */
  reason?: string;
}

/** Credits a summer term is planned up to by these actions (the 18 max still applies to edits by hand). */
export const SUMMER_CAP = 6;

// ---- Context --------------------------------------------------------------------------
interface Ctx {
  data: UnifiedData;
  student: Student;
  course: (id: string) => Course;
  done: Set<string>; // completed, in progress, transferred, waived
  dependents: Map<string, string[]>; // course id → courses that list it as a prerequisite
  max: number;
  typical: [number, number];
  current: number; // order of the current term; plans start after it
}

function makeCtx(data: UnifiedData, student: Student): Ctx {
  const byId = new Map(data.courses.map((c) => [c.id, c]));
  const dependents = new Map<string, string[]>();
  for (const c of data.courses) for (const p of c.prereqs) dependents.set(p, [...(dependents.get(p) ?? []), c.id]);
  return {
    data,
    student,
    course: (id) => {
      const c = byId.get(id);
      if (!c) throw new Error(`Unknown course ${id}`);
      return c;
    },
    done: completedCourseIds(data, student),
    dependents,
    max: data.institutions.find((i) => i.id === 'NG')!.maxCreditsPerTerm,
    typical: student.typicalCreditsPerTerm,
    current: orderOfTermId(data.currentTermId),
  };
}

// ---- Plan helpers -----------------------------------------------------------------------
function clonePlan(plan: DegreePlan): DegreePlan {
  return {
    ...plan,
    terms: plan.terms.map((t) => ({ termId: t.termId, courseIds: [...t.courseIds] })),
    unscheduled: [...plan.unscheduled],
    offTermIds: [...(plan.offTermIds ?? [])],
  };
}

function placementOf(plan: DegreePlan): Map<string, string> {
  const m = new Map<string, string>();
  for (const t of plan.terms) for (const id of t.courseIds) m.set(id, t.termId);
  return m;
}

function slotOf(plan: DegreePlan, courseId: string): Slot | null {
  if (plan.unscheduled.includes(courseId)) return UNSCHEDULED;
  return plan.terms.find((t) => t.courseIds.includes(courseId))?.termId ?? null;
}

function termCredits(ctx: Ctx, plan: DegreePlan, termId: string): number {
  const t = plan.terms.find((x) => x.termId === termId);
  return t ? t.courseIds.reduce((s, id) => s + ctx.course(id).credits, 0) : 0;
}

function removeCourse(plan: DegreePlan, courseId: string) {
  for (const t of plan.terms) t.courseIds = t.courseIds.filter((id) => id !== courseId);
  plan.unscheduled = plan.unscheduled.filter((id) => id !== courseId);
}

function putCourse(plan: DegreePlan, courseId: string, to: Slot) {
  removeCourse(plan, courseId);
  if (to === UNSCHEDULED) plan.unscheduled.push(courseId);
  else plan.terms.find((t) => t.termId === to)!.courseIds.push(courseId);
}

/** Adds Northgate terms (summers included) so the plan runs through `termId`. */
function ensureTerms(ctx: Ctx, plan: DegreePlan, termId: string) {
  if (!plan.terms.length) {
    let t = ctx.data.currentTermId;
    do {
      t = nextNGTerm(t);
      plan.terms.push({ termId: t, courseIds: [] });
    } while (orderOfTermId(t) < orderOfTermId(termId));
    return;
  }
  while (orderOfTermId(plan.terms[plan.terms.length - 1].termId) < orderOfTermId(termId)) {
    plan.terms.push({ termId: nextNGTerm(plan.terms[plan.terms.length - 1].termId), courseIds: [] });
  }
}

/** Drops empty terms from the end of the plan (and any "off" flag on them). */
function trimTrailing(plan: DegreePlan) {
  while (plan.terms.length > 1 && plan.terms[plan.terms.length - 1].courseIds.length === 0) {
    const t = plan.terms.pop()!;
    plan.offTermIds = plan.offTermIds.filter((id) => id !== t.termId);
  }
}

/** Can `courseId` sit in `termId`, given where everything else is placed? */
function fits(
  ctx: Ctx,
  plan: DegreePlan,
  placement: Map<string, string>,
  courseId: string,
  termId: string,
  cap: (termId: string) => number,
  checkDependents = true,
): boolean {
  const c = ctx.course(courseId);
  const order = orderOfTermId(termId);
  if (order <= ctx.current) return false;
  if (plan.offTermIds.includes(termId)) return false;
  if (!c.seasonsOffered.includes(parseTermId(termId).season)) return false;
  for (const p of c.prereqs) {
    if (ctx.done.has(p)) continue;
    const at = placement.get(p);
    if (!at || orderOfTermId(at) >= order) return false;
  }
  if (checkDependents) {
    for (const d of ctx.dependents.get(courseId) ?? []) {
      const at = placement.get(d);
      if (at && orderOfTermId(at) <= order) return false;
    }
  }
  return termCredits(ctx, plan, termId) + c.credits <= cap(termId);
}

/** Courses that (directly or indirectly) need `courseId`, limited to ones in the plan. */
function downstreamCount(ctx: Ctx, placement: Map<string, string>, courseId: string): number {
  const seen = new Set<string>();
  const walk = (id: string) => {
    for (const d of ctx.dependents.get(id) ?? []) {
      if (!placement.has(d) || seen.has(d)) continue;
      seen.add(d);
      walk(d);
    }
  };
  walk(courseId);
  return seen.size;
}

function finishOf(ctx: Ctx, plan: DegreePlan): PlanEvaluation {
  return evaluatePlan(ctx.data, ctx.student, plan);
}

function finishSentence(ev: PlanEvaluation): string {
  return ev.finishTermId ? `You'd finish in ${ev.metrics.finishLabel}.` : `The plan doesn't finish the degree yet.`;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "A, B and C", or "A, B and 8 more" for long lists. */
function shortList(items: string[], max = 3): string {
  if (items.length <= max) return items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : items[0] ?? '';
  return `${items.slice(0, max - 1).join(', ')} and ${items.length - (max - 1)} more`;
}

/** When rearranging can't finish the degree (e.g. credits short after a rejected transfer match). */
function cantFixByMoving(ev: PlanEvaluation): string {
  const gap = Math.round((120 - ev.totalCredits) * 100) / 100;
  const missing = ev.groups.filter((g) => !g.met).map((g) => g.label);
  if (gap > 0.005 && !missing.length) {
    return `Moving courses can't finish this plan: it's ${gap} credits short of 120. Add an elective to any term.`;
  }
  return `Moving courses can't finish this plan${missing.length ? `: ${shortList(missing)} still need courses` : ''}.`;
}

/** Where each moved course came from and went to, comparing two plans. */
export function diffPlans(before: DegreePlan, after: DegreePlan): Move[] {
  const ids = new Set([
    ...before.terms.flatMap((t) => t.courseIds),
    ...before.unscheduled,
    ...after.terms.flatMap((t) => t.courseIds),
    ...after.unscheduled,
  ]);
  const moves: Move[] = [];
  for (const id of ids) {
    const from = slotOf(before, id);
    const to = slotOf(after, id);
    if (from && to && from !== to) moves.push({ courseId: id, from, to });
  }
  const key = (s: Slot) => (s === UNSCHEDULED ? Infinity : orderOfTermId(s));
  return moves.sort((a, b) => key(a.to) - key(b.to) || a.courseId.localeCompare(b.courseId));
}

/**
 * Puts courses into the earliest term after `afterTermId` that has room (up to the student's usual max),
 * skipping summers and terms off. Adds terms at the end when needed. Courses that need a moved course
 * are pushed later too, so prerequisites always come first.
 */
function rescheduleLater(ctx: Ctx, plan: DegreePlan, courseIds: string[], afterTermId: string): string[] {
  const regularCap = ctx.typical[1];
  const cap = (t: string) => (isSummer(t) ? 0 : regularCap);
  const before = placementOf(plan);

  // Lift the courses plus everything downstream of them that's in the plan, then place them all
  // together (prerequisites first). That way room freed by a lifted dependent can be used.
  // Each course has a floor: the moved ones go after `afterTermId`; dependents never move earlier.
  const floor = new Map<string, number>();
  courseIds.forEach((id) => floor.set(id, orderOfTermId(afterTermId) + 0.5));
  const lift = (id: string) => {
    for (const d of ctx.dependents.get(id) ?? []) {
      const at = before.get(d);
      if (!at || floor.has(d)) continue;
      floor.set(d, orderOfTermId(at));
      lift(d);
    }
  };
  courseIds.forEach(lift);
  const queue = [...floor.keys()];
  queue.forEach((id) => removeCourse(plan, id));

  // Prerequisites within the lifted set first; then courses that hold up others (the critical path).
  const inQueue = new Set(queue);
  const qDepth = (id: string, seen = new Set<string>()): number => {
    if (seen.has(id)) return 0;
    seen.add(id);
    const pre = ctx.course(id).prereqs.filter((p) => inQueue.has(p));
    return pre.length ? 1 + Math.max(...pre.map((p) => qDepth(p, seen))) : 0;
  };
  queue.sort(
    (a, b) =>
      qDepth(a) - qDepth(b) ||
      downstreamCount(ctx, before, b) - downstreamCount(ctx, before, a) ||
      floor.get(a)! - floor.get(b)!,
  );
  for (const id of queue) {
    const placement = placementOf(plan);
    const prereqAt = ctx.course(id).prereqs.map((p) => placement.get(p)).filter(Boolean) as string[];
    const ok = (t: string) =>
      orderOfTermId(t) >= floor.get(id)! &&
      prereqAt.every((p) => orderOfTermId(t) > orderOfTermId(p)) &&
      fits(ctx, plan, placement, id, t, cap, false);
    let target = plan.terms.find((t) => ok(t.termId))?.termId;
    for (let added = 0; !target && added < 12; added++) {
      ensureTerms(ctx, plan, nextNGTerm(plan.terms[plan.terms.length - 1].termId));
      const last = plan.terms[plan.terms.length - 1].termId;
      if (ok(last)) target = last;
    }
    putCourse(plan, id, target ?? UNSCHEDULED); // UNSCHEDULED is a safety net; the engine flags it.
  }
  return queue;
}

function depth(ctx: Ctx, id: string, seen = new Set<string>()): number {
  if (seen.has(id)) return 0;
  seen.add(id);
  const pre = ctx.course(id).prereqs.filter((p) => !ctx.done.has(p));
  return pre.length ? 1 + Math.max(...pre.map((p) => depth(ctx, p, seen))) : 0;
}

// ---- Actions ----------------------------------------------------------------------------------

/** Moves one course to a term (or to unscheduled). No rescheduling; the engine reports any problems. */
export function moveCourseTo(
  data: UnifiedData,
  student: Student,
  plan: DegreePlan,
  courseId: string,
  to: Slot,
): ScenarioResult {
  const ctx = makeCtx(data, student);
  const next = clonePlan(plan);
  const from = slotOf(next, courseId);
  if (!from) return { ok: false, plan, moves: [], summary: '', reason: `${ctx.course(courseId).code} isn't in this plan.` };
  if (to !== UNSCHEDULED) ensureTerms(ctx, next, to);
  putCourse(next, courseId, to);
  if (to !== UNSCHEDULED) next.offTermIds = next.offTermIds.filter((t) => t !== to);
  trimTrailing(next);
  const where = to === UNSCHEDULED ? 'Unscheduled' : labelOfTermId(to);
  return {
    ok: true,
    plan: next,
    moves: diffPlans(plan, next),
    summary: `Moved ${ctx.course(courseId).code} to ${where}. ${finishSentence(finishOf(ctx, next))}`,
  };
}

/**
 * Finish by a term: moves every course planned after `targetTermId` (and any unscheduled ones) into
 * terms up to the target. It prefers spots that keep each term at a usual load, using summers before
 * making a fall or spring term heavy; it never goes over the credit max.
 */
export function finishBy(data: UnifiedData, student: Student, plan: DegreePlan, targetTermId: string): ScenarioResult {
  return finishByCore(data, student, plan, targetTermId, true);
}

function finishByCore(
  data: UnifiedData,
  student: Student,
  plan: DegreePlan,
  targetTermId: string,
  suggestEarliest: boolean,
): ScenarioResult {
  const ctx = makeCtx(data, student);
  const next = clonePlan(plan);
  const target = orderOfTermId(targetTermId);
  const targetLabel = labelOfTermId(targetTermId);
  if (target <= ctx.current) {
    return { ok: false, plan, moves: [], summary: '', reason: `${targetLabel} has already started.` };
  }
  ensureTerms(ctx, next, targetTermId);

  const original = placementOf(next);
  const pending = [
    ...next.terms.filter((t) => orderOfTermId(t.termId) > target).flatMap((t) => t.courseIds),
    ...next.unscheduled,
  ];
  if (!pending.length) {
    const ev = finishOf(ctx, plan);
    if (ev.finishTermId && orderOfTermId(ev.finishTermId) <= target) {
      return { ok: true, plan, moves: [], summary: `Nothing to move. ${finishSentence(ev)}` };
    }
    return { ok: false, plan, moves: [], summary: '', reason: cantFixByMoving(ev) };
  }
  pending.forEach((id) => removeCourse(next, id));

  const normalMax = (t: string) => (isSummer(t) ? SUMMER_CAP : ctx.typical[1] + 1);
  const cap = (t: string) => (isSummer(t) ? SUMMER_CAP : ctx.max);
  const window = () => next.terms.filter((t) => orderOfTermId(t.termId) <= target).map((t) => t.termId);
  const failed: string[] = [];

  while (pending.length) {
    const placement = placementOf(next);
    // Only courses whose prerequisites are already placed (or done) can go in this round.
    const ready = pending.filter((id) =>
      ctx.course(id).prereqs.every((p) => ctx.done.has(p) || placement.has(p)),
    );
    if (!ready.length) {
      failed.push(...pending.splice(0));
      break;
    }
    const options = ready.map((id) => ({
      id,
      terms: window().filter((t) => fits(ctx, next, placement, id, t, cap)),
    }));
    // Most constrained first.
    options.sort((a, b) => a.terms.length - b.terms.length || depth(ctx, a.id) - depth(ctx, b.id));
    const pick = options[0];
    pending.splice(pending.indexOf(pick.id), 1);
    if (!pick.terms.length) {
      failed.push(pick.id);
      continue;
    }
    const c = ctx.course(pick.id);
    const score = (t: string) => {
      const load = termCredits(ctx, next, t) + c.credits;
      return [Math.max(0, load - normalMax(t)), load, orderOfTermId(t)];
    };
    const best = [...pick.terms].sort((a, b) => {
      const [x, y] = [score(a), score(b)];
      return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
    })[0];
    putCourse(next, pick.id, best);
  }

  // Anything that couldn't fit goes back where it was.
  for (const id of failed) {
    const at = original.get(id);
    if (at) {
      ensureTerms(ctx, next, at);
      putCourse(next, id, at);
    } else putCourse(next, id, UNSCHEDULED);
  }
  trimTrailing(next);
  const moves = diffPlans(plan, next);
  const ev = finishOf(ctx, next);
  const reached = ev.finishTermId !== null && orderOfTermId(ev.finishTermId) <= target;
  if (failed.length || !reached) {
    // Don't hand back a half-moved plan: keep the original and say what's possible instead.
    const codes = failed.map((id) => ctx.course(id).code);
    const earliest = suggestEarliest ? earliestFinish(data, student, plan) : null;
    const why = codes.length
      ? `${shortList(codes)} can't fit by ${targetLabel} because of prerequisites, when ${codes.length === 1 ? "it's" : "they're"} offered, or the ${ctx.max}-credit max.`
      : cantFixByMoving(ev);
    return {
      ok: false,
      plan,
      moves: [],
      summary: earliest ? `The earliest you could finish is ${labelOfTermId(earliest)}.` : '',
      reason: why,
    };
  }
  return { ok: true, plan: next, moves, summary: `Moved ${plural(moves.length, 'course')}. ${finishSentence(ev)}` };
}

/** The earliest term `finishBy` can reach for this plan, or null if none within 4 years. */
export function earliestFinish(data: UnifiedData, student: Student, plan: DegreePlan): string | null {
  let t = nextNGTerm(data.currentTermId);
  const current = evaluatePlan(data, student, plan).finishTermId;
  if (!current && !plan.unscheduled.length) return null; // Rearranging can't help; see cantFixByMoving.
  for (let i = 0; i < 12; i++, t = nextNGTerm(t)) {
    if (current && orderOfTermId(t) >= orderOfTermId(current)) return current;
    if (isSummer(t)) continue;
    const r = finishByCore(data, student, plan, t, false);
    if (r.ok) return t;
  }
  return current;
}

/**
 * Use summer (`fillSummer`): pulls courses forward into a summer term, latest courses first, up to SUMMER_CAP.
 * Only courses offered in summer whose prerequisites are done before that summer can move.
 */
export function fillSummer(data: UnifiedData, student: Student, plan: DegreePlan, summerTermId?: string): ScenarioResult {
  const ctx = makeCtx(data, student);
  const next = clonePlan(plan);
  const summer =
    summerTermId ??
    next.terms.find((t) => isSummer(t.termId) && orderOfTermId(t.termId) > ctx.current && !next.offTermIds.includes(t.termId))
      ?.termId;
  if (!summer || !isSummer(summer)) {
    return { ok: false, plan, moves: [], summary: '', reason: 'There is no summer term in this plan to use.' };
  }
  ensureTerms(ctx, next, summer);
  next.offTermIds = next.offTermIds.filter((t) => t !== summer);
  const cap = (t: string) => (t === summer ? SUMMER_CAP : ctx.max);

  const candidates = next.terms
    .filter((t) => orderOfTermId(t.termId) > orderOfTermId(summer))
    .reverse()
    .flatMap((t) => t.courseIds);
  for (const id of candidates) {
    if (termCredits(ctx, next, summer) >= SUMMER_CAP) break;
    if (fits(ctx, next, placementOf(next), id, summer, cap)) putCourse(next, id, summer);
  }
  trimTrailing(next);
  const moves = diffPlans(plan, next);
  const label = labelOfTermId(summer);
  if (!moves.length) {
    return {
      ok: false,
      plan,
      moves: [],
      summary: '',
      reason: `No later courses can move into ${label}: they aren't offered in summer, or their prerequisites come later.`,
    };
  }
  return {
    ok: true,
    plan: next,
    moves,
    summary: `Moved ${plural(moves.length, 'course')} into ${label}. ${finishSentence(finishOf(ctx, next))}`,
  };
}

/**
 * Lighter term: moves courses out of a term to later terms. By default it moves one course (or as many as
 * it takes to get under the credit max). It picks courses that hold up the fewest other courses first.
 */
export function lighterTerm(
  data: UnifiedData,
  student: Student,
  plan: DegreePlan,
  termId: string,
  targetCredits?: number,
): ScenarioResult {
  const ctx = makeCtx(data, student);
  const next = clonePlan(plan);
  const current = termCredits(ctx, next, termId);
  const label = labelOfTermId(termId);
  if (!current) return { ok: false, plan, moves: [], summary: '', reason: `${label} has no courses to move.` };
  const goal = targetCredits ?? (current > ctx.max ? ctx.max : current - 1);

  // Try each course in the term and keep the one that delays the finish least
  // (then the fewest knock-on moves, then the fewest courses it holds up). Repeat until under the goal.
  let working = next;
  let load = current;
  while (load > goal) {
    const inTerm = working.terms.find((t) => t.termId === termId)!.courseIds;
    if (!inTerm.length) break;
    const placement = placementOf(working);
    const trials = inTerm.map((id) => {
      const trial = clonePlan(working);
      rescheduleLater(ctx, trial, [id], termId);
      trimTrailing(trial);
      const ev = finishOf(ctx, trial);
      return {
        id,
        trial,
        finish: ev.finishTermId ? orderOfTermId(ev.finishTermId) : Infinity,
        moves: diffPlans(working, trial).length,
        downstream: downstreamCount(ctx, placement, id),
      };
    });
    trials.sort((a, b) => a.finish - b.finish || a.moves - b.moves || a.downstream - b.downstream);
    working = trials[0].trial;
    load -= ctx.course(trials[0].id).credits;
  }
  next.terms = working.terms;
  next.unscheduled = working.unscheduled;
  next.offTermIds = working.offTermIds;
  trimTrailing(next);
  const moves = diffPlans(plan, next);
  return {
    ok: true,
    plan: next,
    moves,
    summary: `${label} drops to ${termCredits(ctx, next, termId)} credits. ${finishSentence(finishOf(ctx, next))}`,
  };
}

/** Take a term off: marks the term as off and moves its courses (and anything that needs them) later. */
export function takeTermOff(data: UnifiedData, student: Student, plan: DegreePlan, termId: string): ScenarioResult {
  const ctx = makeCtx(data, student);
  const next = clonePlan(plan);
  const label = labelOfTermId(termId);
  if (orderOfTermId(termId) <= ctx.current) {
    return { ok: false, plan, moves: [], summary: '', reason: `${label} has already started.` };
  }
  ensureTerms(ctx, next, termId);
  if (!next.offTermIds.includes(termId)) next.offTermIds.push(termId);
  const courses = [...next.terms.find((t) => t.termId === termId)!.courseIds];
  rescheduleLater(ctx, next, courses, termId);
  trimTrailing(next);
  // Keep the off term visible even if it's now the last term.
  ensureTerms(ctx, next, termId);
  if (!next.offTermIds.includes(termId)) next.offTermIds.push(termId);
  return {
    ok: true,
    plan: next,
    moves: diffPlans(plan, next),
    summary: `${label} is now a term off. ${finishSentence(finishOf(ctx, next))}`,
  };
}

/** Turns a term back on (its courses stay wherever they were moved). */
export function turnTermOn(plan: DegreePlan, termId: string): DegreePlan {
  return { ...clonePlan(plan), offTermIds: (plan.offTermIds ?? []).filter((t) => t !== termId) };
}

/**
 * Applies a chosen subset of moves to a plan (used when a student accepts only some suggested moves).
 * `offTermIds` lets a "take a term off" suggestion keep its term marked off.
 */
export function applyMoves(
  data: UnifiedData,
  student: Student,
  plan: DegreePlan,
  moves: Move[],
  offTermIds: string[] = [],
): DegreePlan {
  const ctx = makeCtx(data, student);
  const next = clonePlan(plan);
  for (const m of moves) {
    if (m.to !== UNSCHEDULED) ensureTerms(ctx, next, m.to);
    putCourse(next, m.courseId, m.to);
  }
  for (const t of offTermIds) {
    ensureTerms(ctx, next, t);
    if (!next.offTermIds.includes(t)) next.offTermIds.push(t);
  }
  trimTrailing(next);
  for (const t of offTermIds) ensureTerms(ctx, next, t);
  return next;
}

// ---- Comparing plans ----------------------------------------------------------------------------

/** Fall/spring terms from `a` to `b` (positive = `b` is later). Summers don't count as a "term sooner". */
export function regularTermsBetween(a: string, b: string): number {
  const idx = (id: string) => {
    const { year, season } = parseTermId(id);
    return year * 2 + (season === 'FA' ? 1 : 0) + (season === 'SU' ? 0.5 : 0);
  };
  return Math.round(idx(b) - idx(a));
}

export interface PlanComparison {
  original: PlanEvaluation;
  edited: PlanEvaluation;
  /** Negative = finishes sooner. Null if either plan doesn't finish. */
  finishTermsDelta: number | null;
  moves: Move[];
}

export function comparePlans(data: UnifiedData, student: Student, original: DegreePlan, edited: DegreePlan): PlanComparison {
  const a = evaluatePlan(data, student, original);
  const b = evaluatePlan(data, student, edited);
  return {
    original: a,
    edited: b,
    finishTermsDelta: a.finishTermId && b.finishTermId ? regularTermsBetween(a.finishTermId, b.finishTermId) : null,
    moves: diffPlans(original, edited),
  };
}
