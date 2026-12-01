// Unified format for Crosswalk. Source of truth: plan/data-schema.md §2.
// All data is synthetic.

export type InstitutionId = 'RB' | 'NG';
export type Season = 'FA' | 'WI' | 'SP' | 'SU';
export type Calendar = 'quarter' | 'semester';

/** Provenance for every unified record, so the UI can show the raw original. */
export interface SourceRef {
  institution: InstitutionId;
  file: string; // e.g. 'riverbend/transcript.json'
  rawId: string; // e.g. 'RB-004417|2024FA|MATH|151'
}

export interface Institution {
  id: InstitutionId;
  name: string;
  shortName: string;
  calendar: Calendar;
  creditUnit: 'quarter' | 'semester';
  maxCreditsPerTerm: number;
}

export interface Term {
  id: string; // 'NG:2027-SP', 'RB:2025-WI'
  institution: InstitutionId;
  season: Season;
  year: number;
  order: number; // chronological sort key, comparable across institutions
  label: string; // 'Spring 2027'
  isSummer: boolean;
  source: SourceRef;
}

export type RequirementTag = 'CS_CORE' | 'MATH' | 'CS_ELECTIVE' | 'GEN_ED' | 'FREE_ELECTIVE';
export type GenEdArea = 'writing' | 'oral' | 'humanities' | 'social' | 'lab';

export interface Course {
  id: string; // 'NG:MTH-2210', 'RB:MATH-151'
  institution: InstitutionId;
  code: string; // display code: 'MTH-2210', 'MATH 151'
  title: string;
  credits: number; // native units
  creditsSem: number; // normalized to semester credits (2 decimals)
  level: number; // 1000, 2000, 3000, 4000 (RB: 100 → 1000 scale)
  prereqs: string[]; // Course ids
  prereqMinGrade?: string; // RB free-text prereqs often carry one
  seasonsOffered: Season[];
  requirementTags: RequirementTag[]; // NG only; RB courses get tags via TransferMapping
  genEdArea?: GenEdArea;
  source: SourceRef;
}

export interface Grade {
  letter: string;
  points: number;
}

export interface CourseRecord {
  courseId: string;
  termId: string;
  status: 'completed' | 'in_progress' | 'withdrawn';
  grade: Grade | null;
  source: SourceRef;
}

export type MappingFlag =
  | 'credit_shortfall'
  | 'partial_sequence'
  | 'no_direct_equivalent'
  | 'below_min_grade';

export type MappingStatus = 'suggested' | 'accepted' | 'rejected' | 'overridden';

export interface TransferMapping {
  id: string;
  fromCourseId: string; // 'RB:MATH-151'
  toCourseId: string | null; // 'NG:MTH-1510', or null = elective credit only
  creditsQtr: number; // native Riverbend credits (used to sum without rounding drift)
  creditsAwardedSem: number; // converted credits, 2 decimals
  satisfies: RequirementTag;
  genEdArea?: GenEdArea;
  confidence: number; // 0–1, simulated AI
  rationale: string;
  status: MappingStatus;
  flags: MappingFlag[];
}

export interface StudentIdentity {
  institution: InstitutionId;
  localId: string;
  matchConfidence: number;
}

export interface PlanTerm {
  termId: string;
  courseIds: string[];
}

export interface DegreePlan {
  id: string;
  studentId: string;
  name: string; // 'Original plan', 'Finish by Fall 2028'
  isOriginal: boolean;
  terms: PlanTerm[]; // includes empty summer terms
  unscheduled: string[];
  /** Terms the student chose to sit out ("Take a term off"). Empty in seed plans. */
  offTermIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Student {
  id: string; // 'stu_maya_reyes'
  displayName: string;
  programId: string; // 'NG:BSCS'
  load: 'full_time' | 'part_time';
  typicalCreditsPerTerm: [number, number];
  /** Required courses waived by rule (e.g. CS-1500 after a transferred Programming II). */
  waivedCourseIds: string[];
  identities: StudentIdentity[];
  records: CourseRecord[];
  transferMappings: TransferMapping[];
  plans: DegreePlan[];
  /** Short description used by the student switcher and demo notes. */
  situation: string;
}

export type RequirementRule =
  | { type: 'all_of'; courseIds: string[] }
  | { type: 'credits_from'; minCredits: number; tag: RequirementTag; minLevel?: number }
  | { type: 'gen_ed_areas'; minByArea: Record<GenEdArea, number> };

export interface RequirementGroup {
  id: string; // 'CS_CORE'
  label: string;
  minCredits: number;
  rule: RequirementRule;
}

export interface ProgramWaiver {
  courseId: string; // waived course, e.g. 'NG:CS-1500'
  whenCourseId: string; // applies when this course is transferred in, e.g. 'NG:CS-1020'
  note: string;
}

export interface Program {
  id: string; // 'NG:BSCS'
  institution: InstitutionId;
  name: string;
  totalCredits: number;
  groups: RequirementGroup[];
  waivers: ProgramWaiver[];
}

/** One row on the Data Crosswalk screen (rules M1–M10). */
export interface SchemaMappingRule {
  id: string; // 'M3'
  title: string;
  from: { RB?: string; NG?: string };
  to: string;
  rule: string;
  example: string;
  confidence: number;
  rationale: string;
}

/** Everything the app reads, produced by unify(). */
export interface UnifiedData {
  institutions: Institution[];
  terms: Term[];
  courses: Course[];
  programs: Program[];
  students: Student[];
  schemaMappings: SchemaMappingRule[];
  /** Northgate's current term; plans start after it. */
  currentTermId: string;
}
