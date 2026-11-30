// Phase 1 preview: shows the unified seed data and plan-engine results.
// Replaced by the real app shell and Pathway Planner in Phase 4.
import { useMemo, useState } from "react";
import { DATA } from "./data";
import { evaluatePlan } from "./lib/planEngine";
import { ChevronDown, CircleX, Info, TriangleAlert } from "lucide-react";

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
          <TransferCredits student={student} courseById={courseById} />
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

// ---- Transfer credits -------------------------------------------------------
// Order: items that need the student's attention first, then everything else in
// transcript order (oldest Riverbend term first).
type Mapping = (typeof DATA.students)[number]["transferMappings"][number];
type CourseMap = Map<string, (typeof DATA.courses)[number]>;

const termLabelById = new Map(DATA.terms.map((t) => [t.id, t.label]));

const FLAG_LABEL: Record<string, string> = {
  credit_shortfall: "Credit shortfall",
  partial_sequence: "Partial sequence",
  no_direct_equivalent: "No direct match",
  below_min_grade: "Below C · not transferred",
};

const needsReview = (m: Mapping) => m.status !== "rejected" && m.confidence < 0.7;
const notApplied = (m: Mapping) => m.status === "rejected" || m.flags.includes("below_min_grade");

function TransferCredits({
  student,
  courseById,
}: {
  student: (typeof DATA.students)[number];
  courseById: CourseMap;
}) {
  const termOf = (m: Mapping) =>
    student.records.find((r) => r.courseId === m.fromCourseId)?.termId ?? "";
  const review = student.transferMappings.filter(needsReview);
  const blocked = student.transferMappings.filter((m) => !needsReview(m) && notApplied(m));
  const matched = student.transferMappings.filter((m) => !needsReview(m) && !notApplied(m));
  const qtr = student.transferMappings.reduce((s, m) => s + m.creditsQtr, 0);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-bold">Transfer credits (simulated AI)</h2>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
          <span>
            {student.transferMappings.length} courses · {qtr} qtr credits
          </span>
          {review.length > 0 ? (
            <Tag tone="review" label={`${review.length} needs review`} />
          ) : (
            <span className="font-semibold text-good">All matched</span>
          )}
        </div>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-muted">
            <tr>
              <th className="py-1 pr-3 font-semibold">Term</th>
              <th className="py-1 pr-3 font-semibold">Riverbend</th>
              <th className="py-1 pr-3 font-semibold">Qtr</th>
              <th className="py-1 pr-3 font-semibold">Northgate</th>
              <th className="py-1 pr-3 font-semibold">Sem</th>
              <th className="py-1 pr-3 font-semibold">Confidence</th>
              <th className="py-1 font-semibold">Why</th>
            </tr>
          </thead>
          <MappingGroup title="Needs review" rows={review} tone="review" termOf={termOf} courseById={courseById} />
          <MappingGroup title="Not transferred" rows={blocked} tone="blocked" termOf={termOf} courseById={courseById} />
          <MappingGroup title="Matched" rows={matched} tone="normal" termOf={termOf} courseById={courseById} />
        </table>
      </div>
    </>
  );
}

function MappingGroup({
  title,
  rows,
  tone,
  termOf,
  courseById,
}: {
  title: string;
  rows: Mapping[];
  tone: "review" | "blocked" | "normal";
  termOf: (m: Mapping) => string;
  courseById: CourseMap;
}) {
  if (!rows.length) return null;
  const rowClass =
    tone === "review"
      ? "bg-[#fff6e5]"
      : tone === "blocked"
        ? "bg-ground text-muted"
        : "";
  return (
    <tbody>
      <tr>
        <th
          colSpan={7}
          scope="rowgroup"
          className={`pt-4 pb-1 text-left text-xs font-semibold uppercase tracking-wide ${
            tone === "review" ? "text-warn" : "text-muted"
          }`}
        >
          {title} ({rows.length})
        </th>
      </tr>
      {rows.map((m) => {
        const from = courseById.get(m.fromCourseId)!;
        const to = m.toCourseId ? courseById.get(m.toCourseId) : null;
        const tags = tagsFor(m, tone);
        return (
          <tr key={m.id} className={`border-t border-line align-top ${rowClass}`}>
            <td className="py-2 pr-3 pl-2 whitespace-nowrap text-muted">
              {termLabelById.get(termOf(m)) ?? ""}
            </td>
            <td className="py-2 pr-3">
              {from.code} · {from.title}
            </td>
            <td className="py-2 pr-3">{m.creditsQtr}</td>
            <td className="py-2 pr-3">{to ? `${to.code} · ${to.title}` : "Elective credit"}</td>
            <td className="py-2 pr-3">{m.creditsAwardedSem.toFixed(2)}</td>
            <td className="py-2 pr-3 whitespace-nowrap">
              <span className={m.confidence < 0.7 ? "font-semibold text-warn" : ""}>{pct(m.confidence)}</span>
            </td>
            <td className="py-2 pr-2 text-ink-2">
              {m.rationale}
              {tags.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {tags.map((t) => (
                    <Tag key={t.label} tone={t.tone} label={t.label} />
                  ))}
                </div>
              )}
            </td>
          </tr>
        );
      })}
    </tbody>
  );
}

/** Which tags a transfer row shows, most important first. */
function tagsFor(m: Mapping, tone: "review" | "blocked" | "normal"): { tone: TagTone; label: string }[] {
  const out: { tone: TagTone; label: string }[] = [];
  const flags = [...m.flags];
  if (tone === "review") {
    // The row's "Needs review" group already gives the status, so the amber tag just names the reason.
    const reason = flags.find((f) => f !== "below_min_grade");
    out.push({ tone: "review", label: reason ? FLAG_LABEL[reason] ?? reason : "Low confidence" });
    if (reason) flags.splice(flags.indexOf(reason), 1);
  }
  for (const f of flags) {
    if (f === "below_min_grade") out.push({ tone: "blocked", label: FLAG_LABEL[f] });
    else out.push({ tone: "info", label: FLAG_LABEL[f] ?? f });
  }
  return out;
}

// ---- Tag: one shape for every note; tone sets color + icon --------------------
// review  = the student should act · info = good to know · blocked = didn't count
type TagTone = "review" | "info" | "blocked";

const TAG_STYLE: Record<TagTone, { className: string; Icon: typeof Info }> = {
  review: { className: "bg-[#fde8c4] text-warn", Icon: TriangleAlert },
  info: { className: "bg-[#eef0f3] text-ink-2", Icon: Info },
  blocked: { className: "bg-[#fde7e5] text-bad", Icon: CircleX },
};

function Tag({ tone, label }: { tone: TagTone; label: string }) {
  const { className, Icon } = TAG_STYLE[tone];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${className}`}
    >
      <Icon size={12} strokeWidth={2.4} aria-hidden="true" />
      {label}
    </span>
  );
}
