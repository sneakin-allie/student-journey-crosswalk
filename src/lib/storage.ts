// Browser saving (Phase 2): saved scenarios and course-match decisions, per student.
// Seed data stays read-only; only the student's own changes are stored, under `crosswalk:v1:*`.
// Every read is defensive: bad JSON, an old version or a missing course just falls back to defaults.
import type { DegreePlan, Student, TransferMapping } from './types';

export const STORAGE_VERSION = 1;
const PREFIX = `crosswalk:v${STORAGE_VERSION}:`;

export interface SavedScenario {
  id: string;
  name: string;
  savedAt: string; // ISO time
  plan: DegreePlan;
}

export interface MappingDecision {
  status: 'accepted' | 'rejected' | 'overridden';
  /** For 'overridden': the Northgate course the student picked instead (null = elective credit only). */
  toCourseId?: string | null;
  decidedAt: string;
}

interface Envelope<T> {
  v: number;
  data: T;
}

// ---- Backend: localStorage when it works, otherwise memory (Node scripts, private mode) ----------
type Backend = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

function memoryBackend(): Backend {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
}

let backend: Backend | null = null;
function store(): Backend {
  if (backend) return backend;
  try {
    const ls = globalThis.localStorage;
    const probe = `${PREFIX}probe`;
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    backend = ls;
  } catch {
    backend = memoryBackend();
  }
  return backend;
}

/** For tests: swap in a fresh in-memory store. */
export function switchToMemoryStorage() {
  backend = memoryBackend();
}

function read<T>(key: string, fallback: T, isValid: (x: unknown) => x is T): T {
  try {
    const raw = store().getItem(PREFIX + key);
    if (!raw) return fallback;
    const env = JSON.parse(raw) as Envelope<unknown>;
    if (env?.v !== STORAGE_VERSION || !isValid(env.data)) return fallback;
    return env.data;
  } catch {
    return fallback;
  }
}

function write<T>(key: string, data: T) {
  try {
    store().setItem(PREFIX + key, JSON.stringify({ v: STORAGE_VERSION, data } satisfies Envelope<T>));
  } catch {
    // Storage full or blocked: the change still applies for this session.
  }
}

// ---- Validation ---------------------------------------------------------------------------------
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

function isPlan(x: unknown): x is DegreePlan {
  return (
    isObj(x) &&
    typeof x.id === 'string' &&
    Array.isArray(x.terms) &&
    x.terms.every((t) => isObj(t) && typeof t.termId === 'string' && Array.isArray(t.courseIds)) &&
    Array.isArray(x.unscheduled)
  );
}

function isScenarioList(x: unknown): x is SavedScenario[] {
  return (
    Array.isArray(x) &&
    x.every((s) => isObj(s) && typeof s.id === 'string' && typeof s.name === 'string' && isPlan(s.plan))
  );
}

function isDecisionMap(x: unknown): x is Record<string, MappingDecision> {
  return (
    isObj(x) &&
    Object.values(x).every(
      (d) => isObj(d) && (d.status === 'accepted' || d.status === 'rejected' || d.status === 'overridden'),
    )
  );
}

// ---- Scenarios ----------------------------------------------------------------------------------
const scenariosKey = (studentId: string) => `${studentId}:plans`;

/** Saved scenarios for a student. Drops any that mention courses no longer in the catalog. */
export function loadScenarios(studentId: string, knownCourseIds?: Set<string>): SavedScenario[] {
  const list = read(scenariosKey(studentId), [] as SavedScenario[], isScenarioList);
  const valid = knownCourseIds
    ? list.filter((s) =>
        [...s.plan.terms.flatMap((t) => t.courseIds), ...s.plan.unscheduled].every((id) => knownCourseIds.has(id)),
      )
    : list;
  return valid.map((s) => ({ ...s, plan: { ...s.plan, offTermIds: s.plan.offTermIds ?? [] } }));
}

/** Saves a new scenario, or updates the one with `existingId`. Returns the saved scenario. */
export function saveScenario(studentId: string, plan: DegreePlan, name: string, existingId?: string): SavedScenario {
  const list = loadScenarios(studentId);
  const id = existingId ?? `scn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const now = new Date().toISOString();
  const saved: SavedScenario = {
    id,
    name: name.trim() || 'Untitled plan',
    savedAt: now,
    plan: { ...plan, id, name: name.trim() || 'Untitled plan', isOriginal: false, updatedAt: now },
  };
  const next = existingId ? list.map((s) => (s.id === existingId ? saved : s)) : [...list, saved];
  write(scenariosKey(studentId), next);
  return saved;
}

export function deleteScenario(studentId: string, scenarioId: string) {
  write(
    scenariosKey(studentId),
    loadScenarios(studentId).filter((s) => s.id !== scenarioId),
  );
}

// ---- Course-match decisions ---------------------------------------------------------------------
const decisionsKey = (studentId: string) => `${studentId}:mappingDecisions`;

export function loadMappingDecisions(studentId: string): Record<string, MappingDecision> {
  return read(decisionsKey(studentId), {} as Record<string, MappingDecision>, isDecisionMap);
}

/** Records a decision on one transfer match; `null` clears it (back to the AI suggestion). */
export function setMappingDecision(
  studentId: string,
  mappingId: string,
  decision: Omit<MappingDecision, 'decidedAt'> | null,
) {
  const all = { ...loadMappingDecisions(studentId) };
  if (decision) all[mappingId] = { ...decision, decidedAt: new Date().toISOString() };
  else delete all[mappingId];
  write(decisionsKey(studentId), all);
}

/** A copy of the student with their decisions applied to the transfer matches. */
export function applyMappingDecisions(student: Student, decisions: Record<string, MappingDecision>): Student {
  if (!Object.keys(decisions).length) return student;
  const transferMappings: TransferMapping[] = student.transferMappings.map((m) => {
    const d = decisions[m.id];
    if (!d || m.flags.includes('below_min_grade')) return m;
    if (d.status === 'overridden') {
      return {
        ...m,
        status: 'overridden',
        toCourseId: d.toCourseId ?? null,
        confidence: 1,
        rationale: 'Chosen by you.',
        flags: m.flags.filter((f) => f !== 'no_direct_equivalent'),
      };
    }
    return { ...m, status: d.status };
  });
  return { ...student, transferMappings };
}

// ---- Reset ----------------------------------------------------------------------------------------
export function resetStudent(studentId: string) {
  store().removeItem(PREFIX + scenariosKey(studentId));
  store().removeItem(PREFIX + decisionsKey(studentId));
}

/** "Reset demo data": removes every `crosswalk:*` key, including older versions. */
export function resetAll() {
  const s = store();
  const keys: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i);
    if (k?.startsWith('crosswalk:')) keys.push(k);
  }
  keys.forEach((k) => s.removeItem(k));
}
