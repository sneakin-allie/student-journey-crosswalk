// Simulated AI plan suggestions: wraps the deterministic plan actions (src/lib/scenarios.ts) with the
// explanation layer the AI is for: a confidence score, a "why" for each move, and trade-offs.
// Every number comes from the plan engine, so the explanation can't drift from the plan.
import { evaluatePlan, type PlanEvaluation } from '../lib/planEngine';
import {
  applyMoves,
  diffPlans,
  earliestFinish,
  fillSummer,
  finishBy,
  lighterTerm,
  moveCourseTo,
  regularTermsBetween,
  takeTermOff,
  UNSCHEDULED,
  type Move,
  type ScenarioResult,
} from '../lib/scenarios';
import { isSummer, labelOfTermId, offeringNote, orderOfTermId } from '../lib/terms';
import { completedCourseIds } from '../lib/planEngine';
import type { DegreePlan, Student, UnifiedData } from '../lib/types';
import { bandOf, type PlanGoal, type PlanSnapshot, type PlanSuggestion, type SuggestedMove } from './types';

const slotLabel = (s: string) => (s === UNSCHEDULED ? 'Unscheduled' : labelOfTermId(s));
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six'];
const word = (n: number) => NUM[n] ?? String(n);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
function joinList(items: string[]): string {
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

export function snapshot(ev: PlanEvaluation): PlanSnapshot {
  return {
    finishTermId: ev.finishTermId,
    finishLabel: ev.metrics.finishLabel,
    termsRemaining: ev.metrics.termsRemaining,
    avgCreditsPerTerm: ev.metrics.avgCreditsPerTerm,
    heaviestCredits: ev.metrics.heaviest.credits,
    heaviestLabel: ev.metrics.heaviest.label,
    summersUsed: ev.metrics.summersUsed,
    totalCredits: ev.totalCredits,
  };
}

/** Runs the deterministic action behind a goal. */
function runGoal(data: UnifiedData, student: Student, plan: DegreePlan, goal: PlanGoal): { result: ScenarioResult; goal: PlanGoal } {
  switch (goal.kind) {
    case 'finishBy':
      return { result: finishBy(data, student, plan, goal.termId), goal };
    case 'finishSooner': {
      const target = earliestFinish(data, student, plan);
      const current = evaluatePlan(data, student, plan).finishTermId;
      if (!target || (current && orderOfTermId(target) >= orderOfTermId(current))) {
        return {
          goal,
          result: {
            ok: false,
            plan,
            moves: [],
            summary: '',
            reason: current
              ? `This plan already finishes as early as it can: ${labelOfTermId(current)}.`
              : "Rearranging can't finish this plan yet, so there's no sooner finish to find.",
          },
        };
      }
      return { result: finishBy(data, student, plan, target), goal };
    }
    case 'useSummer':
      return { result: fillSummer(data, student, plan, goal.termId), goal };
    case 'lighterTerm':
      return { result: lighterTerm(data, student, plan, goal.termId), goal };
    case 'takeTermOff':
      return { result: takeTermOff(data, student, plan, goal.termId), goal };
    case 'moveCourse':
      return { result: moveCourseTo(data, student, plan, goal.courseId, goal.toTermId), goal };
  }
}

/** One line on why a course can sit in its new term. */
function whyFor(data: UnifiedData, student: Student, result: DegreePlan, m: Move): string {
  const course = data.courses.find((c) => c.id === m.courseId)!;
  if (m.to === UNSCHEDULED) return `${course.code} is set aside until you place it in a term.`;
  const done = completedCourseIds(data, student);
  const where = new Map<string, string>();
  for (const t of result.terms) for (const id of t.courseIds) where.set(id, t.termId);
  const titleOf = (id: string) => data.courses.find((c) => c.id === id)?.title ?? id;

  const parts: string[] = [];
  const pending = course.prereqs.filter((p) => !done.has(p));
  if (!course.prereqs.length) parts.push('No prerequisites.');
  else if (!pending.length) parts.push('Its prerequisites are already done.');
  else {
    const list = pending.map((p) => `${titleOf(p)} (${where.has(p) ? labelOfTermId(where.get(p)!) : 'unscheduled'})`);
    parts.push(`${joinList(list)} ${pending.length === 1 ? 'comes' : 'come'} first.`);
  }
  const note = offeringNote(course.seasonsOffered);
  const season = labelOfTermId(m.to).split(' ')[0].toLowerCase();
  if (isSummer(m.to)) parts.push(note ? `It runs in summer (${note.toLowerCase()}).` : 'It runs in summer.');
  else parts.push(note ? `Offered: ${note.toLowerCase()}.` : `It runs in ${season}.`);
  if (m.from !== UNSCHEDULED && m.to !== UNSCHEDULED && orderOfTermId(m.to) > orderOfTermId(m.from)) {
    parts.push('Moves later to make room.');
  }
  return parts.join(' ');
}

/** Simulated confidence: starts high and drops for each cost the plan takes on. */
function confidenceFor(before: PlanEvaluation, after: PlanEvaluation, goal: PlanGoal): number {
  let c = 0.95;
  const newSummers = after.terms.filter((t) => t.isSummer && t.credits > 0).length -
    before.terms.filter((t) => t.isSummer && t.credits > 0).length;
  c -= 0.02 * Math.max(0, newSummers);
  const heavyBefore = new Set(before.terms.filter((t) => t.load === 'Heavy').map((t) => t.termId));
  c -= 0.05 * after.terms.filter((t) => t.load === 'Heavy' && !heavyBefore.has(t.termId)).length;
  if (before.finishTermId && after.finishTermId && goal.kind !== 'finishBy' && goal.kind !== 'finishSooner') {
    c -= 0.04 * Math.max(0, regularTermsBetween(before.finishTermId, after.finishTermId));
  }
  c -= 0.25 * after.issues.filter((i) => i.kind !== 'incomplete').length;
  return Math.max(0.3, Math.round(c * 100) / 100);
}

function tradeoffsFor(student: Student, before: PlanEvaluation, after: PlanEvaluation): string[] {
  const out: string[] = [];
  const [lo, hi] = student.typicalCreditsPerTerm;
  const usual = lo === hi ? `${lo}` : `${lo}–${hi}`;
  const beforeBy = new Map(before.terms.map((t) => [t.termId, t]));
  for (const t of after.terms) {
    const was = beforeBy.get(t.termId);
    if ((t.load === 'Heavy' || t.load === 'Over max') && (!was || t.credits > was.credits)) {
      out.push(`${t.label} rises to ${t.credits} credits, heavier than your usual ${usual}.`);
    }
  }
  const summers = after.terms.filter((t) => t.isSummer && t.credits > 0 && !(beforeBy.get(t.termId)?.credits));
  if (summers.length) {
    out.push(`Adds ${joinList(summers.map((t) => `${t.label} (${t.credits} cr)`))}.`);
  }
  if (before.finishTermId && after.finishTermId) {
    const d = regularTermsBetween(before.finishTermId, after.finishTermId);
    if (d > 0) out.push(`You'd finish in ${after.metrics.finishLabel}, ${plural(d, 'term')} later.`);
  }
  for (const i of after.issues) if (i.kind !== 'incomplete') out.push(i.title + '.');
  return out;
}

function titleFor(goal: PlanGoal, data: UnifiedData, after: PlanEvaluation, nMoves: number): string {
  const n = plural(nMoves, 'move');
  switch (goal.kind) {
    case 'finishBy':
      return `Finish by ${labelOfTermId(goal.termId)}: ${n}`;
    case 'finishSooner':
      return `Finish sooner, in ${after.metrics.finishLabel}: ${n}`;
    case 'useSummer':
      return `Use summer: ${n}`;
    case 'lighterTerm':
      return `Lighter ${labelOfTermId(goal.termId)}: ${n}`;
    case 'takeTermOff':
      return `Take ${labelOfTermId(goal.termId)} off: ${n}`;
    case 'moveCourse':
      return `Move ${data.courses.find((c) => c.id === goal.courseId)?.code} to ${labelOfTermId(goal.toTermId)}`;
  }
}

function rationaleFor(goal: PlanGoal, moves: Move[], after: PlanEvaluation, data: UnifiedData): string {
  const code = (id: string) => data.courses.find((c) => c.id === id)?.code ?? id;
  const fromTerms = [...new Set(moves.map((m) => slotLabel(m.from)))];
  const toTerms = [...new Set(moves.map((m) => m.to))].filter((t) => t !== UNSCHEDULED);
  const summers = toTerms.filter(isSummer);
  const heavy = after.terms.filter((t) => toTerms.includes(t.termId) && t.load === 'Heavy');
  const clean = after.issues.filter((i) => i.kind !== 'incomplete').length === 0;
  const safety = clean ? 'Prerequisites still come first, and every course is offered in its new term.' : '';
  switch (goal.kind) {
    case 'finishBy':
    case 'finishSooner': {
      const dest: string[] = [];
      if (summers.length) dest.push(summers.length === 1 ? labelOfTermId(summers[0]) : `${word(summers.length)} summer terms`);
      for (const h of heavy) dest.push(`a heavier ${h.label}`);
      const others = toTerms.filter((t) => !isSummer(t) && !heavy.some((h) => h.termId === t));
      if (others.length) dest.push(joinList(others.map(labelOfTermId)));
      return `${joinList(fromTerms)} courses go into ${joinList(dest)}. ${safety}`.trim();
    }
    case 'useSummer':
      return `${joinList(moves.map((m) => code(m.courseId)))} move up into ${joinList(toTerms.map(labelOfTermId))}. ${safety}`.trim();
    case 'lighterTerm': {
      const t = after.terms.find((x) => x.termId === goal.termId);
      return `${labelOfTermId(goal.termId)} drops to ${t?.credits ?? 0} credits, and the courses that depend on what moved shift later with it. ${safety}`.trim();
    }
    case 'takeTermOff':
      return `${labelOfTermId(goal.termId)} becomes a term off; its courses and anything that needs them move to later terms. ${safety}`.trim();
    case 'moveCourse':
      return clean
        ? `${code(goal.courseId)} moves to ${labelOfTermId(goal.toTermId)}. ${safety}`
        : `${code(goal.courseId)} moves to ${labelOfTermId(goal.toTermId)}, but that creates a problem to fix (below).`;
  }
}

let counter = 0;

/** Builds a suggestion for a goal on top of `plan` (the student's current working plan). */
export function buildSuggestion(data: UnifiedData, student: Student, plan: DegreePlan, goal: PlanGoal): PlanSuggestion {
  const before = evaluatePlan(data, student, plan);
  const { result } = runGoal(data, student, plan, goal);
  const after = evaluatePlan(data, student, result.plan);
  const id = `sug_${Date.now().toString(36)}_${++counter}`;

  if (!result.ok && !result.moves.length) {
    const alt = /earliest you could finish is (\w+ \d{4})/.exec(result.summary)?.[1];
    const altTerm = alt ? data.terms.find((t) => t.institution === 'NG' && t.label === alt)?.id : undefined;
    return {
      id,
      goal,
      ok: false,
      title: failTitle(goal, data),
      confidence: 0.9,
      band: bandOf(0.9),
      rationale: result.summary || '',
      tradeoffs: [],
      moves: [],
      before: snapshot(before),
      after: snapshot(before),
      plan,
      reason: result.reason,
      alternative: altTerm ? { kind: 'finishBy', termId: altTerm } : undefined,
      source: 'simulated',
    };
  }

  const moves: SuggestedMove[] = result.moves.map((m) => ({ ...m, why: whyFor(data, student, result.plan, m) }));
  const confidence = confidenceFor(before, after, goal);
  return {
    id,
    goal,
    ok: true,
    title: titleFor(goal, data, after, moves.length),
    confidence,
    band: bandOf(confidence),
    rationale: rationaleFor(goal, moves, after, data),
    tradeoffs: tradeoffsFor(student, before, after),
    moves,
    before: snapshot(before),
    after: snapshot(after),
    plan: result.plan,
    source: 'simulated',
  };
}

function failTitle(goal: PlanGoal, data: UnifiedData): string {
  switch (goal.kind) {
    case 'finishBy':
      return `Finishing by ${labelOfTermId(goal.termId)} isn't possible`;
    case 'finishSooner':
      return "Can't find a sooner finish";
    case 'useSummer':
      return goal.termId ? `Nothing can move into ${labelOfTermId(goal.termId)}` : 'No summer courses to add';
    case 'lighterTerm':
      return `Can't lighten ${labelOfTermId(goal.termId)}`;
    case 'takeTermOff':
      return `Can't take ${labelOfTermId(goal.termId)} off`;
    case 'moveCourse':
      return `Can't move ${data.courses.find((c) => c.id === goal.courseId)?.code}`;
  }
}

/**
 * The same suggestion with some moves left out (the student rejected them). Recomputes the result,
 * the trade-offs and the numbers, and says plainly if the goal is no longer met.
 */
export function withMoves(
  data: UnifiedData,
  student: Student,
  base: DegreePlan,
  suggestion: PlanSuggestion,
  keep: SuggestedMove[],
): PlanSuggestion {
  const off = suggestion.goal.kind === 'takeTermOff' ? [suggestion.goal.termId] : [];
  const plan = applyMoves(data, student, base, keep, off);
  const before = evaluatePlan(data, student, base);
  const after = evaluatePlan(data, student, plan);
  const full = snapshot(evaluatePlan(data, student, suggestion.plan));
  let rationale = suggestion.rationale;
  if (keep.length < suggestion.moves.length && full.finishTermId !== after.finishTermId) {
    rationale = `Without the moves you rejected, you'd finish in ${after.metrics.finishLabel} instead of ${full.finishLabel}.`;
  }
  const confidence = keep.length ? confidenceFor(before, after, suggestion.goal) : suggestion.confidence;
  return {
    ...suggestion,
    moves: keep,
    plan,
    after: snapshot(after),
    tradeoffs: tradeoffsFor(student, before, after),
    rationale,
    confidence,
    band: bandOf(confidence),
  };
}

export { diffPlans };
