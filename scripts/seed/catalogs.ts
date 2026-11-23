// Authored synthetic catalogs for both schools, plus the B.S. CS program and roadmap.
// Everything here is invented. Edit, then run `npm run seed`.
import type {
  EquivalencyKey,
  NGCourse,
  NGInstitution,
  NGProgram,
  RBCourse,
  RBInstitution,
} from '../../src/lib/raw';

export const RB_INSTITUTION: RBInstitution = {
  INST_CD: 'RB',
  INST_NM: 'RIVERBEND COMMUNITY COLLEGE',
  CAL_TYPE: 'QTR',
};

export const NG_INSTITUTION: NGInstitution = {
  code: 'NG',
  name: 'Northgate State University',
  calendar: 'semester',
  maxCreditsPerTerm: 18,
  currentTerm: '202608',
};

// ---- Riverbend catalog (quarter hours) ------------------------------------------
type RBRow = [subj: string, num: string, title: string, qtr: number, prereq?: string, offered?: string];
const rb: RBRow[] = [
  ['CS', '110', 'INTRO TO COMPUTING', 4],
  ['CS', '141', 'PROGRAMMING I', 5],
  ['CS', '142', 'PROGRAMMING II', 5, 'CS 141 with C or better'],
  ['CS', '143', 'DATA STRUCTURES & ALGORITHMS I', 5, 'CS 142 with C or better'],
  ['CS', '160', 'INTRO TO WEB DEVELOPMENT', 4],
  ['CS', '210', 'DISCRETE STRUCTURES', 5, 'MATH 151 and CS 142'],
  ['MATH', '141', 'PRECALCULUS', 5],
  ['MATH', '146', 'INTRO TO STATISTICS', 5],
  ['MATH', '151', 'CALCULUS I', 5, 'MATH 141 with C or better'],
  ['MATH', '152', 'CALCULUS II', 5, 'MATH 151 with C or better'],
  ['MATH', '153', 'CALCULUS III', 5, 'MATH 152'],
  ['MATH', '220', 'LINEAR ALGEBRA', 5, 'MATH 152 with C or better', 'W,S'],
  ['ENGL', '101', 'ENGLISH COMPOSITION I', 5],
  ['ENGL', '102', 'ENGLISH COMPOSITION II', 5, 'ENGL 101 with C or better'],
  ['ENGL', '235', 'TECHNICAL WRITING', 5, 'ENGL 101'],
  ['COMM', '110', 'PUBLIC SPEAKING', 5],
  ['PSYC', '100', 'GENERAL PSYCHOLOGY', 5],
  ['ECON', '201', 'MICROECONOMICS', 5],
  ['ECON', '202', 'MACROECONOMICS', 5],
  ['ANTH', '100', 'CULTURAL ANTHROPOLOGY', 5],
  ['SOC', '101', 'INTRO TO SOCIOLOGY', 5],
  ['HIST', '120', 'US HISTORY', 5],
  ['ART', '100', 'ART APPRECIATION', 5],
  ['PHIL', '101', 'INTRO TO PHILOSOPHY', 5],
  ['LIT', '230', 'WORLD LITERATURE', 5, 'ENGL 101'],
  ['BIOL', '160', 'GENERAL BIOLOGY W/ LAB', 5],
  ['CHEM', '121', 'INTRO CHEMISTRY W/ LAB', 5],
  ['PHYS', '121', 'PHYSICS I (CALCULUS-BASED)', 5, 'MATH 151', 'F'],
  ['PHYS', '122', 'PHYSICS II (CALCULUS-BASED)', 5, 'PHYS 121', 'W'],
  ['PHYS', '123', 'PHYSICS III (CALCULUS-BASED)', 5, 'PHYS 122', 'S'],
  ['HLTH', '110', 'PERSONAL WELLNESS', 4],
  ['SPAN', '121', 'SPANISH I', 4],
  ['SPAN', '122', 'SPANISH II', 4, 'SPAN 121'],
];

export const RB_COURSES: RBCourse[] = rb.map(([s, n, t, q, p, o]) => ({
  CRS_SUBJ: s,
  CRS_NUM: n,
  CRS_TITLE: t,
  QTR_HRS: q,
  PREREQ_TXT: p ?? '',
  OFFERED: o ?? 'F,W,S',
}));

// ---- Northgate catalog (semester hours) -----------------------------------------
type Off = 'FS' | 'FSU' | 'SSU' | 'F';
const OFF: Record<Off, NGCourse['termsOffered']> = {
  FS: ['FALL', 'SPRING'],
  FSU: ['FALL', 'SPRING', 'SUMMER'],
  SSU: ['SPRING', 'SUMMER'],
  F: ['FALL'],
};
type NGRow = [id: string, title: string, hours: number, attrs: string[], prereqs: string[], off: Off];
const CORE = ['CS_CORE'];
const MATH = ['MATH_REQ'];
const ELEC = ['CS_ELECTIVE'];
const FREE = ['FREE_ELECTIVE'];
const ng: NGRow[] = [
  ['CS-1000', 'Computing Fundamentals', 3, FREE, [], 'FS'],
  ['CS-1010', 'Intro to Programming', 3, CORE, [], 'FSU'],
  ['CS-1020', 'Object-Oriented Programming', 3, CORE, ['CS-1010'], 'FS'],
  ['CS-1500', 'Intro to Computer Systems', 3, CORE, ['CS-1010'], 'FS'],
  ['CS-1800', 'Ethics in Computing', 3, CORE, ['CS-1010'], 'FSU'],
  ['CS-2010', 'Data Structures', 3, CORE, ['CS-1020'], 'FS'],
  ['CS-2050', 'Unix & Developer Tools', 3, CORE, ['CS-1020'], 'FS'],
  ['CS-2400', 'Computer Organization', 3, CORE, ['CS-2010'], 'FS'],
  ['CS-3100', 'Algorithms', 3, CORE, ['CS-2010', 'MTH-2500'], 'FS'],
  ['CS-3200', 'Software Engineering', 3, CORE, ['CS-2010'], 'FS'],
  ['CS-3400', 'Operating Systems', 3, CORE, ['CS-2400'], 'FS'],
  ['CS-3500', 'Database Systems', 3, CORE, ['CS-2010'], 'FS'],
  ['CS-3600', 'Computer Networks', 3, ELEC, ['CS-2400'], 'FS'],
  ['CS-3700', 'Human-Computer Interaction', 3, ELEC, ['CS-2010'], 'FS'],
  ['CS-3800', 'Computer Security', 3, ELEC, ['CS-2400'], 'FS'],
  ['CS-4150', 'Machine Learning', 3, ELEC, ['CS-2010', 'MTH-2410'], 'SSU'],
  ['CS-4300', 'Cloud Computing', 3, ELEC, ['CS-3400'], 'F'],
  ['CS-4900', 'Senior Capstone', 3, CORE, ['CS-3200'], 'FS'],
  ['MTH-1410', 'Precalculus', 3, FREE, [], 'FSU'],
  ['MTH-1460', 'Elementary Statistics', 3, FREE, [], 'FSU'],
  ['MTH-1510', 'Calculus I', 4, MATH, [], 'FSU'],
  ['MTH-2210', 'Calculus II', 4, MATH, ['MTH-1510'], 'FS'],
  ['MTH-2410', 'Linear Algebra', 4, MATH, ['MTH-2210'], 'FS'],
  ['MTH-2500', 'Discrete Mathematics', 3, MATH, ['MTH-1510'], 'FS'],
  ['MTH-2510', 'Calculus III', 4, FREE, ['MTH-2210'], 'FS'],
  ['STAT-3000', 'Probability & Statistics', 3, MATH, ['MTH-2210'], 'FSU'],
  ['ENG-1010', 'College Writing', 3, ['GEN_ED:WRITING'], [], 'FSU'],
  ['ENG-1020', 'Research Writing', 3, ['GEN_ED:WRITING'], ['ENG-1010'], 'FSU'],
  ['ENG-2020', 'Technical Writing', 3, ['GEN_ED:WRITING'], ['ENG-1020'], 'FSU'],
  ['COM-1100', 'Public Speaking', 3, ['GEN_ED:ORAL'], [], 'FSU'],
  ['ART-1000', 'Intro to Art', 3, ['GEN_ED:HUMANITIES'], [], 'FSU'],
  ['PHI-1010', 'Intro to Philosophy', 3, ['GEN_ED:HUMANITIES'], [], 'FS'],
  ['HIS-1200', 'American History', 3, ['GEN_ED:HUMANITIES'], [], 'FSU'],
  ['GEN-2300', 'World Literature', 3, ['GEN_ED:HUMANITIES'], ['ENG-1010'], 'FSU'],
  ['MUS-1000', 'Music Appreciation', 3, ['GEN_ED:HUMANITIES'], [], 'FSU'],
  ['PSY-1010', 'Intro to Psychology', 3, ['GEN_ED:SOCIAL'], [], 'FSU'],
  ['ECO-2010', 'Principles of Microeconomics', 3, ['GEN_ED:SOCIAL'], [], 'FSU'],
  ['ECO-2020', 'Principles of Macroeconomics', 3, ['GEN_ED:SOCIAL'], [], 'FS'],
  ['ANT-1000', 'Cultural Anthropology', 3, ['GEN_ED:SOCIAL'], [], 'FS'],
  ['GEN-2400', 'Intro to Sociology', 3, ['GEN_ED:SOCIAL'], [], 'FSU'],
  ['GEO-1000', 'World Geography', 3, ['GEN_ED:SOCIAL'], [], 'FSU'],
  ['BIO-1100', 'Biology w/ Lab', 4, ['GEN_ED:LAB'], [], 'FS'],
  ['CHM-1210', 'Chemistry w/ Lab', 4, ['GEN_ED:LAB'], [], 'FS'],
  ['PHY-2110', 'Physics I w/ Lab', 4, ['GEN_ED:LAB'], ['MTH-1510'], 'FS'],
  ['PHY-2120', 'Physics II w/ Lab', 4, ['GEN_ED:LAB'], ['PHY-2110'], 'FS'],
  ['AST-1000', 'Astronomy w/ Lab', 4, ['GEN_ED:LAB'], [], 'FS'],
  ['SPA-1010', 'Elementary Spanish I', 3, FREE, [], 'FS'],
  ['SPA-1020', 'Elementary Spanish II', 3, FREE, ['SPA-1010'], 'FS'],
  ['PE-1100', 'Wellness', 1, FREE, [], 'FSU'],
  ['GEN-1100', 'First-Year Seminar', 3, FREE, [], 'FS'],
  ['BUS-1010', 'Intro to Business', 3, FREE, [], 'FS'],
  ['ACC-2010', 'Financial Accounting', 3, FREE, [], 'FS'],
  ['MKT-2100', 'Principles of Marketing', 3, FREE, [], 'FS'],
  ['BUS-2300', 'Business Statistics', 3, FREE, [], 'FS'],
  ['BUS-2500', 'Business Law', 3, FREE, [], 'FS'],
];

export const NG_COURSES: NGCourse[] = ng.map(([courseId, title, semesterHours, attributes, prerequisites, off]) => ({
  courseId,
  title,
  semesterHours,
  prerequisites,
  termsOffered: OFF[off],
  attributes,
}));

export const NG_PROGRAM: NGProgram = {
  programCode: 'BSCS',
  name: 'B.S. Computer Science',
  totalHours: 120,
  requirements: [
    {
      groupId: 'CS_CORE',
      label: 'CS Core',
      type: 'ALL',
      courses: [
        'CS-1010', 'CS-1020', 'CS-1500', 'CS-1800', 'CS-2010', 'CS-2050',
        'CS-2400', 'CS-3100', 'CS-3200', 'CS-3400', 'CS-3500', 'CS-4900',
      ],
    },
    { groupId: 'MATH', label: 'Math', type: 'ALL', courses: ['MTH-1510', 'MTH-2210', 'MTH-2410', 'MTH-2500', 'STAT-3000'] },
    { groupId: 'CS_ELECTIVE', label: 'CS Electives', type: 'HOURS', attribute: 'CS_ELECTIVE', minHours: 6, minLevel: 3000 },
    { groupId: 'GEN_ED', label: 'Gen Ed', type: 'GEN_ED', areas: { WRITING: 9, ORAL: 3, HUMANITIES: 9, SOCIAL: 9, LAB: 6 } },
  ],
  waivers: [
    {
      courseId: 'CS-1500',
      whenTransferOf: 'CS-1020',
      note: 'Waived for students with a transferred Programming II; the 3 credits move to free electives.',
    },
  ],
};

/** Typical full-time order through the degree (8 semesters, exactly 120 credits). */
export const ROADMAP: string[][] = [
  ['CS-1010', 'MTH-1510', 'ENG-1010', 'GEN-1100', 'PSY-1010'],
  ['CS-1020', 'MTH-2210', 'ENG-1020', 'COM-1100', 'PE-1100'],
  ['CS-2010', 'CS-1500', 'MTH-2500', 'BIO-1100', 'HIS-1200'],
  ['CS-2050', 'CS-2400', 'MTH-2410', 'ECO-2010', 'ART-1000'],
  ['CS-3100', 'CS-1800', 'CHM-1210', 'PHI-1010', 'SPA-1010'],
  ['CS-3200', 'CS-3400', 'STAT-3000', 'GEN-2400', 'SPA-1020'],
  ['CS-3500', 'CS-3700', 'ENG-2020', 'GEN-2300', 'ANT-1000'],
  ['CS-4900', 'CS-4150', 'CS-3600', 'MUS-1000'],
];

/** Extra free electives the generator may add to reach 120. */
export const FREE_POOL = ['GEO-1000', 'MUS-1000', 'CS-3800', 'AST-1000', 'ECO-2020', 'MTH-2510', 'CS-1000'];

// ---- Course equivalency answer key (simulated AI) -----------------------------
export const EQUIVALENCY_KEY: EquivalencyKey = {
  entries: [
    { from: 'CS 110', to: 'CS-1000', satisfies: 'FREE_ELECTIVE', confidence: 0.89, rationale: 'Not required for the major; counts as elective credit.' },
    { from: 'CS 141', to: 'CS-1010', satisfies: 'CS_CORE', confidence: 0.97, rationale: 'Same topics and language; matching outcomes.' },
    { from: 'CS 142', to: 'CS-1020', satisfies: 'CS_CORE', confidence: 0.94, rationale: 'Object-oriented design and testing; matching outcomes. Also waives CS-1500.' },
    { from: 'CS 143', to: 'CS-2010', satisfies: 'CS_CORE', confidence: 0.93, rationale: 'Covers lists, trees, hashing and complexity, matching Data Structures.' },
    { from: 'CS 160', to: null, satisfies: 'FREE_ELECTIVE', confidence: 0.64, rationale: 'Northgate has no 1000-level web course; applied as lower-division elective credit. Needs review.', flags: ['no_direct_equivalent'] },
    { from: 'CS 210', to: 'MTH-2500', satisfies: 'MATH', confidence: 0.89, rationale: 'Logic, sets, proofs and graphs match Discrete Mathematics.' },
    { from: 'MATH 141', to: 'MTH-1410', satisfies: 'FREE_ELECTIVE', confidence: 0.95, rationale: "Below the major's math level; counts as elective credit." },
    { from: 'MATH 146', to: 'MTH-1460', satisfies: 'FREE_ELECTIVE', confidence: 0.91, rationale: 'Lower-division statistics; does not satisfy STAT-3000 (upper-division).' },
    { from: 'MATH 151', to: 'MTH-1510', satisfies: 'MATH', confidence: 0.88, rationale: 'Same content. Northgate’s course is 4 credits, so the requirement is met but 3.33 credits count.' },
    { from: 'MATH 152', to: 'MTH-2210', satisfies: 'MATH', confidence: 0.88, rationale: 'Same content. Northgate’s course is 4 credits, so the requirement is met but 3.33 credits count.' },
    { from: 'MATH 153', to: 'MTH-2510', satisfies: 'FREE_ELECTIVE', confidence: 0.9, rationale: 'Multivariable calculus; not required for the major, counts as elective credit.' },
    { from: 'MATH 220', to: 'MTH-2410', satisfies: 'MATH', confidence: 0.87, rationale: 'Same content. Northgate’s course is 4 credits, so the requirement is met but 3.33 credits count.' },
    { from: 'ENGL 101', to: 'ENG-1010', satisfies: 'GEN_ED', confidence: 0.96, rationale: 'First-year composition; matching outcomes.' },
    { from: 'ENGL 102', to: 'ENG-1020', satisfies: 'GEN_ED', confidence: 0.93, rationale: 'Research writing; matching outcomes.' },
    { from: 'ENGL 235', to: 'ENG-2020', satisfies: 'GEN_ED', confidence: 0.9, rationale: 'Technical writing for professionals; matching outcomes.' },
    { from: 'COMM 110', to: 'COM-1100', satisfies: 'GEN_ED', confidence: 0.95, rationale: 'Same course content.' },
    { from: 'PSYC 100', to: 'PSY-1010', satisfies: 'GEN_ED', confidence: 0.96, rationale: 'Same intro psychology content.' },
    { from: 'ECON 201', to: 'ECO-2010', satisfies: 'GEN_ED', confidence: 0.94, rationale: 'Same microeconomics content.' },
    { from: 'ECON 202', to: 'ECO-2020', satisfies: 'GEN_ED', confidence: 0.94, rationale: 'Same macroeconomics content.' },
    { from: 'ANTH 100', to: 'ANT-1000', satisfies: 'GEN_ED', confidence: 0.92, rationale: 'Same intro anthropology content.' },
    { from: 'SOC 101', to: 'GEN-2400', satisfies: 'GEN_ED', confidence: 0.93, rationale: 'Same intro sociology content; Northgate lists it under GEN.' },
    { from: 'HIST 120', to: 'HIS-1200', satisfies: 'GEN_ED', confidence: 0.9, rationale: 'US history survey; matching outcomes.' },
    { from: 'ART 100', to: 'ART-1000', satisfies: 'GEN_ED', confidence: 0.93, rationale: 'Same art appreciation content.' },
    { from: 'PHIL 101', to: 'PHI-1010', satisfies: 'GEN_ED', confidence: 0.97, rationale: 'Same intro philosophy content.' },
    { from: 'LIT 230', to: 'GEN-2300', satisfies: 'GEN_ED', confidence: 0.91, rationale: 'World literature survey; matching outcomes.' },
    { from: 'BIOL 160', to: 'BIO-1100', satisfies: 'GEN_ED', confidence: 0.92, rationale: 'Lab science with matching lab hours.' },
    { from: 'CHEM 121', to: 'CHM-1210', satisfies: 'GEN_ED', confidence: 0.9, rationale: 'Lab science with matching lab hours.' },
    { from: 'HLTH 110', to: 'PE-1100', satisfies: 'FREE_ELECTIVE', confidence: 0.87, rationale: 'Wellness course; counts as elective credit.' },
    { from: 'SPAN 121', to: 'SPA-1010', satisfies: 'FREE_ELECTIVE', confidence: 0.91, rationale: 'First-term Spanish; matching outcomes.' },
    { from: 'SPAN 122', to: 'SPA-1020', satisfies: 'FREE_ELECTIVE', confidence: 0.91, rationale: 'Second-term Spanish; matching outcomes.' },
  ],
  sequences: [
    {
      from: ['PHYS 121', 'PHYS 122', 'PHYS 123'],
      to: ['PHY-2110', 'PHY-2120'],
      confidence: 0.9,
      rationale: 'The full three-quarter sequence equals Physics I and II with labs.',
      partialRationale:
        'Physics I–III together equal PHY-2110 + PHY-2120. With only part of the sequence, each quarter applies as elective credit.',
      partialConfidence: 0.58,
    },
  ],
};
