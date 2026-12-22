// App state (Phase 2): the selected student, their working plan, undo history, saved scenarios
// and course-match decisions. Plan actions run through here so every change can be undone.
// UI-agnostic: React reads it with useCrosswalk(); scripts can use crosswalkStore directly.
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { aiService } from '../ai/aiService';
import { withMoves } from '../ai/suggestPlan';
import type { AiService, PlanGoal, PlanSuggestion, QuestionAnswer } from '../ai/types';
import { DATA } from '../data';
import {
  applyMoves,
  finishBy,
  lighterTerm,
  moveCourseTo,
  takeTermOff,
  turnTermOn,
  fillSummer,
  UNSCHEDULED,
  type ScenarioResult,
} from '../lib/scenarios';
import {
  applyMappingDecisions,
  deleteScenario as removeSaved,
  loadMappingDecisions,
  loadScenarios,
  resetAll,
  saveScenario,
  setMappingDecision,
  type MappingDecision,
  type SavedScenario,
} from '../lib/storage';
import type { DegreePlan, Student } from '../lib/types';

export type PlanAction =
  | { kind: 'move'; courseId: string; to: string | typeof UNSCHEDULED }
  | { kind: 'finishBy'; termId: string }
  | { kind: 'useSummer'; termId?: string }
  | { kind: 'lighterTerm'; termId: string; targetCredits?: number }
  | { kind: 'takeTermOff'; termId: string }
  | { kind: 'turnTermOn'; termId: string };

export interface CrosswalkState {
  studentId: string;
  /** Seed student with this student's course-match decisions applied. */
  student: Student;
  decisions: Record<string, MappingDecision>;
  /** The advisor's original plan (seed data, read-only). */
  original: DegreePlan;
  /** The plan being edited. */
  working: DegreePlan;
  /** Saved scenario being edited, if any. */
  activeScenarioId: string | null;
  scenarios: SavedScenario[];
  /** Earlier versions of `working`, newest last. */
  history: DegreePlan[];
  /** Result of the last plan action, for the summary line and suggestion strip. */
  lastResult: ScenarioResult | null;

  // ---- Simulated AI (Phase 3) ----
  /** The AI is working on a request. */
  thinking: boolean;
  /** Current suggestion; its moves are the ones still waiting for Accept/Reject. */
  suggestion: PlanSuggestion | null;
  /** The plan the suggestion was built on (the working plan at the time). */
  suggestionBase: DegreePlan | null;
  /** The last answer to a typed question. */
  answer: QuestionAnswer | null;
  /** Shown after "Accept all": what was applied, for the confirmation + Undo. */
  applied: { title: string; count: number; finishLabel: string } | null;
  /** Short confirmation after a change, with Undo (plan §6b "Toast with undo"). */
  toast: Toast | null;

  selectStudent: (studentId: string) => void;
  run: (action: PlanAction) => ScenarioResult;
  /** Applies a plan directly (e.g. accepting an AI suggestion that was previewed). */
  applyPlan: (plan: DegreePlan) => void;
  undo: () => void;
  resetToOriginal: () => void;
  saveAs: (name: string) => SavedScenario;
  saveActive: () => SavedScenario | null;
  openScenario: (scenarioId: string | null) => void;
  deleteScenario: (scenarioId: string) => void;
  decideMapping: (mappingId: string, decision: Omit<MappingDecision, 'decidedAt'> | null) => void;
  resetDemo: () => void;

  suggest: (goal: PlanGoal) => Promise<void>;
  ask: (text: string) => Promise<void>;
  acceptMove: (courseId: string) => void;
  rejectMove: (courseId: string) => void;
  acceptAll: () => void;
  dismissSuggestion: () => void;
  dismissToast: () => void;
  undoToast: () => void;
}

export interface Toast {
  id: number;
  message: string;
  undo: { kind: 'plan' } | { kind: 'mapping'; mappingId: string } | null;
}
let toastId = 0;
const toastFor = (message: string, undo: Toast['undo']): Toast => ({ id: ++toastId, message, undo });

const MAX_HISTORY = 50;
const knownCourses = new Set(DATA.courses.map((c) => c.id));

function seedStudent(studentId: string): Student {
  const s = DATA.students.find((x) => x.id === studentId);
  if (!s) throw new Error(`Unknown student ${studentId}`);
  return s;
}

function loadStudent(studentId: string) {
  const seed = seedStudent(studentId);
  const decisions = loadMappingDecisions(studentId);
  const original = seed.plans[0];
  return {
    studentId,
    student: applyMappingDecisions(seed, decisions),
    decisions,
    original,
    working: original,
    activeScenarioId: null,
    scenarios: loadScenarios(studentId, knownCourses),
    history: [],
    lastResult: null,
    ...NO_AI,
  };
}

const NO_AI = { thinking: false, suggestion: null, suggestionBase: null, answer: null, applied: null, toast: null };
/** Increments on every AI request, so a late answer to an old request is ignored. */
let aiRequest = 0;
let ai: AiService = aiService;
/** Swap the AI service (scripts use one with no delay; a real LLM service could go here later). */
export function setAiService(next: AiService) {
  ai = next;
}

export const crosswalkStore = createStore<CrosswalkState>()((set, get) => {
  const commit = (plan: DegreePlan, result: ScenarioResult | null) =>
    set((s) => ({
      working: plan,
      history: [...s.history, s.working].slice(-MAX_HISTORY),
      lastResult: result,
      suggestion: null,
      suggestionBase: null,
      applied: null,
    }));
  const offFor = (sug: PlanSuggestion) => (sug.goal.kind === 'takeTermOff' ? [sug.goal.termId] : []);

  return {
    ...loadStudent(DATA.students[0].id),

    selectStudent: (studentId) => {
      aiRequest++;
      set(loadStudent(studentId));
    },

    run: (action) => {
      const { student, working } = get();
      let result: ScenarioResult;
      switch (action.kind) {
        case 'move':
          result = moveCourseTo(DATA, student, working, action.courseId, action.to);
          break;
        case 'finishBy':
          result = finishBy(DATA, student, working, action.termId);
          break;
        case 'useSummer':
          result = fillSummer(DATA, student, working, action.termId);
          break;
        case 'lighterTerm':
          result = lighterTerm(DATA, student, working, action.termId, action.targetCredits);
          break;
        case 'takeTermOff':
          result = takeTermOff(DATA, student, working, action.termId);
          break;
        case 'turnTermOn': {
          const plan = turnTermOn(working, action.termId);
          result = { ok: true, plan, moves: [], summary: 'Term turned back on.' };
          break;
        }
      }
      if (result.ok || result.moves.length) {
        commit(result.plan, result);
        set({ toast: toastFor(result.summary || 'Plan updated.', { kind: 'plan' }) });
      } else set({ lastResult: result, toast: toastFor(result.reason ?? "That change isn't possible.", null) });
      return result;
    },

    applyPlan: (plan) => commit(plan, null),

    undo: () =>
      set((s) =>
        s.history.length
          ? { working: s.history[s.history.length - 1], history: s.history.slice(0, -1), lastResult: null, ...NO_AI }
          : {},
      ),

    resetToOriginal: () => {
      const { working, original } = get();
      if (working !== original) {
        commit(original, null);
        set({ toast: toastFor('Back to the original plan.', { kind: 'plan' }) });
      }
    },

    saveAs: (name) => {
      const { studentId, working } = get();
      const saved = saveScenario(studentId, working, name);
      set({
        scenarios: loadScenarios(studentId, knownCourses),
        activeScenarioId: saved.id,
        working: saved.plan,
        toast: toastFor(`Saved “${saved.name}”.`, null),
      });
      return saved;
    },

    saveActive: () => {
      const { studentId, working, activeScenarioId, scenarios } = get();
      const current = scenarios.find((s) => s.id === activeScenarioId);
      if (!current) return null;
      const saved = saveScenario(studentId, working, current.name, current.id);
      set({ scenarios: loadScenarios(studentId, knownCourses), working: saved.plan, toast: toastFor(`Saved “${saved.name}”.`, null) });
      return saved;
    },

    openScenario: (scenarioId) => {
      const { scenarios, original } = get();
      const plan = scenarioId ? scenarios.find((s) => s.id === scenarioId)?.plan : original;
      if (!plan) return;
      set({ working: plan, activeScenarioId: scenarioId, history: [], lastResult: null, ...NO_AI });
    },

    deleteScenario: (scenarioId) => {
      const { studentId, activeScenarioId, original } = get();
      removeSaved(studentId, scenarioId);
      set({
        scenarios: loadScenarios(studentId, knownCourses),
        ...(activeScenarioId === scenarioId ? { activeScenarioId: null, working: original, history: [] } : {}),
      });
    },

    decideMapping: (mappingId, decision) => {
      const { studentId } = get();
      setMappingDecision(studentId, mappingId, decision);
      const decisions = loadMappingDecisions(studentId);
      const words = { accepted: 'Match accepted.', rejected: "Match rejected; those credits won't count.", overridden: 'Match changed.' };
      set({
        decisions,
        student: applyMappingDecisions(seedStudent(studentId), decisions),
        toast: decision ? toastFor(words[decision.status], { kind: 'mapping', mappingId }) : toastFor('Back to the AI suggestion.', null),
      });
    },

    resetDemo: () => {
      resetAll();
      aiRequest++;
      set(loadStudent(get().studentId));
    },

    // ---- Simulated AI ----
    suggest: async (goal) => {
      const id = ++aiRequest;
      const { student, working } = get();
      set({ thinking: true, answer: null, applied: null });
      const suggestion = await ai.suggestPlan(student, working, goal);
      if (id !== aiRequest || get().working !== working) return; // Stale: the plan changed meanwhile.
      set({ thinking: false, suggestion, suggestionBase: working });
    },

    ask: async (text) => {
      if (!text.trim()) return;
      const id = ++aiRequest;
      const { student, working } = get();
      set({ thinking: true, applied: null });
      const answer = await ai.answerQuestion(student, working, text);
      if (id !== aiRequest || get().working !== working) return;
      set({
        thinking: false,
        answer,
        suggestion: answer.suggestion ?? null,
        suggestionBase: answer.suggestion ? working : null,
      });
    },

    acceptMove: (courseId) => {
      const { suggestion, student, working } = get();
      const move = suggestion?.moves.find((m) => m.courseId === courseId);
      if (!suggestion || !move) return;
      const next = applyMoves(DATA, student, working, [move], offFor(suggestion));
      const rest = suggestion.moves.filter((m) => m.courseId !== courseId);
      set((s) => ({ working: next, history: [...s.history, s.working].slice(-MAX_HISTORY), lastResult: null }));
      set({
        suggestion: rest.length ? withMoves(DATA, student, next, suggestion, rest) : null,
        suggestionBase: rest.length ? next : null,
        applied: rest.length ? null : { title: suggestion.title, count: suggestion.moves.length, finishLabel: suggestion.after.finishLabel },
      });
    },

    rejectMove: (courseId) => {
      const { suggestion, suggestionBase, student } = get();
      if (!suggestion || !suggestionBase) return;
      const rest = suggestion.moves.filter((m) => m.courseId !== courseId);
      set({ suggestion: withMoves(DATA, student, suggestionBase, suggestion, rest) });
    },

    acceptAll: () => {
      const { suggestion, student, working } = get();
      if (!suggestion || !suggestion.moves.length) return;
      const next = applyMoves(DATA, student, working, suggestion.moves, offFor(suggestion));
      commit(next, null);
      set({
        applied: { title: suggestion.title, count: suggestion.moves.length, finishLabel: suggestion.after.finishLabel },
        toast: toastFor(`${suggestion.moves.length} ${suggestion.moves.length === 1 ? 'change' : 'changes'} applied. You'd finish in ${suggestion.after.finishLabel}.`, { kind: 'plan' }),
      });
    },

    dismissSuggestion: () => {
      aiRequest++;
      set({ thinking: false, suggestion: null, suggestionBase: null, applied: null });
    },

    dismissToast: () => set({ toast: null }),

    undoToast: () => {
      const t = get().toast;
      if (!t?.undo) return;
      if (t.undo.kind === 'plan') get().undo();
      else get().decideMapping(t.undo.mappingId, null);
      set({ toast: toastFor('Undone.', null) });
    },
  };
});

/** React hook: `const working = useCrosswalk((s) => s.working)`. */
export function useCrosswalk<T>(selector: (s: CrosswalkState) => T): T {
  return useStore(crosswalkStore, selector);
}
