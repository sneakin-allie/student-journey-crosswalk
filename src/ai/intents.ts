// Simulated natural-language understanding: pattern-matches a typed question to a plan goal.
// Covers the demo phrasings ("Can I finish by Fall 2028?", "take spring off", "lighter fall").
// A real LLM would replace parseQuestion(); everything downstream stays the same.
import { isSummer, nextNGTerm, orderOfTermId, parseTermId, termId } from '../lib/terms';
import type { Course, DegreePlan, Season, UnifiedData } from '../lib/types';
import type { QuestionIntent } from './types';

const SEASON_WORDS: Record<string, Exclude<Season, 'WI'>> = {
  fall: 'FA',
  autumn: 'FA',
  fa: 'FA',
  spring: 'SP',
  sp: 'SP',
  summer: 'SU',
  su: 'SU',
};

/** Example questions shown when a question isn't understood. No "what-if" wording (plan §6b). */
export const EXAMPLE_QUESTIONS = [
  'Can I finish by Fall 2028?',
  'Can I finish sooner?',
  'Can I take Spring 2028 off?',
  'Make Fall 2027 lighter',
  'Use Summer 2027',
  'Move Algorithms to Fall 2028',
  'When will I finish?',
];

/**
 * Finds a Northgate term in the text. Accepts "Fall 2028", "fall '28", "FA28", "next spring",
 * "this summer", or a season alone (the next one after today).
 */
export function findTerm(text: string, currentTermId: string): { termId: string; explicitYear: boolean } | null {
  const t = text.toLowerCase();
  const withYear = /\b(fall|autumn|spring|summer|fa|sp|su)\s*'?(\d{4}|\d{2})\b/.exec(t);
  if (withYear) {
    const season = SEASON_WORDS[withYear[1]];
    const y = withYear[2].length === 2 ? 2000 + Number(withYear[2]) : Number(withYear[2]);
    return { termId: termId('NG', y, season), explicitYear: true };
  }
  const bare = /\b(?:(next|this|coming)\s+)?(fall|autumn|spring|summer)\b/.exec(t);
  if (bare) {
    const season = SEASON_WORDS[bare[2]];
    let id = nextNGTerm(currentTermId);
    while (parseTermId(id).season !== season) id = nextNGTerm(id);
    return { termId: id, explicitYear: false };
  }
  return null;
}

/** Finds a course by code ("CS-3100", "cs 3100", "stat3000") or by title words ("algorithms"). */
export function findCourse(text: string, candidates: Course[]): Course | null {
  const t = text.toLowerCase();
  const code = /\b([a-z]{2,4})[\s-]?(\d{4})\b/.exec(t);
  if (code) {
    const want = `${code[1]}-${code[2]}`.toUpperCase();
    const hit = candidates.find((c) => c.code.toUpperCase() === want);
    if (hit) return hit;
  }
  // Longest title match wins, so "machine learning" beats "learning".
  const byTitle = candidates
    .filter((c) => t.includes(c.title.toLowerCase()))
    .sort((a, b) => b.title.length - a.title.length);
  if (byTitle.length) return byTitle[0];
  // Distinctive single words ("algorithms", "capstone", "databases").
  const words = t.split(/[^a-z]+/).filter((w) => w.length >= 5);
  const scored = candidates
    .map((c) => ({ c, hits: words.filter((w) => c.title.toLowerCase().split(/[^a-z]+/).some((x) => x.startsWith(w.replace(/s$/, '')))).length }))
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits);
  return scored.length === 1 || (scored.length > 1 && scored[0].hits > scored[1].hits) ? scored[0].c : null;
}

export interface ParsedQuestion {
  intent: QuestionIntent;
  /** 0–1: how sure the simulated parser is. */
  understood: number;
}

export function parseQuestion(text: string, data: UnifiedData, plan: DegreePlan): ParsedQuestion {
  const t = text.toLowerCase().replace(/[’]/g, "'").trim();
  const current = data.currentTermId;
  const term = findTerm(t, current);
  const inPlan = new Set([...plan.terms.flatMap((x) => x.courseIds), ...plan.unscheduled]);
  const planCourses = data.courses.filter((c) => inPlan.has(c.id));
  const future = (id: string) => orderOfTermId(id) > orderOfTermId(current);

  // When will I finish / graduate?
  if (/\bwhen\b.*\b(finish|graduate|done|complete)/.test(t) || /\bmy (finish|graduation) (date|term)\b/.test(t)) {
    return { intent: { kind: 'whenFinish' }, understood: 0.95 };
  }

  // Move a specific course.
  if (/\b(move|put|shift|push|switch)\b/.test(t)) {
    const course = findCourse(t, planCourses);
    if (course && term && future(term.termId)) {
      return {
        intent: { kind: 'plan', goal: { kind: 'moveCourse', courseId: course.id, toTermId: term.termId } },
        understood: term.explicitYear ? 0.92 : 0.82,
      };
    }
  }

  // Take a term off.
  if (/\b(off|skip|sit out|break|pause|gap|leave)\b/.test(t) && term && !isSummer(term.termId) && future(term.termId)) {
    return {
      intent: { kind: 'plan', goal: { kind: 'takeTermOff', termId: term.termId } },
      understood: term.explicitYear ? 0.93 : 0.84,
    };
  }

  // Lighter term.
  if (/\b(light(er|en)?|less|fewer|easier|reduce|drop a)\b/.test(t)) {
    if (term && !isSummer(term.termId) && future(term.termId)) {
      return {
        intent: { kind: 'plan', goal: { kind: 'lighterTerm', termId: term.termId } },
        understood: term.explicitYear ? 0.9 : 0.8,
      };
    }
  }

  // Finish by a term / sooner.
  if (/\b(finish|graduate|done|complete)\b/.test(t)) {
    if (/\b(sooner|earlier|faster|early|asap|quicker)\b/.test(t)) {
      return { intent: { kind: 'plan', goal: { kind: 'finishSooner' } }, understood: 0.9 };
    }
    if (term && future(term.termId)) {
      return {
        intent: { kind: 'plan', goal: { kind: 'finishBy', termId: term.termId } },
        understood: term.explicitYear ? 0.95 : 0.85,
      };
    }
  }

  // Use summer.
  if (/\bsummer/.test(t)) {
    const summer = term && isSummer(term.termId) && future(term.termId) ? term.termId : undefined;
    return { intent: { kind: 'plan', goal: { kind: 'useSummer', termId: summer } }, understood: summer ? 0.9 : 0.78 };
  }

  return { intent: { kind: 'unknown' }, understood: 0.2 };
}
