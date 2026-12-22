// Simulated AI (Phase 3): shared types. A real LLM can sit behind the same AiService interface
// later; the plan engine stays the source of truth for every number the AI shows.
import type { Move } from '../lib/scenarios';
import type { DegreePlan, MappingFlag, SchemaMappingRule, Student } from '../lib/types';

/** High ≥ 0.80, Medium ≥ 0.60, Low below. Shown next to the percentage, never color alone. */
export type ConfidenceBand = 'High' | 'Medium' | 'Low';

export function bandOf(confidence: number): ConfidenceBand {
  return confidence >= 0.8 ? 'High' : confidence >= 0.6 ? 'Medium' : 'Low';
}

/** What the student asked the planner to do. */
export type PlanGoal =
  | { kind: 'finishBy'; termId: string }
  | { kind: 'finishSooner' }
  | { kind: 'useSummer'; termId?: string }
  | { kind: 'lighterTerm'; termId: string }
  | { kind: 'takeTermOff'; termId: string }
  | { kind: 'moveCourse'; courseId: string; toTermId: string };

export interface SuggestedMove extends Move {
  /** One line: why this course can go there (prerequisites, when it's offered, the load it creates). */
  why: string;
}

export interface PlanSnapshot {
  finishTermId: string | null;
  finishLabel: string;
  termsRemaining: number;
  avgCreditsPerTerm: number;
  heaviestCredits: number;
  heaviestLabel: string;
  summersUsed: number;
  totalCredits: number;
}

export interface PlanSuggestion {
  id: string;
  goal: PlanGoal;
  /** false = the goal can't be met; `reason` says why and `alternative` may offer the closest goal. */
  ok: boolean;
  /** "Finish by Fall 2028: 3 moves" */
  title: string;
  confidence: number;
  band: ConfidenceBand;
  /** Two short sentences explaining the overall approach. */
  rationale: string;
  /** Costs the student should weigh, e.g. "Fall 2028 rises to 12 credits, heavier than your usual 9–10." */
  tradeoffs: string[];
  moves: SuggestedMove[];
  before: PlanSnapshot;
  after: PlanSnapshot;
  /** The plan if every move is accepted. */
  plan: DegreePlan;
  reason?: string;
  alternative?: PlanGoal;
  source: 'simulated';
}

export type QuestionIntent =
  | { kind: 'plan'; goal: PlanGoal }
  | { kind: 'whenFinish' }
  | { kind: 'unknown' };

export interface QuestionAnswer {
  text: string;
  intent: QuestionIntent;
  /** How sure the parser is that it understood the question. */
  understood: number;
  /** One or two sentences for the reply line. */
  reply: string;
  suggestion?: PlanSuggestion;
  /** Shown when the question wasn't understood. */
  examples?: string[];
}

export interface MatchSuggestion {
  mappingId: string;
  fromCourseId: string;
  toCourseId: string | null;
  confidence: number;
  band: ConfidenceBand;
  rationale: string;
  flags: MappingFlag[];
  needsReview: boolean;
}

export interface AlternativeMatch {
  /** null = keep as elective credit only. */
  toCourseId: string | null;
  label: string;
  confidence: number;
  band: ConfidenceBand;
  rationale: string;
}

export interface SchemaExample extends SchemaMappingRule {
  /** The rule applied to this student's own records. */
  studentExample: { from: string; to: string } | null;
}

export interface AiService {
  suggestPlan(student: Student, plan: DegreePlan, goal: PlanGoal): Promise<PlanSuggestion>;
  answerQuestion(student: Student, plan: DegreePlan, text: string): Promise<QuestionAnswer>;
  suggestCourseMatches(student: Student): Promise<MatchSuggestion[]>;
  suggestAlternatives(student: Student, mappingId: string): Promise<AlternativeMatch[]>;
  explainSchemaMappings(student: Student): Promise<SchemaExample[]>;
}
