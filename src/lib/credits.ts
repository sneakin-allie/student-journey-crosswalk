// Credit conversion (M3), grade conversion (M6) and title casing (M5).
import type { Grade } from './types';

export const QTR_TO_SEM = 2 / 3;

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Converts one course's quarter credits. 5 qtr → 3.33 sem. */
export function qtrToSem(qtr: number): number {
  return round2(qtr * QTR_TO_SEM);
}

/**
 * Totals are converted from the quarter sum, not by adding rounded course values,
 * so 96 qtr → 64.00 sem (not 63.96).
 */
export function qtrTotalToSem(qtrCredits: number[]): number {
  return round2(qtrCredits.reduce((s, n) => s + n, 0) * QTR_TO_SEM);
}

// --- Grades (M6) -------------------------------------------------------------
const GRADE_TABLE: { min: number; letter: string; points: number }[] = [
  { min: 3.85, letter: 'A', points: 4.0 },
  { min: 3.5, letter: 'A-', points: 3.7 },
  { min: 3.15, letter: 'B+', points: 3.3 },
  { min: 2.85, letter: 'B', points: 3.0 },
  { min: 2.5, letter: 'B-', points: 2.7 },
  { min: 2.15, letter: 'C+', points: 2.3 },
  { min: 1.85, letter: 'C', points: 2.0 },
  { min: 1.5, letter: 'C-', points: 1.7 },
  { min: 1.15, letter: 'D+', points: 1.3 },
  { min: 0.85, letter: 'D', points: 1.0 },
  { min: -1, letter: 'F', points: 0.0 },
];

/** Riverbend decimal grade points → letter grade. 3.4 → B+. */
export function gradeFromPoints(points: number): Grade {
  const row = GRADE_TABLE.find((r) => points >= r.min)!;
  return { letter: row.letter, points: row.points };
}

/** Northgate letter → grade points. */
export function gradeFromLetter(letter: string): Grade | null {
  const row = GRADE_TABLE.find((r) => r.letter === letter);
  return row ? { letter: row.letter, points: row.points } : null;
}

/** Minimum grade for transfer credit and for "with C or better" prerequisites. */
export const MIN_TRANSFER_POINTS = 2.0;

// --- Title case (M5) ----------------------------------------------------------
const KEEP_UPPER = new Set(['I', 'II', 'III', 'IV', 'US']);
const KEEP_LOWER = new Set(['and', 'of', 'to', 'the', 'in', 'for', 'w/']);

/** 'CALCULUS II' → 'Calculus II'; 'GENERAL BIOLOGY W/ LAB' → 'General Biology w/ Lab'. */
export function titleCase(raw: string): string {
  return raw
    .toLowerCase()
    .split(' ')
    .map((word, i) => {
      const bare = word.replace(/[()]/g, '');
      if (KEEP_UPPER.has(bare.toUpperCase())) return word.toUpperCase();
      if (i > 0 && KEEP_LOWER.has(word)) return word;
      // Capitalize the first letter, including after "(" or "-".
      return word.replace(/(^|[(\-])([a-z])/g, (_m, p: string, c: string) => p + c.toUpperCase());
    })
    .join(' ');
}
