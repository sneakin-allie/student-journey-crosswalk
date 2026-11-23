// The 10 synthetic students (plan §4.4). Every name and record is invented.
// Maya Reyes is hand-authored to match the demo story and the Pathway Planner wireframe;
// the others are generated from these specs by scripts/generate-seed.ts.

export interface StudentSpec {
  key: string;
  given: string;
  family: string;
  birthYear: number;
  ngId: string;
  load: 'FT' | 'PT';
  typical: [number, number];
  situation: string;
  demoOrder: number;
  /** Riverbend record, if the student transferred. Grade points are seeded unless given. */
  rb?: {
    id: string;
    first: string;
    last: string;
    status: 'FT' | 'PT';
    transcript: [term: string, course: string, points?: number][];
  };
  /** First Northgate term (Northgate term id). */
  ngAdmit: string;
  /** Target credits per fall/spring term when generating. */
  target: number;
  /** Target credits for summer terms (0 = no summers). */
  summerTarget?: number;
  /** Terms the student sits out. */
  offTerms?: string[];
  /** Courses withdrawn in a given term (stay required). */
  withdrawals?: { courseId: string; termId: string }[];
  /** Explicit Northgate history by term (completed, or in progress for the current term). */
  ngHistory?: Record<string, string[]>;
  /** Explicit original plan by term (skips the generator). */
  explicitPlan?: Record<string, string[]>;
  /** Keep only this many fall/spring plan terms; the rest goes to "unplaced". */
  planTermLimit?: number;
  /** Move one no-prereq elective from the last plan term into this term (creates an overload). */
  overloadTerm?: string;
  priorProgram?: string;
  programChangeTerm?: string;
  /** Validation issues this student's original plan is expected to have. */
  expectedIssues?: string[];
}

export const STUDENTS: StudentSpec[] = [
  {
    key: 'maya',
    given: 'Maya',
    family: 'Reyes',
    birthYear: 2001,
    ngId: 'N00872311',
    load: 'PT',
    typical: [9, 10],
    situation: 'Part-time Riverbend transfer with quarter credits',
    demoOrder: 1,
    rb: {
      id: 'RB-004417',
      first: 'MAYA',
      last: 'REYES',
      status: 'PT',
      transcript: [
        ['2022FA', 'CS 110'], ['2022FA', 'ENGL 101'],
        ['2023WI', 'MATH 141'], ['2023WI', 'HLTH 110'],
        ['2023SP', 'CS 141'], ['2023SP', 'PSYC 100'],
        ['2023FA', 'CS 142'], ['2023FA', 'ENGL 102'],
        ['2024WI', 'MATH 151', 3.4], ['2024WI', 'COMM 110'],
        ['2024SP', 'CS 160'], ['2024SP', 'ART 100'],
        ['2024FA', 'MATH 146'], ['2024FA', 'SPAN 121'],
        ['2025WI', 'ECON 201'],
        ['2025SP', 'HIST 120'], ['2025SP', 'BIOL 160'],
        ['2025FA', 'PHIL 101'],
        ['2026WI', 'CHEM 121'],
        ['2026SP', 'ANTH 100'],
      ],
    },
    ngAdmit: 'NG:2026-FA',
    target: 9,
    ngHistory: { 'NG:2026-FA': ['CS-1800', 'CS-2050', 'ENG-2020'] },
    explicitPlan: {
      'NG:2027-SP': ['CS-2010', 'MTH-2210', 'GEN-2300'],
      'NG:2027-FA': ['CS-2400', 'MTH-2500', 'MTH-2410'],
      'NG:2028-SP': ['CS-3100', 'CS-3200', 'GEN-2400'],
      'NG:2028-FA': ['CS-3400', 'CS-3500', 'CS-3700'],
      'NG:2029-SP': ['CS-4900', 'CS-4150', 'STAT-3000'],
    },
  },
  {
    key: 'jordan',
    given: 'Jordan',
    family: 'Kim',
    birthYear: 2005,
    ngId: 'N00791544',
    load: 'FT',
    typical: [15, 16],
    situation: 'Full-time Northgate student, on track',
    demoOrder: 2,
    ngAdmit: 'NG:2024-FA',
    target: 16,
  },
  {
    key: 'priya',
    given: 'Priya',
    family: 'Nair',
    birthYear: 2004,
    ngId: 'N00873005',
    load: 'FT',
    typical: [15, 15],
    situation: 'Full-time transfer with a clean associate degree',
    demoOrder: 3,
    rb: {
      id: 'RB-004902',
      first: 'PRIYA',
      last: 'NAIR',
      status: 'FT',
      transcript: [
        ['2024FA', 'CS 141'], ['2024FA', 'MATH 151'], ['2024FA', 'ENGL 101'],
        ['2025WI', 'CS 142'], ['2025WI', 'MATH 152'], ['2025WI', 'PSYC 100'],
        ['2025SP', 'CS 143'], ['2025SP', 'ENGL 102'], ['2025SP', 'COMM 110'],
        ['2025FA', 'CS 210'], ['2025FA', 'ECON 201'], ['2025FA', 'HIST 120'],
        ['2026WI', 'MATH 220'], ['2026WI', 'BIOL 160'], ['2026WI', 'PHIL 101'],
        ['2026SP', 'CHEM 121'], ['2026SP', 'ART 100'], ['2026SP', 'LIT 230'],
      ],
    },
    ngAdmit: 'NG:2026-FA',
    target: 15,
  },
  {
    key: 'marcus',
    given: 'Marcus',
    family: 'Bell',
    birthYear: 2005,
    ngId: 'N00790218',
    load: 'FT',
    typical: [15, 16],
    situation: 'Behind after withdrawing from Calculus II',
    demoOrder: 4,
    ngAdmit: 'NG:2024-FA',
    target: 16,
    withdrawals: [{ courseId: 'MTH-2210', termId: 'NG:2025-SP' }],
  },
  {
    key: 'elena',
    given: 'Elena',
    family: 'Petrova',
    birthYear: 1996,
    ngId: 'N00701377',
    load: 'PT',
    typical: [9, 9],
    situation: 'Part-time, works 30 hours a week',
    demoOrder: 5,
    ngAdmit: 'NG:2023-FA',
    target: 9,
  },
  {
    key: 'dev',
    given: 'Dev',
    family: 'Patel',
    birthYear: 2004,
    ngId: 'N00700954',
    load: 'FT',
    typical: [15, 16],
    situation: 'Took Spring 2026 off; returning this fall',
    demoOrder: 6,
    ngAdmit: 'NG:2023-FA',
    target: 16,
    offTerms: ['NG:2026-SP'],
  },
  {
    key: 'sam',
    given: 'Sam',
    family: 'Okafor',
    birthYear: 2003,
    ngId: 'N00873140',
    load: 'FT',
    typical: [15, 15],
    situation: 'Transfer with 2 of 3 physics quarters and a low sociology grade',
    demoOrder: 7,
    rb: {
      id: 'RB-005118',
      first: 'SAMUEL',
      last: 'OKAFOR',
      status: 'FT',
      transcript: [
        ['2024FA', 'CS 141'], ['2024FA', 'MATH 151'],
        ['2025WI', 'CS 142'], ['2025WI', 'MATH 152'],
        ['2025SP', 'ENGL 101'], ['2025SP', 'COMM 110'],
        ['2025FA', 'PHYS 121'], ['2025FA', 'PSYC 100'],
        ['2026WI', 'PHYS 122'], ['2026WI', 'SOC 101', 1.7],
        ['2026SP', 'HIST 120'],
      ],
    },
    ngAdmit: 'NG:2026-FA',
    target: 15,
  },
  {
    key: 'lena',
    given: 'Lena',
    family: 'Fischer',
    birthYear: 2006,
    ngId: 'N00791802',
    load: 'FT',
    typical: [17, 18],
    situation: 'Wants to graduate early; takes summer courses',
    demoOrder: 8,
    ngAdmit: 'NG:2024-FA',
    target: 17,
    summerTarget: 6,
  },
  {
    key: 'chris',
    given: 'Chris',
    family: 'Alvarez',
    birthYear: 2004,
    ngId: 'N00700461',
    load: 'FT',
    typical: [15, 15],
    situation: 'Switched into CS from Business this fall',
    demoOrder: 9,
    ngAdmit: 'NG:2024-FA',
    target: 15,
    priorProgram: 'BSBA',
    programChangeTerm: '202608',
    ngHistory: {
      'NG:2024-FA': ['BUS-1010', 'ENG-1010', 'MTH-1410', 'PSY-1010', 'GEN-1100'],
      'NG:2025-SP': ['ACC-2010', 'ENG-1020', 'MTH-1510', 'ECO-2010', 'COM-1100'],
      'NG:2025-FA': ['MKT-2100', 'BUS-2300', 'ECO-2020', 'HIS-1200', 'BIO-1100'],
      'NG:2026-SP': ['BUS-2500', 'CS-1010', 'ART-1000', 'GEO-1000', 'PHI-1010'],
    },
    planTermLimit: 3,
    expectedIssues: ['incomplete'],
  },
  {
    key: 'taylor',
    given: 'Taylor',
    family: 'Brooks',
    birthYear: 2005,
    ngId: 'N00791266',
    load: 'FT',
    typical: [18, 18],
    situation: 'Full-time with a heavy load near the credit cap',
    demoOrder: 10,
    ngAdmit: 'NG:2024-FA',
    target: 18,
    overloadTerm: 'NG:2027-SP',
    expectedIssues: ['over_max'],
  },
];
