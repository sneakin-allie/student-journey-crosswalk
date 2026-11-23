// Phase 1 preview: shows the unified seed data and plan-engine results.
// Replaced by the real app shell and Pathway Planner in Phase 4.
import { useMemo, useState } from "react";
import { DATA } from "./data";
import { evaluatePlan } from "./lib/planEngine";
import { ChevronDown } from "lucide-react";

const pct = (n: number) => `${Math.round(n * 100)}%`;

export default function App() {
  const [studentId, setStudentId] = useState(DATA.students[0].id);
  const student = DATA.students.find((s) => s.id === studentId)!;
  const courseById = useMemo(
    () => new Map(DATA.courses.map((c) => [c.id, c])),
    [],
  );
  const ev = useMemo(
    () => evaluatePlan(DATA, student, student.plans[0]),
    [student],
  );
  const plan = student.plans[0];

  return (
    <div className="mx-auto max-w-6xl px-6 py-8 flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight">Crosswalk</h1>
            <span className="rounded-full border border-line-strong px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
              Synthetic data
            </span>
          </div>
          <p className="text-sm text-muted">
            Seed data preview · Phase 1. The full app comes in Phase 4.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm text-muted">
          Viewing as
          <div className="relative">
            <select
              className="min-h-10 appearance-none rounded-lg border border-line-strong bg-white pl-3 pr-9 font-semibold text-ink"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
            >
              {DATA.students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.displayName}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
          </div>
        </label>
      </header>

      <section className="rounded-xl border border-line bg-white p-5">
        <p className="text-sm text-muted">{student.situation}</p>
        <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-5">
          <Metric label="Projected finish" value={ev.metrics.finishLabel} />
          <Metric
            label="Total credits"
            value={ev.totalCredits.toFixed(1)}
            sub={`of 120`}
          />
          <Metric
            label="Transferred"
            value={ev.transferCredits.toFixed(1)}
            sub="semester credits"
          />
          <Metric
            label="Terms remaining"
            value={String(ev.metrics.termsRemaining)}
          />
          <Metric
            label="Heaviest term"
            value={`${ev.metrics.heaviest.credits} cr`}
            sub={ev.metrics.heaviest.label}
          />
        </div>
        {ev.issues.length > 0 && (
          <ul className="mt-4 flex flex-col gap-1 text-sm text-warn">
            {ev.issues.map((i, n) => (
              <li key={n}>⚠ {i.message}</li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-bold">Original plan</h2>
        <div className="overflow-x-auto pb-2">
          <div className="flex min-w-max gap-2.5">
            {plan.terms.map((pt) => {
              const t = ev.terms.find((x) => x.termId === pt.termId)!;
              return (
                <div
                  key={pt.termId}
                  className={`flex w-44 flex-col gap-2 rounded-xl p-2.5 ${
                    t.isSummer
                      ? "border border-dashed border-line-strong bg-white/60"
                      : "border border-line bg-[#eef1f5]"
                  }`}
                >
                  <div className="flex items-baseline justify-between">
                    <span className="text-[13px] font-bold">{t.label}</span>
                    <span className="text-xs font-semibold text-ink-2">
                      {t.credits} cr
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-muted">
                    {t.load}
                  </span>
                  {pt.courseIds.map((id) => {
                    const c = courseById.get(id)!;
                    return (
                      <div
                        key={id}
                        className="rounded-lg border border-line bg-white px-3 py-2"
                      >
                        <div className="flex justify-between text-xs">
                          <span className="font-bold">{c.code}</span>
                          <span className="text-muted">{c.credits} cr</span>
                        </div>
                        <div className="text-[13px] leading-snug">
                          {c.title}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
        {plan.unscheduled.length > 0 && (
          <p className="text-sm text-muted">
            Unscheduled:{" "}
            {plan.unscheduled.map((id) => courseById.get(id)!.code).join(", ")}
          </p>
        )}
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-line bg-white p-5">
          <h2 className="text-sm font-bold">Degree requirements</h2>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {ev.groups.map((g) => (
              <li key={g.groupId} className="flex justify-between gap-4">
                <span>{g.label}</span>
                <span className={g.met ? "text-good" : "text-warn"}>
                  {g.met
                    ? "Met by plan"
                    : `Missing: ${g.missing.map((m) => courseById.get(m)?.code ?? m).join(", ")}`}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-line bg-white p-5">
          <h2 className="text-sm font-bold">Identity links</h2>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {student.identities.map((i) => (
              <li key={i.localId} className="flex justify-between">
                <span>
                  {i.institution === "RB" ? "Riverbend CC" : "Northgate State"}{" "}
                  · {i.localId}
                </span>
                <span className="text-muted">{pct(i.matchConfidence)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {student.transferMappings.length > 0 && (
        <section className="rounded-xl border border-line bg-white p-5">
          <h2 className="text-sm font-bold">Transfer credits (simulated AI)</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="py-1 pr-3 font-semibold">Riverbend</th>
                  <th className="py-1 pr-3 font-semibold">Qtr</th>
                  <th className="py-1 pr-3 font-semibold">Northgate</th>
                  <th className="py-1 pr-3 font-semibold">Sem</th>
                  <th className="py-1 pr-3 font-semibold">Confidence</th>
                  <th className="py-1 font-semibold">Why</th>
                </tr>
              </thead>
              <tbody>
                {student.transferMappings.map((m) => {
                  const from = courseById.get(m.fromCourseId)!;
                  const to = m.toCourseId ? courseById.get(m.toCourseId) : null;
                  return (
                    <tr key={m.id} className="border-t border-line align-top">
                      <td className="py-2 pr-3">
                        {from.code} · {from.title}
                      </td>
                      <td className="py-2 pr-3">{m.creditsQtr}</td>
                      <td className="py-2 pr-3">
                        {to ? `${to.code} · ${to.title}` : "Elective credit"}
                      </td>
                      <td className="py-2 pr-3">
                        {m.creditsAwardedSem.toFixed(2)}
                      </td>
                      <td
                        className={`py-2 pr-3 ${m.confidence < 0.7 ? "font-semibold text-warn" : ""}`}
                      >
                        {pct(m.confidence)}
                        {m.confidence < 0.7 ? " · needs review" : ""}
                      </td>
                      <td className="py-2 text-ink-2">{m.rationale}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function Metric({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="flex flex-col gap-0.5 border-line sm:border-l sm:pl-4 sm:first:border-l-0 sm:first:pl-0">
      <span className="text-xs text-muted">{label}</span>
      <span className="text-xl font-bold tracking-tight">{value}</span>
      {sub && <span className="text-xs text-muted">{sub}</span>}
    </div>
  );
}
