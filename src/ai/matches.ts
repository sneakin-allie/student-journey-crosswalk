// Simulated AI course matching (rule M10): the current suggestion for each transfer course, plus
// alternatives when a student wants to choose a different Northgate course.
import { completedCourseIds } from '../lib/planEngine';
import { round2 } from '../lib/credits';
import type { Course, Student, UnifiedData } from '../lib/types';
import { bandOf, type AlternativeMatch, type MatchSuggestion } from './types';

export function courseMatchSuggestions(student: Student): MatchSuggestion[] {
  return student.transferMappings.map((m) => ({
    mappingId: m.id,
    fromCourseId: m.fromCourseId,
    toCourseId: m.toCourseId,
    confidence: m.confidence,
    band: bandOf(m.confidence),
    rationale: m.rationale,
    flags: m.flags,
    needsReview: m.status === 'suggested' && m.confidence < 0.7,
  }));
}

const STOP = new Set(['intro', 'to', 'and', 'of', 'the', 'w', 'lab', 'i', 'ii', 'iii']);
const words = (t: string) => new Set(t.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && !STOP.has(w)));

const numeral = (t: string) => /\b(i{1,3}|iv)\b/i.exec(t)?.[1].toLowerCase() ?? null;

/** Title overlap 50% · same subject 25% · credit closeness 25% (data-schema.md §3.2, rule 2). */
function score(from: Course, to: Course) {
  const fw = words(from.title);
  const tw = words(to.title);
  const shared = [...fw].filter((w) => tw.has(w));
  const overlap = shared.length / Math.max(1, Math.max(fw.size, tw.size));
  const sameSubject = from.code.split(' ')[0].slice(0, 2).toUpperCase() === to.code.slice(0, 2).toUpperCase();
  const credit = 1 - Math.min(1, Math.abs(from.creditsSem - to.credits) / 3);
  return { value: round2(0.5 * overlap + 0.25 * (sameSubject ? 1 : 0) + 0.25 * credit), shared, sameSubject };
}

/**
 * Up to three Northgate courses this transfer course could count as instead, plus "elective credit only".
 * Skips courses the student already has, and upper-division (3000+) courses for lower-division work.
 */
export function alternativesFor(data: UnifiedData, student: Student, mappingId: string): AlternativeMatch[] {
  const m = student.transferMappings.find((x) => x.id === mappingId);
  if (!m) return [];
  const from = data.courses.find((c) => c.id === m.fromCourseId)!;
  const have = completedCourseIds(data, student);
  if (m.toCourseId) have.delete(m.toCourseId);
  const out: AlternativeMatch[] = data.courses
    .filter((c) => c.institution === 'NG' && !have.has(c.id) && c.id !== m.toCourseId)
    .filter((c) => !(from.level < 3000 && c.level >= 3000))
    .map((c) => ({ c, s: score(from, c) }))
    .filter(({ s }) => s.value >= 0.35)
    .sort((a, b) => b.s.value - a.s.value)
    // A real match shares a title word; otherwise only a non-required course in the same subject.
    .filter(({ c, s }) => s.shared.length > 0 || (s.sameSubject && c.requirementTags.includes('FREE_ELECTIVE')))
    // Different numerals are different courses in a sequence (Calculus I ≠ Calculus II).
    .filter(({ c }) => !numeral(from.title) || !numeral(c.title) || numeral(from.title) === numeral(c.title))
    .map(({ c, s }) => {
      const why: string[] = [];
      if (s.shared.length) why.push(`Shares "${s.shared.join('", "')}" in the title`);
      if (s.sameSubject) why.push('same subject');
      why.push(Math.abs(from.creditsSem - c.credits) < 0.5 ? 'similar credits' : `${c.credits} credits vs. ${from.creditsSem}`);
      const text = why.join(', ');
      if (!s.shared.length) why[0] = 'Not required for the major';
      return {
        toCourseId: c.id,
        label: `${c.code} · ${c.title}`,
        confidence: s.value,
        band: bandOf(s.value),
        rationale: `${text[0].toUpperCase()}${text.slice(1)}.`,
      };
    })
    .slice(0, 3);
  if (m.toCourseId !== null) {
    out.push({
      toCourseId: null,
      label: 'Elective credit only',
      confidence: 0.6,
      band: bandOf(0.6),
      rationale: `Keeps the ${from.creditsSem} credits as general elective credit without matching a specific course.`,
    });
  }
  return out;
}
