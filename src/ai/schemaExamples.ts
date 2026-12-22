// Data Crosswalk screen data: rules M1–M10, each filled in with this student's own raw records,
// so the screen can show "your record looked like this, and became this".
import { RAW_DATA } from '../data/raw';
import { gradeFromLetter, gradeFromPoints, qtrToSem, titleCase } from '../lib/credits';
import { labelOfTermId, ngTermIdFromCode, parseRBTermCode, termLabel } from '../lib/terms';
import type { Student, UnifiedData } from '../lib/types';
import { parseRBPrereqs } from '../lib/unify';
import type { SchemaExample } from './types';

const SEASON_WORD = { FA: 'Fall', WI: 'Winter', SP: 'Spring', SU: 'Summer' } as const;

export function schemaExamplesFor(data: UnifiedData, student: Student): SchemaExample[] {
  const rbId = student.identities.find((i) => i.institution === 'RB');
  const ngId = student.identities.find((i) => i.institution === 'NG')!;
  const rbRows = rbId ? RAW_DATA.riverbend.transcript.filter((r) => r.STU_ID === rbId.localId) : [];
  const rbStudent = rbId ? RAW_DATA.riverbend.students.find((s) => s.STU_ID === rbId.localId) : undefined;
  const ngStudent = RAW_DATA.northgate.students.find((s) => s.studentNumber === ngId.localId)!;
  const ngRows = RAW_DATA.northgate.enrollments.filter((e) => e.studentNumber === ngId.localId);
  const rbCourse = (subj: string, num: string) =>
    RAW_DATA.riverbend.courses.find((c) => c.CRS_SUBJ === subj && c.CRS_NUM === num)!;
  const code = (id: string) => data.courses.find((c) => c.id === id)?.code ?? id;
  const first = rbRows[0];
  const firstCourse = first ? rbCourse(first.CRS_SUBJ, first.CRS_NUM) : undefined;
  const withPrereq = rbRows.map((r) => rbCourse(r.CRS_SUBJ, r.CRS_NUM)).find((c) => c.PREREQ_TXT);
  const firstNg = ngRows[0];
  const ngCourse = firstNg ? RAW_DATA.northgate.courses.find((c) => c.courseId === firstNg.courseId) : undefined;
  const graded = ngRows.find((e) => e.grade && e.grade !== 'W');
  const mapping = student.transferMappings[0];
  const pct = (n: number) => `${Math.round(n * 100)}%`;

  const example = (id: string): SchemaExample['studentExample'] => {
    switch (id) {
      case 'M1':
        return rbId && rbStudent
          ? {
              from: `${rbId.localId} · ${rbStudent.FIRST_NM} ${rbStudent.LAST_NM} · ${rbStudent.BIRTH_YR}  +  ${ngId.localId} · ${ngStudent.name.given} ${ngStudent.name.family}`,
              to: `${student.id} (${pct(rbId.matchConfidence)} match)`,
            }
          : { from: `${ngId.localId} (Northgate only)`, to: student.id };
      case 'M2':
        if (first) {
          const t = parseRBTermCode(first.TERM_CD);
          return { from: first.TERM_CD, to: termLabel(t.year, t.season) };
        }
        return firstNg ? { from: firstNg.termCode, to: labelOfTermId(ngTermIdFromCode(firstNg.termCode)) } : null;
      case 'M3':
        return firstCourse
          ? { from: `QTR_HRS ${firstCourse.QTR_HRS}`, to: `${qtrToSem(firstCourse.QTR_HRS)} semester credits` }
          : ngCourse
            ? { from: `semesterHours ${ngCourse.semesterHours}`, to: `${ngCourse.semesterHours} semester credits (already semesters)` }
            : null;
      case 'M4':
        return firstCourse
          ? { from: `CRS_SUBJ "${firstCourse.CRS_SUBJ}", CRS_NUM "${firstCourse.CRS_NUM}"`, to: `${firstCourse.CRS_SUBJ} ${firstCourse.CRS_NUM}` }
          : ngCourse
            ? { from: `courseId "${ngCourse.courseId}"`, to: ngCourse.courseId }
            : null;
      case 'M5':
        return firstCourse ? { from: firstCourse.CRS_TITLE, to: titleCase(firstCourse.CRS_TITLE) } : null;
      case 'M6':
        if (first) return { from: `GRD_PTS ${first.GRD_PTS}`, to: gradeFromPoints(first.GRD_PTS).letter };
        return graded?.grade ? { from: `grade "${graded.grade}"`, to: `${gradeFromLetter(graded.grade)?.points.toFixed(1)} points` } : null;
      case 'M7': {
        if (!withPrereq) return null;
        const parsed = parseRBPrereqs(withPrereq.PREREQ_TXT);
        return {
          from: `"${withPrereq.PREREQ_TXT}"`,
          to: `${parsed.ids.map(code).join(', ') || 'none'}${parsed.minGrade ? `, minimum ${parsed.minGrade}` : ''}`,
        };
      }
      case 'M8':
        return firstCourse
          ? {
              from: `OFFERED "${firstCourse.OFFERED}"`,
              to: firstCourse.OFFERED.split(',').map((s) => SEASON_WORD[({ F: 'FA', W: 'WI', S: 'SP', U: 'SU' } as const)[s.trim() as 'F']]).join(', '),
            }
          : ngCourse
            ? { from: `termsOffered ${JSON.stringify(ngCourse.termsOffered)}`, to: ngCourse.termsOffered.map((s) => s[0] + s.slice(1).toLowerCase()).join(', ') }
            : null;
      case 'M9':
        return rbStudent
          ? { from: `ENRL_STATUS "${rbStudent.ENRL_STATUS}"  ·  loadStatus "${ngStudent.loadStatus}"`, to: student.load.replace('_', '-') }
          : { from: `loadStatus "${ngStudent.loadStatus}"`, to: student.load.replace('_', '-') };
      case 'M10':
        return mapping
          ? {
              from: code(mapping.fromCourseId),
              to: `${mapping.toCourseId ? code(mapping.toCourseId) : 'Elective credit'} (${pct(mapping.confidence)})`,
            }
          : null;
      default:
        return null;
    }
  };

  return data.schemaMappings.map((rule) => ({ ...rule, studentExample: example(rule.id) }));
}
