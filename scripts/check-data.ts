// Validates the seed data end to end: raw → unify → plan engine.
// Fails (exit 1) if Maya's demo numbers drift or a plan has unexpected issues.
// Usage: npm run check:data
import { DATA } from '../src/data/index';
import { evaluatePlan, moveCourse } from '../src/lib/planEngine';
import { STUDENTS } from './seed/students';

let failures = 0;
function expect(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`  ${ok ? '✓' : '✗'} ${label}: ${JSON.stringify(actual)}${ok ? '' : ` (expected ${JSON.stringify(expected)})`}`);
}

console.log(`Unified: ${DATA.students.length} students, ${DATA.courses.length} courses, ${DATA.terms.length} terms\n`);

// ---- Every student ---------------------------------------------------------------
console.log('Student'.padEnd(16), 'Finish'.padEnd(12), 'Total'.padStart(7), ' Xfer'.padStart(7), ' Terms', ' Avg', ' Max', ' Issues');
for (const s of DATA.students) {
  const plan = s.plans[0];
  const ev = evaluatePlan(DATA, s, plan);
  const spec = STUDENTS.find((x) => `${x.given} ${x.family}` === s.displayName)!;
  const kinds = [...new Set(ev.issues.map((i) => i.kind))].sort();
  const expected = [...(spec.expectedIssues ?? [])].sort();
  const ok = JSON.stringify(kinds) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(
    s.displayName.padEnd(16),
    ev.metrics.finishLabel.padEnd(12),
    ev.totalCredits.toFixed(2).padStart(7),
    ev.transferCredits.toFixed(2).padStart(7),
    String(ev.metrics.termsRemaining).padStart(6),
    String(ev.metrics.avgCreditsPerTerm).padStart(4),
    String(ev.metrics.heaviest.credits).padStart(4),
    ok ? (kinds.length ? ` ${kinds.join(', ')} (expected)` : ' none') : ` ✗ ${kinds.join(', ')} (expected ${expected.join(', ') || 'none'})`,
  );
  if (!ok) ev.issues.forEach((i) => console.log('      -', i.message));
}

// ---- Maya: the demo story numbers (data-schema.md §5) -------------------------------
console.log('\nMaya Reyes — demo story checks');
const maya = DATA.students.find((s) => s.id === 'stu_maya_reyes')!;
const mappings = maya.transferMappings;
expect('Riverbend identity confidence', maya.identities.find((i) => i.institution === 'RB')?.matchConfidence, 0.98);
expect('Transfer courses', mappings.length, 20);
expect('Quarter credits', mappings.reduce((s, m) => s + m.creditsQtr, 0), 96);
expect('Needs review (< 0.70)', mappings.filter((m) => m.confidence < 0.7).map((m) => m.fromCourseId), ['RB:CS-160']);
expect('Credit shortfall flags', mappings.filter((m) => m.flags.includes('credit_shortfall')).map((m) => m.fromCourseId), ['RB:MATH-151']);
expect('CS-1500 waived', maya.waivedCourseIds, ['NG:CS-1500']);

const original = evaluatePlan(DATA, maya, maya.plans[0]);
expect('Transfer credits (sem)', original.transferCredits, 64);
expect('In progress', original.inProgressCredits, 9);
expect('Planned', original.plannedCredits, 47);
expect('Total', original.totalCredits, 120);
expect('Original finish', original.metrics.finishLabel, 'Spring 2029');
expect('Original terms / avg / heaviest / summers', [
  original.metrics.termsRemaining,
  original.metrics.avgCreditsPerTerm,
  original.metrics.heaviest.credits,
  original.metrics.summersUsed,
], [5, 9.4, 10, 0]);
expect('Original loads', original.terms.map((t) => `${t.label}: ${t.credits} ${t.load}`), [
  'Spring 2027: 10 Normal for you',
  'Summer 2027: 0 Off · optional',
  'Fall 2027: 10 Normal for you',
  'Spring 2028: 9 Normal for you',
  'Summer 2028: 0 Off · optional',
  'Fall 2028: 9 Normal for you',
  'Spring 2029: 9 Normal for you',
]);

let fast = maya.plans[0];
fast = moveCourse(fast, 'NG:STAT-3000', 'NG:2027-SU');
fast = moveCourse(fast, 'NG:CS-4150', 'NG:2028-SU');
fast = moveCourse(fast, 'NG:CS-4900', 'NG:2028-FA');
const faster = evaluatePlan(DATA, maya, fast);
expect('Finish by Fall 2028', faster.metrics.finishLabel, 'Fall 2028');
expect('Fast terms / avg / heaviest / summers', [
  faster.metrics.termsRemaining,
  faster.metrics.avgCreditsPerTerm,
  faster.metrics.heaviest.credits,
  faster.metrics.summersUsed,
], [6, 7.83, 12, 2]);
expect('Fall 2028 load', faster.terms.find((t) => t.label === 'Fall 2028')?.load, 'Heavy');
expect('Fast plan issues', faster.issues.map((i) => i.kind), []);

const bad = evaluatePlan(DATA, maya, moveCourse(maya.plans[0], 'NG:CS-3100', 'NG:2027-SP'));
expect('Prereq check catches Algorithms too early', bad.issues.map((i) => i.kind), ['prereq_order']);

console.log(failures ? `\n✗ ${failures} check(s) failed` : '\n✓ All data checks passed');
process.exit(failures ? 1 : 0);
