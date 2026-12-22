// The AI service (Phase 3). Today it's simulated: deterministic rules plus a short delay so the UI
// behaves like it's waiting on a model. To use a real LLM later, implement AiService with the same
// shapes and keep the plan engine as the source of truth for every number (plan §5).
import { DATA } from '../data';
import { evaluatePlan } from '../lib/planEngine';
import type { DegreePlan, Student, UnifiedData } from '../lib/types';
import { EXAMPLE_QUESTIONS, parseQuestion } from './intents';
import { alternativesFor, courseMatchSuggestions } from './matches';
import { schemaExamplesFor } from './schemaExamples';
import { buildSuggestion } from './suggestPlan';
import type { AiService, PlanGoal, QuestionAnswer } from './types';

export interface SimulatedOptions {
  /** Artificial "thinking" time in ms. 0 in scripts and tests. */
  delayMs?: number;
  data?: UnifiedData;
}

export function createSimulatedAiService({ delayMs = 650, data = DATA }: SimulatedOptions = {}): AiService {
  const wait = <T>(value: () => T) =>
    new Promise<T>((resolve, reject) => {
      const run = () => {
        try {
          resolve(value());
        } catch (e) {
          reject(e);
        }
      };
      if (delayMs > 0) setTimeout(run, delayMs);
      else run();
    });

  return {
    suggestPlan: (student, plan, goal) => wait(() => buildSuggestion(data, student, plan, goal)),

    answerQuestion: (student, plan, text) =>
      wait((): QuestionAnswer => {
        const parsed = parseQuestion(text, data, plan);
        if (parsed.intent.kind === 'whenFinish') {
          const ev = evaluatePlan(data, student, plan);
          return {
            text,
            intent: parsed.intent,
            understood: parsed.understood,
            reply: ev.finishTermId
              ? `With this plan you'd finish in ${ev.metrics.finishLabel}, after ${ev.metrics.termsRemaining} more terms.`
              : `This plan doesn't finish the degree yet. ${ev.issues.find((i) => i.kind === 'incomplete')?.title ?? ''}.`,
          };
        }
        if (parsed.intent.kind === 'plan') {
          const suggestion = buildSuggestion(data, student, plan, parsed.intent.goal);
          return {
            text,
            intent: parsed.intent,
            understood: parsed.understood,
            reply: replyFor(suggestion),
            suggestion,
          };
        }
        return {
          text,
          intent: parsed.intent,
          understood: parsed.understood,
          reply: "I didn't catch that. Try asking about a finish term, a lighter term, a term off, or summer courses.",
          examples: EXAMPLE_QUESTIONS,
        };
      }),

    suggestCourseMatches: (student) => wait(() => courseMatchSuggestions(student)),
    suggestAlternatives: (student, mappingId) => wait(() => alternativesFor(data, student, mappingId)),
    explainSchemaMappings: (student) => wait(() => schemaExamplesFor(data, student)),
  };
}

function replyFor(s: import('./types').PlanSuggestion): string {
  const n = `${s.moves.length} ${s.moves.length === 1 ? 'move' : 'moves'}`;
  if (!s.ok) return `${s.title}. ${s.rationale}`.trim();
  switch (s.goal.kind) {
    case 'finishBy':
      return `Yes. You can finish by ${s.after.finishLabel} with ${n}.`;
    case 'finishSooner':
      return `Yes. You could finish in ${s.after.finishLabel} with ${n}.`;
    default:
      return `Here's how: ${s.title}. You'd finish in ${s.after.finishLabel}.`;
  }
}

/** The app's AI service. Swap this for a real implementation later. */
export const aiService: AiService = createSimulatedAiService();

export type { PlanGoal, DegreePlan, Student };
