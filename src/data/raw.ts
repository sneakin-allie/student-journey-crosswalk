// Bundles the raw seed files (data/) for the app and scripts. All data is synthetic.
import type { RawData } from '../lib/unify';
import rbInstitution from '../../data/riverbend/institution.json';
import rbCourses from '../../data/riverbend/courses.json';
import rbStudents from '../../data/riverbend/students.json';
import rbTranscript from '../../data/riverbend/transcript.json';
import ngInstitution from '../../data/northgate/institution.json';
import ngCourses from '../../data/northgate/courses.json';
import ngPrograms from '../../data/northgate/programs.json';
import ngStudents from '../../data/northgate/students.json';
import ngEnrollments from '../../data/northgate/enrollments.json';
import ngPlans from '../../data/northgate/plans.json';
import equivalencyKey from '../../data/equivalency-key.json';
import schemaMappings from '../../data/schema-mappings.json';
import personas from '../../data/demo-personas.json';

export const RAW_DATA = {
  riverbend: {
    institution: rbInstitution,
    courses: rbCourses,
    students: rbStudents,
    transcript: rbTranscript,
  },
  northgate: {
    institution: ngInstitution,
    courses: ngCourses,
    programs: ngPrograms,
    students: ngStudents,
    enrollments: ngEnrollments,
    plans: ngPlans,
  },
  equivalencyKey,
  schemaMappings,
  personas,
} as unknown as RawData;
