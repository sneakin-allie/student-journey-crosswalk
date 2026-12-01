// Raw → unified records, applying rules M1–M10 (plan/data-schema.md §3).
import { MIN_TRANSFER_POINTS, gradeFromLetter, gradeFromPoints, qtrToSem, round2, titleCase } from './credits';
import type {
  DemoPersona,
  EquivalencyKey,
  NGCourse,
  NGEnrollment,
  NGInstitution,
  NGPlan,
  NGProgram,
  NGStudent,
  RBCourse,
  RBInstitution,
  RBStudent,
  RBTranscriptRow,
} from './raw';
import {
  isSummer,
  ngTermIdFromCode,
  ngTermRange,
  orderOfTermId,
  parseRBTermCode,
  parseTermId,
  termId,
  termLabel,
  termOrder,
} from './terms';
import type {
  Course,
  CourseRecord,
  DegreePlan,
  GenEdArea,
  Institution,
  Program,
  RequirementGroup,
  RequirementTag,
  SchemaMappingRule,
  Season,
  Student,
  StudentIdentity,
  Term,
  TransferMapping,
  UnifiedData,
} from './types';

export interface RawData {
  riverbend: {
    institution: RBInstitution;
    courses: RBCourse[];
    students: RBStudent[];
    transcript: RBTranscriptRow[];
  };
  northgate: {
    institution: NGInstitution;
    courses: NGCourse[];
    programs: NGProgram[];
    students: NGStudent[];
    enrollments: NGEnrollment[];
    plans: NGPlan[];
  };
  equivalencyKey: EquivalencyKey;
  schemaMappings: SchemaMappingRule[];
  personas: DemoPersona[];
}

// ---- Small helpers ---------------------------------------------------------------
const rbCourseId = (subj: string, num: string) => `RB:${subj}-${num}`; // M4
const rbCode = (subj: string, num: string) => `${subj} ${num}`;
const ngId = (courseId: string) => `NG:${courseId}`;

const RB_OFFER: Record<string, Season> = { F: 'FA', W: 'WI', S: 'SP', U: 'SU' }; // M8
const NG_OFFER: Record<string, Season> = { FALL: 'FA', SPRING: 'SP', SUMMER: 'SU' };

const AREA: Record<string, GenEdArea> = {
  WRITING: 'writing',
  ORAL: 'oral',
  HUMANITIES: 'humanities',
  SOCIAL: 'social',
  LAB: 'lab',
};

/** M7: pull "SUBJ NUM" references out of Riverbend free text. */
export function parseRBPrereqs(text: string): { ids: string[]; minGrade?: string } {
  const ids = [...text.matchAll(/\b([A-Z]{2,4})\s(\d{3})\b/g)].map((m) => rbCourseId(m[1], m[2]));
  const min = /with\s+([A-D][+-]?)\s+or better/i.exec(text)?.[1];
  return { ids, minGrade: min };
}

function ngTags(c: NGCourse): { tags: RequirementTag[]; area?: GenEdArea } {
  const tags: RequirementTag[] = [];
  let area: GenEdArea | undefined;
  for (const a of c.attributes) {
    if (a === 'CS_CORE') tags.push('CS_CORE');
    else if (a === 'MATH_REQ') tags.push('MATH');
    else if (a === 'CS_ELECTIVE') tags.push('CS_ELECTIVE');
    else if (a === 'FREE_ELECTIVE') tags.push('FREE_ELECTIVE');
    else if (a.startsWith('GEN_ED:')) {
      tags.push('GEN_ED');
      area = AREA[a.split(':')[1]];
    }
  }
  return { tags, area };
}

const courseLevel = (num: string, inst: 'RB' | 'NG') =>
  inst === 'RB' ? Math.floor(Number(num) / 100) * 1000 : Math.floor(Number(num) / 1000) * 1000;

// ---- Main -----------------------------------------------------------------------------
export function unify(raw: RawData): UnifiedData {
  const { riverbend: rb, northgate: ng } = raw;

  const institutions: Institution[] = [
    {
      id: 'RB',
      name: titleCase(rb.institution.INST_NM),
      shortName: 'Riverbend CC',
      calendar: 'quarter',
      creditUnit: 'quarter',
      maxCreditsPerTerm: 20,
    },
    {
      id: 'NG',
      name: ng.institution.name,
      shortName: 'Northgate State',
      calendar: 'semester',
      creditUnit: 'semester',
      maxCreditsPerTerm: ng.institution.maxCreditsPerTerm,
    },
  ];
  const currentTermId = ngTermIdFromCode(ng.institution.currentTerm);

  // ---- Courses (M4, M5, M7, M8) ----
  const courses: Course[] = [];
  for (const c of rb.courses) {
    const pre = parseRBPrereqs(c.PREREQ_TXT);
    courses.push({
      id: rbCourseId(c.CRS_SUBJ, c.CRS_NUM),
      institution: 'RB',
      code: rbCode(c.CRS_SUBJ, c.CRS_NUM),
      title: titleCase(c.CRS_TITLE),
      credits: c.QTR_HRS,
      creditsSem: qtrToSem(c.QTR_HRS),
      level: courseLevel(c.CRS_NUM, 'RB'),
      prereqs: pre.ids,
      prereqMinGrade: pre.minGrade,
      seasonsOffered: c.OFFERED.split(',').map((s) => RB_OFFER[s.trim()]),
      requirementTags: [],
      source: { institution: 'RB', file: 'riverbend/courses.json', rawId: rbCode(c.CRS_SUBJ, c.CRS_NUM) },
    });
  }
  for (const c of ng.courses) {
    const { tags, area } = ngTags(c);
    courses.push({
      id: ngId(c.courseId),
      institution: 'NG',
      code: c.courseId,
      title: c.title,
      credits: c.semesterHours,
      creditsSem: c.semesterHours,
      level: courseLevel(c.courseId.split('-')[1], 'NG'),
      prereqs: c.prerequisites.map(ngId),
      seasonsOffered: c.termsOffered.map((s) => NG_OFFER[s]),
      requirementTags: tags,
      genEdArea: area,
      source: { institution: 'NG', file: 'northgate/courses.json', rawId: c.courseId },
    });
  }
  const courseById = new Map(courses.map((c) => [c.id, c]));

  // ---- Terms (M2) ----
  const terms = new Map<string, Term>();
  const addTerm = (inst: 'RB' | 'NG', year: number, season: Season, file: string, rawId: string) => {
    const id = termId(inst, year, season);
    if (!terms.has(id))
      terms.set(id, {
        id,
        institution: inst,
        season,
        year,
        order: termOrder(year, season),
        label: termLabel(year, season),
        isSummer: season === 'SU',
        source: { institution: inst, file, rawId },
      });
    return id;
  };
  for (const r of rb.transcript) {
    const { year, season } = parseRBTermCode(r.TERM_CD);
    addTerm('RB', year, season, 'riverbend/transcript.json', r.TERM_CD);
  }
  // Northgate: a continuous range covering every enrollment and plan, plus 3 years of runway.
  const ngCodes = [
    ...ng.enrollments.map((e) => e.termCode),
    ...ng.plans.flatMap((p) => p.terms.map((t) => t.termCode)),
    ...ng.students.map((s) => s.admitTerm),
  ];
  const ngIds = ngCodes.map(ngTermIdFromCode).sort((a, b) => orderOfTermId(a) - orderOfTermId(b));
  const lastYear = parseTermId(ngIds[ngIds.length - 1]).year + 3;
  for (const id of ngTermRange(ngIds[0], termId('NG', lastYear, 'FA'))) {
    const { year, season } = parseTermId(id);
    addTerm('NG', year, season, 'northgate/institution.json', id);
  }

  // ---- Program ----
  const programs: Program[] = ng.programs.map((p) => ({
    id: ngId(p.programCode),
    institution: 'NG',
    name: p.name,
    totalCredits: p.totalHours,
    groups: p.requirements.map((r): RequirementGroup => {
      if (r.type === 'ALL') {
        const ids = r.courses.map(ngId);
        return {
          id: r.groupId,
          label: r.label,
          minCredits: ids.reduce((s, id) => s + (courseById.get(id)?.credits ?? 0), 0),
          rule: { type: 'all_of', courseIds: ids },
        };
      }
      if (r.type === 'HOURS')
        return {
          id: r.groupId,
          label: r.label,
          minCredits: r.minHours,
          rule: { type: 'credits_from', minCredits: r.minHours, tag: 'CS_ELECTIVE', minLevel: r.minLevel },
        };
      const minByArea = Object.fromEntries(
        Object.entries(r.areas).map(([k, v]) => [AREA[k], v]),
      ) as Record<GenEdArea, number>;
      return {
        id: r.groupId,
        label: r.label,
        minCredits: Object.values(minByArea).reduce((s, n) => s + n, 0),
        rule: { type: 'gen_ed_areas', minByArea },
      };
    }),
    waivers: p.waivers.map((w) => ({ courseId: ngId(w.courseId), whenCourseId: ngId(w.whenTransferOf), note: w.note })),
  }));
  const waivers = ng.programs.flatMap((p) => p.waivers);

  // ---- Students (M1, M6, M9, M10) ----
  const personaBy = new Map(raw.personas.map((p) => [p.studentNumber, p]));
  const rbByLink = new Map(rb.students.map((s) => [`${s.LAST_NM.toLowerCase()}|${s.BIRTH_YR}`, s]));
  const keyByFrom = new Map(raw.equivalencyKey.entries.map((e) => [e.from, e]));

  const students: Student[] = ng.students.map((s) => {
    const key = `stu_${s.name.given}_${s.name.family}`.toLowerCase();
    const identities: StudentIdentity[] = [{ institution: 'NG', localId: s.studentNumber, matchConfidence: 1 }];
    const records: CourseRecord[] = [];
    const transferMappings: TransferMapping[] = [];

    // M1: record linkage on family name + birth year; first-name mismatch (nickname) lowers confidence.
    const rbStu = rbByLink.get(`${s.name.family.toLowerCase()}|${s.birthYear}`);
    if (rbStu) {
      const firstMatch = rbStu.FIRST_NM.toLowerCase() === s.name.given.toLowerCase();
      const nickname = !firstMatch && rbStu.FIRST_NM.toLowerCase().startsWith(s.name.given.toLowerCase());
      identities.push({
        institution: 'RB',
        localId: rbStu.STU_ID,
        matchConfidence: firstMatch ? 0.98 : nickname ? 0.86 : 0.6,
      });

      const rows = rb.transcript.filter((r) => r.STU_ID === rbStu.STU_ID);
      for (const r of rows) {
        const { year, season } = parseRBTermCode(r.TERM_CD);
        records.push({
          courseId: rbCourseId(r.CRS_SUBJ, r.CRS_NUM),
          termId: termId('RB', year, season),
          status: 'completed',
          grade: gradeFromPoints(r.GRD_PTS),
          source: { institution: 'RB', file: 'riverbend/transcript.json', rawId: `${r.STU_ID}|${r.TERM_CD}|${r.CRS_SUBJ}|${r.CRS_NUM}` },
        });
      }
      transferMappings.push(...mapTransfers(rows, raw.equivalencyKey, keyByFrom, courseById));
    }

    for (const e of ng.enrollments.filter((x) => x.studentNumber === s.studentNumber)) {
      records.push({
        courseId: ngId(e.courseId),
        termId: ngTermIdFromCode(e.termCode),
        status: e.status === 'COMPLETED' ? 'completed' : e.status === 'ENROLLED' ? 'in_progress' : 'withdrawn',
        grade: e.grade && e.grade !== 'W' ? gradeFromLetter(e.grade) : null,
        source: { institution: 'NG', file: 'northgate/enrollments.json', rawId: `${e.studentNumber}|${e.termCode}|${e.courseId}` },
      });
    }

    const transferredTo = new Set(transferMappings.filter((m) => m.toCourseId).map((m) => m.toCourseId!));
    const waivedCourseIds = waivers.filter((w) => transferredTo.has(ngId(w.whenTransferOf))).map((w) => ngId(w.courseId));

    const plans: DegreePlan[] = ng.plans
      .filter((p) => p.studentNumber === s.studentNumber)
      .map((p) => toDegreePlan(p, key, currentTermId));

    const persona = personaBy.get(s.studentNumber);
    return {
      id: key,
      displayName: `${s.name.given} ${s.name.family}`,
      programId: ngId(s.program),
      load: s.loadStatus === 'PART_TIME' ? 'part_time' : 'full_time', // M9
      typicalCreditsPerTerm: persona?.typicalCreditsPerTerm ?? [15, 15],
      waivedCourseIds,
      identities,
      records,
      transferMappings,
      plans,
      situation: persona?.situation ?? '',
    };
  });
  const order = new Map(raw.personas.map((p) => [p.studentNumber, p.demoOrder]));
  students.sort(
    (a, b) =>
      (order.get(a.identities[0].localId) ?? 99) - (order.get(b.identities[0].localId) ?? 99),
  );

  return {
    institutions,
    terms: [...terms.values()].sort((a, b) => a.order - b.order),
    courses,
    programs,
    students,
    schemaMappings: raw.schemaMappings,
    currentTermId,
  };
}

/** M10: course equivalency from the curated answer key (simulated AI). */
function mapTransfers(
  rows: RBTranscriptRow[],
  key: EquivalencyKey,
  keyByFrom: Map<string, EquivalencyKey['entries'][number]>,
  courseById: Map<string, Course>,
): TransferMapping[] {
  const out: TransferMapping[] = [];
  const passed = new Set(rows.filter((r) => r.GRD_PTS >= MIN_TRANSFER_POINTS).map((r) => rbCode(r.CRS_SUBJ, r.CRS_NUM)));
  const handled = new Set<string>();

  for (const seq of key.sequences) {
    const taken = seq.from.filter((f) => passed.has(f));
    if (!taken.length) continue;
    taken.forEach((f) => handled.add(f));
    const complete = taken.length === seq.from.length;
    for (const [i, f] of taken.entries()) {
      const from = courseById.get(rbCourseId(...(f.split(' ') as [string, string])))!;
      const to = complete ? seq.to[Math.min(i, seq.to.length - 1)] : null;
      out.push({
        id: `map_${from.id}`,
        fromCourseId: from.id,
        toCourseId: to ? ngId(to) : null,
        creditsQtr: from.credits,
        creditsAwardedSem: from.creditsSem,
        satisfies: complete ? 'GEN_ED' : 'FREE_ELECTIVE',
        genEdArea: complete ? 'lab' : undefined,
        confidence: complete ? seq.confidence : seq.partialConfidence,
        rationale: complete ? seq.rationale : seq.partialRationale,
        status: 'suggested',
        flags: complete ? [] : ['partial_sequence'],
      });
    }
  }

  for (const r of rows) {
    const code = rbCode(r.CRS_SUBJ, r.CRS_NUM);
    if (handled.has(code)) continue;
    const from = courseById.get(rbCourseId(r.CRS_SUBJ, r.CRS_NUM))!;
    const e = keyByFrom.get(code);
    const belowMin = r.GRD_PTS < MIN_TRANSFER_POINTS;
    const to = e?.to ? courseById.get(ngId(e.to)) : undefined;
    const flags: TransferMapping['flags'] = [...(e?.flags ?? [])];
    if (belowMin) flags.push('below_min_grade');
    // Shortfall matters only when a specific required course is met with fewer credits;
    // gen-ed and elective requirements already count by credits.
    const specificRequirement = e?.satisfies === 'CS_CORE' || e?.satisfies === 'MATH';
    if (to && specificRequirement && from.creditsSem < to.credits - 0.005) flags.push('credit_shortfall');
    out.push({
      id: `map_${from.id}`,
      fromCourseId: from.id,
      toCourseId: to ? to.id : null,
      creditsQtr: from.credits,
      creditsAwardedSem: belowMin ? 0 : from.creditsSem,
      satisfies: e?.satisfies ?? 'FREE_ELECTIVE',
      genEdArea: to?.genEdArea,
      confidence: e?.confidence ?? fallbackConfidence(from, [...courseById.values()]),
      rationale: belowMin
        ? `Grade ${gradeFromPoints(r.GRD_PTS).letter} is below the C needed for transfer credit.`
        : e?.rationale ?? 'No answer-key match; scored on title, subject and credits.',
      status: belowMin ? 'rejected' : 'suggested',
      flags,
    });
  }
  return out;
}

/** M10 fallback: title keyword overlap (50%), subject (25%), credit closeness (25%). */
export function fallbackConfidence(from: Course, all: Course[]): number {
  const words = (t: string) => new Set(t.toLowerCase().split(/\W+/).filter((w) => w.length > 2));
  const fw = words(from.title);
  let best = 0;
  for (const c of all) {
    if (c.institution !== 'NG') continue;
    const cw = words(c.title);
    const overlap = [...fw].filter((w) => cw.has(w)).length / Math.max(1, Math.max(fw.size, cw.size));
    const subject = from.code.slice(0, 2).toLowerCase() === c.code.slice(0, 2).toLowerCase() ? 1 : 0;
    const credit = 1 - Math.min(1, Math.abs(from.creditsSem - c.credits) / 3);
    best = Math.max(best, 0.5 * overlap + 0.25 * subject + 0.25 * credit);
  }
  return round2(best);
}

/** Northgate raw plan → DegreePlan, filling in empty terms (incl. summers) between first and last. */
function toDegreePlan(p: NGPlan, studentId: string, currentTermId: string): DegreePlan {
  const byTerm = new Map(p.terms.map((t) => [ngTermIdFromCode(t.termCode), t.courseIds.map(ngId)]));
  const ids = [...byTerm.keys()].sort((a, b) => orderOfTermId(a) - orderOfTermId(b));
  const first = ids.length ? ids[0] : currentTermId;
  const last = ids.length ? ids[ids.length - 1] : currentTermId;
  const range = ngTermRange(first, last);
  return {
    id: p.planId,
    studentId,
    name: 'Original plan',
    isOriginal: true,
    terms: range.map((t) => ({ termId: t, courseIds: byTerm.get(t) ?? [] })),
    unscheduled: p.unplaced.map(ngId),
    offTermIds: [],
    createdAt: p.createdOn,
    updatedAt: p.createdOn,
  };
}

export { isSummer };
