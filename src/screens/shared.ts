// Helpers shared by the screens: lookups and the evaluated working/original plans.
import { useMemo } from "react";
import { DATA } from "../data";
import { evaluatePlan, type PlanEvaluation } from "../lib/planEngine";
import { UNSCHEDULED } from "../lib/scenarios";
import { labelOfTermId } from "../lib/terms";
import type { Course, TransferMapping } from "../lib/types";
import { useCrosswalk } from "../state/store";

export const courseById = new Map<string, Course>(DATA.courses.map((c) => [c.id, c]));
export const termById = new Map(DATA.terms.map((t) => [t.id, t]));
export const MAX_CREDITS = DATA.institutions.find((i) => i.id === "NG")!.maxCreditsPerTerm;
export const PROGRAM_TOTAL = DATA.programs[0].totalCredits;

export const slotLabel = (s: string) => (s === UNSCHEDULED ? "Unscheduled" : labelOfTermId(s));
export const codeOf = (id: string) => courseById.get(id)?.code ?? id;
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** The working plan and the original plan, both evaluated for the selected student. */
export function useEvaluations(): { ev: PlanEvaluation; originalEv: PlanEvaluation } {
  const student = useCrosswalk((s) => s.student);
  const working = useCrosswalk((s) => s.working);
  const original = useCrosswalk((s) => s.original);
  const ev = useMemo(() => evaluatePlan(DATA, student, working), [student, working]);
  const originalEv = useMemo(() => evaluatePlan(DATA, student, original), [student, original]);
  return { ev, originalEv };
}

// ---- Transfer matches ------------------------------------------------------------------
/** Needs review = a low-confidence AI suggestion the student hasn't decided on yet. */
export const needsReview = (m: TransferMapping) => m.status === "suggested" && m.confidence < 0.7;
export const notApplied = (m: TransferMapping) => m.status === "rejected" || m.flags.includes("below_min_grade");
