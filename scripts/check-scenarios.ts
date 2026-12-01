// Phase 2 checks: plan actions, browser saving and the store, against the demo stories.
// Usage: npm run check:scenarios
import { DATA } from '../src/data/index';
import { evaluatePlan } from '../src/lib/planEngine';
import {
  comparePlans,
  earliestFinish,
  fillSummer,
  finishBy,
  lighterTerm,
  moveCourseTo,
  takeTermOff,
  type ScenarioResult,
} from '../src/lib/scenarios';
import { switchToMemoryStorage } from '../src/lib/storage';
import type { Student } from '../src/lib/types';

switchToMemoryStorage(); // before the store loads anything
const { crosswalkStore } = await import('../src/state/store');

let failures = 0;
function expect(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`  ${ok ? '✓' : '✗'} ${label}: ${JSON.stringify(actual)}${ok ? '' : ` (expected ${JSON.stringify(expected)})`}`);
}
const student = (id: string) => DATA.students.find((s) => s.id === id)!;
const moves = (r: ScenarioResult) => r.moves.map((m) => `${m.courseId.slice(3)}→${m.to === 'unscheduled' ? 'unscheduled' : m.to.slice(3)}`);
const finish = (s: Student, r: ScenarioResult) => evaluatePlan(DATA, s, r.plan).metrics.finishLabel;
const issues = (s: Student, r: ScenarioResult) => evaluatePlan(DATA, s, r.plan).issues.map((i) => i.kind);

const maya = student('stu_maya_reyes');
const dev = student('stu_dev_patel');
const taylor = student('stu_taylor_brooks');
const chris = student('stu_chris_alvarez');

console.log('Finish by');
const fast = finishBy(DATA, maya, maya.plans[0], 'NG:2028-FA');
expect('Maya → Fall 2028 moves (demo story)', moves(fast), ['STAT-3000→2027-SU', 'CS-4150→2028-SU', 'CS-4900→2028-FA']);
expect('Maya → Fall 2028 finish', finish(maya, fast), 'Fall 2028');
expect('Maya → Fall 2028 is one term sooner', comparePlans(DATA, maya, maya.plans[0], fast.plan).finishTermsDelta, -1);
const tooSoon = finishBy(DATA, maya, maya.plans[0], 'NG:2028-SP');
expect('Maya → Spring 2028 is refused, plan unchanged', [tooSoon.ok, tooSoon.moves.length], [false, 0]);
expect('…and suggests the earliest possible term', tooSoon.summary, 'The earliest you could finish is Fall 2028.');
expect('Earliest finish for Maya', earliestFinish(DATA, maya, maya.plans[0]), 'NG:2028-FA');
const chrisFix = finishBy(DATA, chris, chris.plans[0], 'NG:2028-FA');
expect('Chris → Fall 2028 places his unscheduled courses', [finish(chris, chrisFix), chrisFix.plan.unscheduled.length], ['Fall 2028', 0]);

console.log('\nUse summer');
const devSummer = fillSummer(DATA, dev, dev.plans[0]);
expect('Dev: Machine Learning + Music move to Summer 2027', moves(devSummer), ['CS-4150→2027-SU', 'MUS-1000→2027-SU']);
expect('Dev finishes a term sooner', finish(dev, devSummer), 'Fall 2027');

console.log('\nLighter term');
const taylorFix = lighterTerm(DATA, taylor, taylor.plans[0], 'NG:2027-SP');
expect('Taylor: Spring 2027 drops under the max, no issues', issues(taylor, taylorFix), []);
const mayaLight = lighterTerm(DATA, maya, maya.plans[0], 'NG:2027-FA');
expect('Maya: lighter Fall 2027 costs one term', finish(maya, mayaLight), 'Fall 2029');
expect('…without breaking anything', issues(maya, mayaLight), []);

console.log('\nTake a term off');
const off = takeTermOff(DATA, maya, maya.plans[0], 'NG:2028-SP');
expect('Maya: Spring 2028 off costs one term', finish(maya, off), 'Fall 2029');
expect('…the term is marked off and empty', [off.plan.offTermIds, off.plan.terms.find((t) => t.termId === 'NG:2028-SP')?.courseIds], [['NG:2028-SP'], []]);
expect('…and nothing breaks', issues(maya, off), []);

console.log('\nMove by hand');
const early = moveCourseTo(DATA, maya, maya.plans[0], 'NG:CS-3100', 'NG:2027-SP');
expect('Algorithms too early is allowed but flagged', issues(maya, early), ['prereq_order']);

console.log('\nStore, undo and saving');
const st = crosswalkStore.getState();
st.selectStudent('stu_maya_reyes');
crosswalkStore.getState().run({ kind: 'finishBy', termId: 'NG:2028-FA' });
expect('Store applies the action', evaluatePlan(DATA, maya, crosswalkStore.getState().working).metrics.finishLabel, 'Fall 2028');
const saved = crosswalkStore.getState().saveAs('Finish by Fall 2028');
expect('Saved scenario is listed', crosswalkStore.getState().scenarios.map((s) => s.name), ['Finish by Fall 2028']);
crosswalkStore.getState().undo();
expect('Undo goes back to the original', crosswalkStore.getState().working === crosswalkStore.getState().original, true);
crosswalkStore.getState().selectStudent('stu_dev_patel');
crosswalkStore.getState().selectStudent('stu_maya_reyes');
expect('Scenario survives switching students', crosswalkStore.getState().scenarios.map((s) => s.id), [saved.id]);
crosswalkStore.getState().openScenario(saved.id);
expect('Opening it restores the plan', evaluatePlan(DATA, maya, crosswalkStore.getState().working).metrics.finishLabel, 'Fall 2028');

console.log('\nCourse-match decisions');
crosswalkStore.getState().decideMapping('map_RB:CS-160', { status: 'rejected' });
const rejected = crosswalkStore.getState().student;
const ev = evaluatePlan(DATA, rejected, rejected.plans[0]);
expect('Rejecting CS 160 drops 2.67 credits', ev.totalCredits, 117.33);
expect('…so the original plan no longer finishes', ev.metrics.finishLabel, 'Not yet');
const noFix = finishBy(DATA, rejected, rejected.plans[0], 'NG:2029-SP');
expect('Finish by says moving can’t fix a credit gap', [noFix.ok, noFix.reason], [false, "Moving courses can't finish this plan: it's 2.67 credits short of 120. Add an elective to any term."]);
crosswalkStore.getState().decideMapping('map_RB:CS-142', { status: 'rejected' });
expect('Rejecting CS 142 removes the CS-1500 waiver', evaluatePlan(DATA, crosswalkStore.getState().student, rejected.plans[0]).groups.find((g) => g.groupId === 'CS_CORE')?.missing.includes('NG:CS-1500'), true);
crosswalkStore.getState().decideMapping('map_RB:CS-142', null);
crosswalkStore.getState().decideMapping('map_RB:CS-160', { status: 'accepted' });
expect('Accepting it restores 120', evaluatePlan(DATA, crosswalkStore.getState().student, rejected.plans[0]).totalCredits, 120);

console.log('\nReset demo data');
crosswalkStore.getState().resetDemo();
expect('Scenarios and decisions cleared', [crosswalkStore.getState().scenarios.length, Object.keys(crosswalkStore.getState().decisions).length], [0, 0]);

console.log(failures ? `\n✗ ${failures} check(s) failed` : '\n✓ All scenario checks passed');
process.exit(failures ? 1 : 0);
