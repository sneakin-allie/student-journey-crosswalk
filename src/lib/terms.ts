// Term codes, labels and ordering (rule M2). See plan/data-schema.md §1 and §3.
import type { InstitutionId, Season } from './types';

export const SEASON_LABEL: Record<Season, string> = {
  WI: 'Winter',
  SP: 'Spring',
  SU: 'Summer',
  FA: 'Fall',
};

/** Position within a calendar year; Winter quarter comes first. */
const SEASON_INDEX: Record<Season, number> = { WI: 1, SP: 2, SU: 3, FA: 4 };

/** Northgate's two-digit term suffixes. */
const NG_SUFFIX: Record<Exclude<Season, 'WI'>, string> = { SP: '01', SU: '05', FA: '08' };
const NG_SUFFIX_TO_SEASON: Record<string, Season> = { '01': 'SP', '05': 'SU', '08': 'FA' };

export function termId(inst: InstitutionId, year: number, season: Season): string {
  return `${inst}:${year}-${season}`;
}

export function parseTermId(id: string): { inst: InstitutionId; year: number; season: Season } {
  const m = /^(RB|NG):(\d{4})-(FA|WI|SP|SU)$/.exec(id);
  if (!m) throw new Error(`Bad term id: ${id}`);
  return { inst: m[1] as InstitutionId, year: Number(m[2]), season: m[3] as Season };
}

export function termOrder(year: number, season: Season): number {
  return year * 10 + SEASON_INDEX[season];
}

export function orderOfTermId(id: string): number {
  const { year, season } = parseTermId(id);
  return termOrder(year, season);
}

export function termLabel(year: number, season: Season): string {
  return `${SEASON_LABEL[season]} ${year}`;
}

export function labelOfTermId(id: string): string {
  const { year, season } = parseTermId(id);
  return termLabel(year, season);
}

// --- Riverbend: '2025WI' -------------------------------------------------
export function parseRBTermCode(code: string): { year: number; season: Season } {
  const m = /^(\d{4})(FA|WI|SP|SU)$/.exec(code);
  if (!m) throw new Error(`Bad Riverbend term code: ${code}`);
  return { year: Number(m[1]), season: m[2] as Season };
}

export function toRBTermCode(year: number, season: Season): string {
  return `${year}${season}`;
}

// --- Northgate: '202701' ---------------------------------------------------
export function parseNGTermCode(code: string): { year: number; season: Season } {
  const m = /^(\d{4})(01|05|08)$/.exec(code);
  if (!m) throw new Error(`Bad Northgate term code: ${code}`);
  return { year: Number(m[1]), season: NG_SUFFIX_TO_SEASON[m[2]] };
}

export function toNGTermCode(year: number, season: Season): string {
  if (season === 'WI') throw new Error('Northgate has no Winter term');
  return `${year}${NG_SUFFIX[season]}`;
}

export function ngTermIdFromCode(code: string): string {
  const { year, season } = parseNGTermCode(code);
  return termId('NG', year, season);
}

export function ngCodeFromTermId(id: string): string {
  const { year, season } = parseTermId(id);
  return toNGTermCode(year, season);
}

/** Northgate semester sequence: Spring → Summer → Fall → next Spring. */
export function nextNGTerm(id: string): string {
  const { year, season } = parseTermId(id);
  if (season === 'SP') return termId('NG', year, 'SU');
  if (season === 'SU') return termId('NG', year, 'FA');
  if (season === 'FA') return termId('NG', year + 1, 'SP');
  throw new Error(`Not a Northgate term: ${id}`);
}

/** Inclusive list of Northgate terms from `from` to `to`. */
export function ngTermRange(from: string, to: string): string[] {
  const out: string[] = [];
  let t = from;
  const end = orderOfTermId(to);
  while (orderOfTermId(t) <= end) {
    out.push(t);
    t = nextNGTerm(t);
  }
  return out;
}

export function isSummer(id: string): boolean {
  return parseTermId(id).season === 'SU';
}

/**
 * A short note for courses that don't run every fall and spring, e.g. "Spring & summer only".
 * Returns null for courses offered both fall and spring (the normal case).
 */
export function offeringNote(seasons: Season[]): string | null {
  if (seasons.includes('FA') && seasons.includes('SP')) return null;
  const order: Season[] = ['FA', 'WI', 'SP', 'SU'];
  const names = order.filter((x) => seasons.includes(x)).map((x) => SEASON_LABEL[x].toLowerCase());
  if (!names.length) return null;
  const text = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
  return `${text[0].toUpperCase()}${text.slice(1)} only`;
}
