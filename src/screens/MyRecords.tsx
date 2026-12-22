// My Records (plan §6b): the student's unified profile — both schools, overall progress,
// projected finish, what needs attention, and the record history by term (gaps included).
import { ArrowRight, CalendarOff, CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Link, type RouteId } from "../app/router";
import { Card, MetricTile, ProgressBar, SourceBadge } from "../components/ui";
import { DATA } from "../data";
import { isSummer, ngTermRange } from "../lib/terms";
import type { CourseRecord } from "../lib/types";
import { useCrosswalk } from "../state/store";
import { courseById, fmt, needsReview, plural, PROGRAM_TOTAL, termById, useEvaluations } from "./shared";

const SEG = {
  transferred: "bg-[#0f766e]",
  native: "bg-accent",
  inProgress: "bg-[#7ea2ee]",
  planned: "bg-[#c9d6f5]",
};

export function MyRecords() {
  const student = useCrosswalk((s) => s.student);
  const working = useCrosswalk((s) => s.working);
  const { ev } = useEvaluations();
  const program = DATA.programs.find((p) => p.id === student.programId)!;
  const review = student.transferMappings.filter(needsReview).length;
  const remaining = Math.max(0, PROGRAM_TOTAL - ev.totalCredits);

  const parts = [
    { value: ev.transferCredits, className: SEG.transferred, label: "Transferred" },
    { value: ev.completedCredits, className: SEG.native, label: "Completed at Northgate" },
    { value: ev.inProgressCredits, className: SEG.inProgress, label: "In progress" },
    { value: ev.plannedCredits, className: SEG.planned, label: "Planned" },
  ].filter((p) => p.value > 0);

  const steps: { tone: "bad" | "warn" | "good"; text: string; to: RouteId; cta: string }[] = [];
  if (review)
    steps.push({ tone: "warn", text: `${plural(review, "transfer match", "transfer matches")} ${review === 1 ? "needs" : "need"} your review`, to: "transfer", cta: "Review" });
  if (working.unscheduled.length)
    steps.push({
      tone: "bad",
      text: `${plural(working.unscheduled.length, "course")} still need a term`,
      to: "planner",
      cta: "Schedule",
    });
  const planProblems = ev.issues.filter((i) => i.kind !== "incomplete").length;
  if (planProblems) steps.push({ tone: "bad", text: `${plural(planProblems, "problem")} in your plan`, to: "planner", cta: "Fix" });
  if (!steps.length) steps.push({ tone: "good", text: "Nothing needs your attention right now", to: "planner", cta: "Explore your path" });

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <h2 className="text-lg font-bold">{student.displayName}</h2>
            <p className="text-sm text-ink-2">
              {program.name} · {student.load === "full_time" ? "Full-time" : "Part-time"} · usually{" "}
              {student.typicalCreditsPerTerm.join("–")} credits a term
            </p>
            <div className="mt-1 flex flex-wrap gap-3">
              {[...student.identities]
                .sort((a) => (a.institution === "RB" ? -1 : 1))
                .map((i) => (
                  <span key={i.localId} className="inline-flex items-center gap-1.5 text-xs text-muted">
                    <SourceBadge institution={i.institution} />
                    {i.localId}
                    {i.matchConfidence < 1 && <span>· matched {Math.round(i.matchConfidence * 100)}%</span>}
                  </span>
                ))}
            </div>
          </div>
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <span className="text-xs text-muted">Projected finish</span>
            <span className={`text-2xl font-bold tracking-tight ${ev.finishTermId ? "" : "text-bad"}`}>{ev.metrics.finishLabel}</span>
            <Link to="planner" className="inline-flex items-center gap-1 text-sm font-semibold text-accent-ink hover:underline">
              Explore your path <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <span className="font-semibold">
              {fmt(ev.totalCredits)} of {PROGRAM_TOTAL} credits with your plan
            </span>
            <span className="text-muted">{remaining > 0 ? `${fmt(remaining)} more needed` : "Enough credits to graduate"}</span>
          </div>
          <ProgressBar max={PROGRAM_TOTAL} segments={parts} label={parts.map((p) => `${p.label} ${fmt(p.value)}`).join(", ")} />
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-2">
            {parts.map((p) => (
              <li key={p.label} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-sm ${p.className}`} />
                {p.label} <strong className="text-ink">{fmt(p.value)}</strong>
              </li>
            ))}
          </ul>
        </div>
      </Card>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_2fr]">
        <Card title="Next steps">
          <ul className="flex flex-col gap-2.5">
            {steps.map((s) => (
              <li key={s.text} className="flex items-start gap-2.5">
                <StepIcon tone={s.tone} />
                <div className="flex flex-1 flex-wrap items-baseline justify-between gap-x-3">
                  <span className="text-sm text-ink">{s.text}</span>
                  <Link to={s.to} className="text-sm font-semibold whitespace-nowrap text-accent-ink hover:underline">
                    {s.cta} →
                  </Link>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-4 grid grid-cols-2 gap-4 border-t border-line pt-4">
            <MetricTile label="Terms left" value={String(ev.metrics.termsRemaining)} />
            <MetricTile label="Avg credits / term" value={fmt(ev.metrics.avgCreditsPerTerm)} />
          </div>
        </Card>
        <RecordHistory records={student.records} />
      </div>
    </div>
  );
}

function StepIcon({ tone }: { tone: "bad" | "warn" | "good" }): ReactNode {
  if (tone === "bad") return <CircleAlert size={18} className="mt-0.5 shrink-0 text-bad" aria-hidden="true" />;
  if (tone === "warn") return <TriangleAlert size={18} className="mt-0.5 shrink-0 text-warn" aria-hidden="true" />;
  return <CircleCheck size={18} className="mt-0.5 shrink-0 text-good" aria-hidden="true" />;
}

/** Every term on record, oldest first. Fall/spring Northgate terms with no courses show as "Term off". */
function RecordHistory({ records }: { records: CourseRecord[] }) {
  const byTerm = new Map<string, CourseRecord[]>();
  for (const r of records) byTerm.set(r.termId, [...(byTerm.get(r.termId) ?? []), r]);
  const ngTerms = [...byTerm.keys()].filter((t) => t.startsWith("NG:")).sort((a, b) => termById.get(a)!.order - termById.get(b)!.order);
  const gaps = ngTerms.length
    ? ngTermRange(ngTerms[0], ngTerms[ngTerms.length - 1]).filter((t) => !isSummer(t) && !byTerm.has(t))
    : [];
  const termIds = [...byTerm.keys(), ...gaps].sort((a, b) => termById.get(b)!.order - termById.get(a)!.order);

  return (
    <Card title="Records history" action={<span className="text-xs text-muted">Newest first · {plural(records.length, "course")}</span>}>
      <ol className="flex max-h-[520px] flex-col gap-3 overflow-y-auto pr-1">
        {termIds.map((id) => {
          const t = termById.get(id)!;
          const rows = byTerm.get(id);
          return (
            <li key={id} className="rounded-lg border border-line">
              <div className="flex items-center justify-between gap-2 border-b border-line bg-ground px-3 py-1.5">
                <span className="text-[13px] font-bold">{t.label}</span>
                <SourceBadge institution={t.institution} />
              </div>
              {rows ? (
                <ul className="divide-y divide-line">
                  {rows.map((r) => {
                    const c = courseById.get(r.courseId)!;
                    return (
                      <li key={r.courseId} className="flex items-center gap-3 px-3 py-1.5 text-sm">
                        <span className="w-24 shrink-0 font-semibold">{c.code}</span>
                        <span className="min-w-0 flex-1 truncate text-ink-2">{c.title}</span>
                        <span className="w-14 shrink-0 text-right text-xs text-muted">
                          {c.credits} {c.institution === "RB" ? "qtr" : "cr"}
                        </span>
                        <span className="w-24 shrink-0 text-right text-xs">
                          {r.status === "in_progress" ? (
                            <span className="font-semibold text-accent-ink">In progress</span>
                          ) : r.status === "withdrawn" ? (
                            <span className="font-semibold text-bad">Withdrawn</span>
                          ) : (
                            <span className="font-semibold">{r.grade?.letter ?? "—"}</span>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="flex items-center gap-1.5 px-3 py-2 text-sm text-muted">
                  <CalendarOff size={14} aria-hidden="true" /> Term off · no courses this term
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
