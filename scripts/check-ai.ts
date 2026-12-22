// Phase 3 checks: the simulated AI (suggestions, questions, course matches, crosswalk examples)
// against the demo story and the plan's copy rules. Usage: npm run check:ai
import { DATA } from '../src/data/index';
import { createSimulatedAiService } from '../src/ai/aiService';
import { EXAMPLE_QUESTIONS, parseQuestion } from '../src/ai/intents';
import { withMoves } from '../src/ai/suggestPlan';
import { evaluatePlan } from '../src/lib/planEngine';
import { applyMappingDecisions, switchToMemoryStorage } from '../src/lib/storage';

switchToMemoryStorage();
const { crosswalkStore, setAiService } = await import('../src/state/store');
const ai = createSimulatedAiService({ delayMs: 0 });
setAiService(ai);

let failures = 0;
const said: string[] = []; // every user-facing string, scanned for "what if" at the end
function expect(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`  ${ok ? '✓' : '✗'} ${label}: ${JSON.stringify(actual)}${ok ? '' : ` (expected ${JSON.stringify(expected)})`}`);
}
const student = (id: string) => DATA.students.find((s) => s.id === id)!;
const maya = student('stu_maya_reyes');
const sam = student('stu_sam_okafor');
const plan = maya.plans[0];

console.log('Plan suggestion: Maya, finish by Fall 2028 (demo step 5)');
const sug = await ai.suggestPlan(maya, plan, { kind: 'finishBy', termId: 'NG:2028-FA' });
said.push(sug.title, sug.rationale, ...sug.tradeoffs, ...sug.moves.map((m) => m.why));
expect('Title', sug.title, 'Finish by Fall 2028: 3 moves');
expect('Confidence (wireframe: High · 86%)', [sug.band, sug.confidence], ['High', 0.86]);
expect('Rationale', sug.rationale, 'Spring 2029 courses go into two summer terms and a heavier Fall 2028. Prerequisites still come first, and every course is offered in its new term.');
expect('Trade-offs', sug.tradeoffs, ['Fall 2028 rises to 12 credits, heavier than your usual 9–10.', 'Adds Summer 2027 (3 cr) and Summer 2028 (3 cr).']);
expect('Why STAT-3000 can go in Summer 2027', sug.moves.find((m) => m.courseId === 'NG:STAT-3000')?.why, 'Calculus II (Spring 2027) comes first. It runs in summer.');
expect('Before → after', [sug.before.finishLabel, sug.after.finishLabel], ['Spring 2029', 'Fall 2028']);

const partial = withMoves(DATA, maya, plan, sug, sug.moves.filter((m) => m.courseId !== 'NG:STAT-3000'));
expect('Rejecting the STAT-3000 move says what it costs', partial.rationale, "Without the moves you rejected, you'd finish in Spring 2029 instead of Fall 2028.");

console.log('\nQuestions (simulated language understanding)');
const parse = (q: string) => parseQuestion(q, DATA, plan).intent;
expect('"Can I finish by Fall 2028?"', parse('Can I finish by Fall 2028?'), { kind: 'plan', goal: { kind: 'finishBy', termId: 'NG:2028-FA' } });
expect('"could I graduate by fall \'28"', parse("could I graduate by fall '28"), { kind: 'plan', goal: { kind: 'finishBy', termId: 'NG:2028-FA' } });
expect('"Can I finish sooner?"', parse('Can I finish sooner?'), { kind: 'plan', goal: { kind: 'finishSooner' } });
expect('"take spring 2028 off"', parse('take spring 2028 off'), { kind: 'plan', goal: { kind: 'takeTermOff', termId: 'NG:2028-SP' } });
expect('"make next fall lighter"', parse('make next fall lighter'), { kind: 'plan', goal: { kind: 'lighterTerm', termId: 'NG:2027-FA' } });
expect('"use Summer 2027"', parse('use Summer 2027'), { kind: 'plan', goal: { kind: 'useSummer', termId: 'NG:2027-SU' } });
expect('"move algorithms to fall 2028"', parse('move algorithms to fall 2028'), { kind: 'plan', goal: { kind: 'moveCourse', courseId: 'NG:CS-3100', toTermId: 'NG:2028-FA' } });
expect('"move CS 3500 to spring 2029"', parse('move CS 3500 to spring 2029'), { kind: 'plan', goal: { kind: 'moveCourse', courseId: 'NG:CS-3500', toTermId: 'NG:2029-SP' } });
expect('"when will I graduate?"', parse('when will I graduate?'), { kind: 'whenFinish' });
expect('Not understood', parse('tell me a joke'), { kind: 'unknown' });

const yes = await ai.answerQuestion(maya, plan, 'Can I finish by Fall 2028?');
const no = await ai.answerQuestion(maya, plan, 'Can I finish by Spring 2028?');
const when = await ai.answerQuestion(maya, plan, 'When will I finish?');
const huh = await ai.answerQuestion(maya, plan, 'tell me a joke');
said.push(yes.reply, no.reply, when.reply, huh.reply, ...EXAMPLE_QUESTIONS, no.suggestion?.reason ?? '');
expect('Reply: yes', yes.reply, 'Yes. You can finish by Fall 2028 with 3 moves.');
expect('Reply: not possible, with the earliest option', no.reply, "Finishing by Spring 2028 isn't possible. The earliest you could finish is Fall 2028.");
expect('…and offers it as the alternative', no.suggestion?.alternative, { kind: 'finishBy', termId: 'NG:2028-FA' });
expect('Reply: when will I finish', when.reply, "With this plan you'd finish in Spring 2029, after 5 more terms.");
expect('Not understood shows examples', huh.examples?.length, EXAMPLE_QUESTIONS.length);

console.log('\nCourse matches and alternatives');
const matches = await ai.suggestCourseMatches(maya);
expect('Maya: 20 matches, 1 needs review', [matches.length, matches.filter((m) => m.needsReview).map((m) => m.fromCourseId)], [20, ['RB:CS-160']]);
const calc = await ai.suggestAlternatives(maya, 'map_RB:MATH-151');
expect('Calculus I is never offered Calculus II/III', calc.some((a) => /Calculus I{2,3}\b/.test(a.label)), false);
const phys = await ai.suggestAlternatives(sam, 'map_RB:PHYS-121');
expect('Sam: PHYS 121 → Physics I is the top alternative', phys[0]?.toCourseId, 'NG:PHY-2110');
const samOverride = applyMappingDecisions(sam, { 'map_RB:PHYS-121': { status: 'overridden', toCourseId: 'NG:PHY-2110', decidedAt: '' } });
const samEv = evaluatePlan(DATA, samOverride, samOverride.plans[0]);
expect('Choosing PHY-2110 counts it as lab science, no new problems', [samEv.issues.length, samEv.finishTermId !== null], [0, true]);

console.log('\nData crosswalk examples');
const ex = await ai.explainSchemaMappings(maya);
expect('10 rules', ex.map((e) => e.id), ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9', 'M10']);
expect("M1 links Maya's two records", ex[0].studentExample?.to, 'stu_maya_reyes (98% match)');
expect('M3 converts her first course', ex[2].studentExample, { from: 'QTR_HRS 4', to: '2.67 semester credits' });
const jordan = await ai.explainSchemaMappings(student('stu_jordan_kim'));
expect('Jordan (Northgate only) has no Riverbend title example', jordan[4].studentExample, null);

console.log('\nStore: ask → reject one → accept one → accept the rest → undo');
const st = () => crosswalkStore.getState();
st().selectStudent('stu_maya_reyes');
await st().ask('Can I finish by Fall 2028?');
expect('Suggestion with 3 moves', st().suggestion?.moves.length, 3);
st().rejectMove('NG:CS-4150');
expect('Reject leaves 2 moves', st().suggestion?.moves.map((m) => m.courseId), ['NG:STAT-3000', 'NG:CS-4900']);
st().acceptMove('NG:STAT-3000');
expect('Accept one applies just that move', st().working.terms.find((t) => t.termId === 'NG:2027-SU')?.courseIds, ['NG:STAT-3000']);
st().acceptAll();
expect('Accept the rest', [st().suggestion, st().applied?.count], [null, 1]);
expect('…finish is still Spring 2029 because CS-4150 stayed', evaluatePlan(DATA, maya, st().working).metrics.finishLabel, 'Spring 2029');
st().undo();
st().undo();
expect('Two undos return to the original', st().working === st().original, true);
await st().suggest({ kind: 'finishBy', termId: 'NG:2028-FA' });
st().acceptAll();
expect('Accept all from a quick action → Fall 2028', evaluatePlan(DATA, maya, st().working).metrics.finishLabel, 'Fall 2028');

console.log('\nCopy rule');
expect('No "what if" wording in any AI text', said.filter((t) => /what[-\s]if/i.test(t)), []);

console.log(failures ? `\n✗ ${failures} check(s) failed` : '\n✓ All AI checks passed');
process.exit(failures ? 1 : 0);
