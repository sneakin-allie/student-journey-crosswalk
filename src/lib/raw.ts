// Raw source formats, deliberately different per school. See plan/data-schema.md §1.

// ---- Riverbend Community College: flat UPPER_SNAKE records, quarters ----------
export interface RBInstitution {
  INST_CD: 'RB';
  INST_NM: string;
  CAL_TYPE: 'QTR';
}

export interface RBCourse {
  CRS_SUBJ: string;
  CRS_NUM: string;
  CRS_TITLE: string; // upper case
  QTR_HRS: number;
  PREREQ_TXT: string; // free text, e.g. "MATH 151 with C or better"
  OFFERED: string; // "F,W,S"
}

export interface RBStudent {
  STU_ID: string;
  FIRST_NM: string;
  LAST_NM: string;
  PROG_CD: string;
  ENRL_STATUS: 'FT' | 'PT';
  BIRTH_YR: number;
}

export interface RBTranscriptRow {
  STU_ID: string;
  TERM_CD: string; // '2025WI'
  CRS_SUBJ: string;
  CRS_NUM: string;
  ATT_HRS: number;
  ERN_HRS: number;
  GRD_PTS: number; // 0.0–4.0
}

// ---- Northgate State University: nested camelCase JSON, semesters --------------
export interface NGInstitution {
  code: 'NG';
  name: string;
  calendar: 'semester';
  maxCreditsPerTerm: number;
  currentTerm: string; // '202608'
}

/** 'CS_CORE' | 'MATH_REQ' | 'CS_ELECTIVE' | 'FREE_ELECTIVE' | 'GEN_ED:WRITING' | ... */
export type NGAttribute = string;

export interface NGCourse {
  courseId: string; // 'MTH-2210'
  title: string;
  semesterHours: number;
  prerequisites: string[];
  termsOffered: ('FALL' | 'SPRING' | 'SUMMER')[];
  attributes: NGAttribute[];
}

export interface NGStudent {
  studentNumber: string;
  name: { given: string; family: string };
  program: string; // 'BSCS'
  priorProgram?: string;
  programChangeTerm?: string;
  admitTerm: string; // '202608'
  loadStatus: 'FULL_TIME' | 'PART_TIME';
  birthYear: number;
}

export interface NGEnrollment {
  studentNumber: string;
  termCode: string;
  courseId: string;
  status: 'COMPLETED' | 'ENROLLED' | 'WITHDRAWN';
  grade: string | null; // 'A-', 'W', or null while enrolled
}

export interface NGPlan {
  planId: string;
  studentNumber: string;
  label: string;
  createdOn: string;
  terms: { termCode: string; courseIds: string[] }[];
  unplaced: string[];
}

export type NGRequirement =
  | { groupId: string; label: string; type: 'ALL'; courses: string[] }
  | { groupId: string; label: string; type: 'HOURS'; attribute: string; minHours: number; minLevel?: number }
  | { groupId: string; label: string; type: 'GEN_ED'; areas: Record<string, number> };

export interface NGProgram {
  programCode: string;
  name: string;
  totalHours: number;
  requirements: NGRequirement[];
  /** Courses waived when a listed transfer course is present. */
  waivers: { courseId: string; whenTransferOf: string; note: string }[];
}

// ---- Shared demo + AI answer key files ----------------------------------------
export interface EquivalencyEntry {
  from: string; // Riverbend 'SUBJ NUM', e.g. 'MATH 151'
  to: string | null; // Northgate courseId or null (elective credit only)
  satisfies: 'CS_CORE' | 'MATH' | 'CS_ELECTIVE' | 'GEN_ED' | 'FREE_ELECTIVE';
  confidence: number;
  rationale: string;
  flags?: ('partial_sequence' | 'no_direct_equivalent')[];
}

export interface SequenceRule {
  from: string[]; // all required, e.g. ['PHYS 121','PHYS 122','PHYS 123']
  to: string[]; // Northgate courses granted when the whole sequence is complete
  confidence: number;
  rationale: string;
  partialRationale: string;
  partialConfidence: number;
}

export interface EquivalencyKey {
  entries: EquivalencyEntry[];
  sequences: SequenceRule[];
}

export interface DemoPersona {
  studentNumber: string;
  situation: string;
  typicalCreditsPerTerm: [number, number];
  demoOrder: number;
}
