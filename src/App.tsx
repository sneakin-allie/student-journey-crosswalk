// Preview (Phases 1–3): unified seed data, plan-engine results, plan actions and simulated AI.
// Replaced by the real app shell and Pathway Planner in Phase 4.
import { Fragment, useMemo, useState } from "react";
import { DATA } from "./data";
import { evaluatePlan, type PlanIssue } from "./lib/planEngine";
import { offeringNote, labelOfTermId, isSummer, orderOfTermId } from "./lib/terms";
import { diffPlans, UNSCHEDULED } from "./lib/scenarios";
import { PlanActions } from "./preview/PlanActions";
import { CrosswalkPreview } from "./preview/CrosswalkPreview";
import { aiService } from "./ai/aiService";
import type { AlternativeMatch } from "./ai/types";
import { ConfidenceChip } from "./components/ai";
import { useCrosswalk } from "./state/store";
import { CalendarDays, ChevronDown, CircleAlert, CircleX, GraduationCap, Info, TriangleAlert } from "lucide-react";

const pct = (n: number) => `${Math.round(n * 100)}%`;
const MAX_CREDITS = DATA.institutions.find((i) => i.id === "NG")!.maxCreditsPerTerm;

export default function App() {
  const studentId = useCrosswalk((s) => s.studentId);
  const selectStudent = useCrosswalk((s) => s.selectStudent);
  // The student with their course-match decisions applied, and the plan being edited.
  const student = useCrosswalk((s) => s.student);
  const plan = useCrosswalk((s) => s.working);
  const original = useCrosswalk((s) => s.original);
  const courseById = useMemo(
    () => new Map(DATA.courses.map((c) => [c.id, c])),
    [],
  );
  const ev = useMemo(
    () => evaluatePlan(DATA, student, plan),
    [student, plan],
  );
  // Where each moved course came from, compared with the original plan.
  const movedFrom = useMemo(
    () => new Map(diffPlans(original, plan).map((m) => [m.courseId, m.from])),
    [original, plan],
  );
  const finishes = ev.finishTermId !== null;
  const overMax = ev.metrics.heaviest.credits > MAX_CREDITS;
  const unscheduledCount = plan.unscheduled.length;
  // AI suggestion preview on the board: where courses would arrive and leave (Phase 3).
  const suggestion = useCrosswalk((s) => s.suggestion);
  const pendingMoves = suggestion?.ok ? suggestion.moves : [];
  const leaving = new Map(pendingMoves.map((m) => [m.courseId, m.to]));
  const arriving = new Map<string, { courseId: string; from: string }[]>();
  for (const m of pendingMoves) arriving.set(m.to, [...(arriving.get(m.to) ?? []), m]);
  const creditsIn = (p: typeof plan, termId: string) =>
    (p.terms.find((t) => t.termId === termId)?.courseIds ?? []).reduce((n, id) => n + (courseById.get(id)?.credits ?? 0), 0);
  const boardTerms = [
    ...new Set([...plan.terms.map((t) => t.termId), ...(pendingMoves.length ? suggestion!.plan.terms.map((t) => t.termId) : [])]),
  ]
    .sort((a, b) => orderOfTermId(a) - orderOfTermId(b))
    .map((termId) => ({ termId, courseIds: plan.terms.find((t) => t.termId === termId)?.courseIds ?? [] }));
  const slotLabel = (x: string) => (x === UNSCHEDULED ? "Unscheduled" : labelOfTermId(x));
  // Course-level problems, keyed by term + course, shown on the cards themselves.
  const cardIssues = new Map<string, PlanIssue[]>();
  for (const i of ev.issues) {
    if (!i.termId || !i.courseId) continue;
    const k = `${i.termId}|${i.courseId}`;
    cardIssues.set(k, [...(cardIssues.get(k) ?? []), i]);
  }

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
            Preview · Phases 1–3: seed data, plan actions and simulated AI. The full app comes in Phase 4.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm text-muted">
          Viewing as
          <div className="relative">
            <select
              className="min-h-10 appearance-none rounded-lg border border-line-strong bg-white pl-3 pr-9 font-semibold text-ink"
              value={studentId}
              onChange={(e) => selectStudent(e.target.value)}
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
          <Metric
            label="Projected finish"
            value={ev.metrics.finishLabel}
            tone={finishes ? "normal" : "bad"}
            sub={
              finishes
                ? undefined
                : unscheduledCount
                  ? `${unscheduledCount} ${unscheduledCount === 1 ? "course" : "courses"} not scheduled`
                  : "Degree not complete"
            }
          />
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
            tone={overMax ? "bad" : "normal"}
            sub={
              overMax
                ? `${ev.metrics.heaviest.label} · over the ${MAX_CREDITS} max`
                : ev.metrics.heaviest.label
            }
          />
        </div>
        <IssueBanner issues={ev.issues} />
      </section>

      <PlanActions />

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-bold">
          {plan === original ? "Original plan" : plan.isOriginal ? "Edited plan (not saved)" : plan.name}
          {plan !== original && movedFrom.size > 0 && (
            <span className="ml-2 font-normal text-muted">
              · {movedFrom.size} {movedFrom.size === 1 ? "course" : "courses"} moved from the original
            </span>
          )}
        </h2>
        <div className="overflow-x-auto pb-2">
          <div className="flex min-w-max gap-2.5">
            {boardTerms.map((pt) => {
              const t = ev.terms.find((x) => x.termId === pt.termId) ?? {
                termId: pt.termId,
                label: labelOfTermId(pt.termId),
                isSummer: isSummer(pt.termId),
                isOff: false,
                credits: 0,
                load: "No courses" as const,
              };
              const after = pendingMoves.length ? creditsIn(suggestion!.plan, pt.termId) : t.credits;
              const termOver = t.credits > MAX_CREDITS;
              return (
                <Fragment key={pt.termId}>
                <div
                  className={`flex w-44 flex-col gap-2 rounded-xl p-2.5 ${
                    termOver
                      ? "border-2 border-bad bg-[#fdf1f0]"
                      : t.isSummer
                        ? "border border-line bg-white"
                        : "border border-line bg-[#eef1f5]"
                  }`}
                >
                  <div className="flex items-baseline justify-between">
                    <span className="text-[13px] font-bold">{t.label}</span>
                    <span
                      className={`text-xs font-semibold ${termOver ? "text-bad" : "text-ink-2"}`}
                    >
                      {after !== t.credits ? `${t.credits} → ${after}` : t.credits} cr
                    </span>
                  </div>
                  {termOver ? (
                    <span>
                      <Tag tone="blocked" label={`Over max (${MAX_CREDITS})`} />
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-muted">
                      {t.load}
                    </span>
                  )}
                  {pt.courseIds.map((id) => {
                    const c = courseById.get(id)!;
                    const problems = cardIssues.get(`${pt.termId}|${id}`) ?? [];
                    const goingTo = leaving.get(id);
                    if (goingTo) {
                      return (
                        <div key={id} className="rounded-lg border border-line bg-ground px-3 py-2">
                          <span className="mb-1 inline-block rounded bg-[#eef0f3] px-1.5 py-0.5 text-[10px] font-semibold text-muted">
                            Moves to {slotLabel(goingTo)}
                          </span>
                          <div className="flex justify-between text-xs">
                            <span className="font-bold text-muted line-through">{c.code}</span>
                            <span className="text-muted">{c.credits} cr</span>
                          </div>
                          <div className="text-[13px] leading-snug text-muted">{c.title}</div>
                        </div>
                      );
                    }
                    return (
                      <div
                        key={id}
                        className={`rounded-lg bg-white px-3 py-2 ${
                          problems.length
                            ? "border-2 border-bad"
                            : movedFrom.has(id)
                              ? "border-2 border-accent"
                              : "border border-line"
                        }`}
                      >
                        <div className="flex justify-between text-xs">
                          <span className="font-bold">{c.code}</span>
                          <span className="text-muted">{c.credits} cr</span>
                        </div>
                        <div className="text-[13px] leading-snug">
                          {c.title}
                        </div>
                        <OfferingNote seasons={c.seasonsOffered} />
                        {movedFrom.has(id) && (
                          <div className="mt-1 text-[11px] font-semibold text-accent-ink">
                            Moved from {movedFrom.get(id) === UNSCHEDULED ? "Unscheduled" : labelOfTermId(movedFrom.get(id)!)}
                          </div>
                        )}
                        {problems.map((i) => (
                          <div
                            key={i.kind}
                            className="mt-1.5 flex items-start gap-1 text-[11px] font-semibold leading-snug text-bad"
                          >
                            <CircleAlert size={12} strokeWidth={2.4} className="mt-px shrink-0" aria-hidden="true" />
                            {i.title}
                          </div>
                        ))}
                      </div>
                    );
                  })}
                  {(arriving.get(pt.termId) ?? []).map((m) => {
                    const c = courseById.get(m.courseId)!;
                    return (
                      <div key={`ghost-${m.courseId}`} className="rounded-lg border-2 border-accent bg-[#f5f8fe] px-3 py-2">
                        <span className="mb-1 inline-block rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-accent-ink">
                          SUGGESTED · from {slotLabel(m.from)}
                        </span>
                        <div className="flex justify-between text-xs">
                          <span className="font-bold text-accent-ink">{c.code}</span>
                          <span className="text-muted">{c.credits} cr</span>
                        </div>
                        <div className="text-[13px] leading-snug">{c.title}</div>
                        <OfferingNote seasons={c.seasonsOffered} />
                      </div>
                    );
                  })}
                </div>
                {/* The finish marker sits right after the term the degree is completed in. */}
                {pt.termId === ev.finishTermId && (
                  <FinishMarker finishes termLabel={t.label} />
                )}
                </Fragment>
              );
            })}
            {!finishes && (
              <FinishMarker
                finishes={false}
                termLabel={
                  unscheduledCount
                    ? `${unscheduledCount} ${unscheduledCount === 1 ? "course" : "courses"} not scheduled`
                    : "Degree not complete"
                }
              />
            )}
          </div>
        </div>
        {unscheduledCount > 0 && (
          <div className="rounded-xl border border-[#f3b8b2] bg-[#fdf1f0] p-3">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[13px] font-bold">
                Unscheduled ({unscheduledCount})
              </h3>
              <Tag tone="blocked" label="Needed to finish" />
            </div>
            <div className="mt-2 flex flex-wrap gap-2.5">
              {plan.unscheduled.map((id) => {
                const c = courseById.get(id)!;
                return (
                  <div
                    key={id}
                    className="w-44 rounded-lg border border-line bg-white px-3 py-2"
                  >
                    <div className="flex justify-between text-xs">
                      <span className="font-bold">{c.code}</span>
                      <span className="text-muted">{c.credits} cr</span>
                    </div>
                    <div className="text-[13px] leading-snug">{c.title}</div>
                    <OfferingNote seasons={c.seasonsOffered} />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-line bg-white p-5">
          <h2 className="text-sm font-bold">Degree requirements</h2>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {ev.groups.map((g) => (
              <li key={g.groupId} className="flex justify-between gap-4">
                <span>{g.label}</span>
                <span className={g.met ? "text-good" : "font-semibold text-bad"}>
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

      <CrosswalkPreview />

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
  tone = "normal",
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "normal" | "bad";
}) {
  const bad = tone === "bad";
  return (
    <div className="flex flex-col gap-0.5 border-line sm:border-l sm:pl-4 sm:first:border-l-0 sm:first:pl-0">
      <span className="text-xs text-muted">{label}</span>
      <span className={`text-xl font-bold tracking-tight ${bad ? "text-bad" : ""}`}>{value}</span>
      {sub && (
        <span className={`text-xs ${bad ? "font-semibold text-bad" : "text-muted"}`}>{sub}</span>
      )}
    </div>
  );
}

// ---- Issue banner -------------------------------------------------------------
// Red = something that breaks the plan. Headline first (cause), then what to do.
function IssueBanner({ issues }: { issues: PlanIssue[] }) {
  if (!issues.length) return null;
  return (
    <div role="alert" className="mt-4 rounded-lg border border-[#f3b8b2] bg-[#fdf1f0] px-4 py-3">
      {issues.length > 1 && (
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-bad">
          {issues.length} problems with this plan
        </p>
      )}
      <ul className="flex flex-col gap-2.5">
        {issues.map((i, n) => (
          <li key={n} className="flex items-start gap-2.5">
            <CircleAlert size={18} strokeWidth={2.2} className="mt-0.5 shrink-0 text-bad" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-ink">{i.title}</p>
              <p className="text-sm text-ink-2">{i.message}</p>
            </div>
          </li>
        ))}
      </ul>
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

// Needs review = a low-confidence AI suggestion the student hasn't decided on yet.
const needsReview = (m: Mapping) => m.status === "suggested" && m.confidence < 0.7;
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
              <MappingDecisionButtons m={m} />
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
  if (m.status === "rejected" && !flags.includes("below_min_grade")) out.push({ tone: "blocked", label: "Rejected by you" });
  if (m.status === "accepted") out.push({ tone: "info", label: "Accepted by you" });
  if (m.status === "overridden") out.push({ tone: "info", label: "Changed by you" });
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

// ---- Offering note --------------------------------------------------------------
// Gray (info): explains why a course sits where it does, e.g. "Spring & summer only".
function OfferingNote({ seasons }: { seasons: (typeof DATA.courses)[number]["seasonsOffered"] }) {
  const note = offeringNote(seasons);
  if (!note) return null;
  return (
    <div className="mt-1 flex items-start gap-1 text-[11px] font-medium leading-snug text-muted">
      <CalendarDays size={12} strokeWidth={2.2} className="mt-px shrink-0" aria-hidden="true" />
      {note}
    </div>
  );
}

// ---- Finish marker ------------------------------------------------------------
// Endcap after the finish term, so the board itself shows when the degree is done.
// If the plan can't finish, it sits after the last term in red (breaks the plan).
function FinishMarker({ finishes, termLabel }: { finishes: boolean; termLabel: string }) {
  return (
    <div className="flex w-32 shrink-0 flex-col items-center justify-center gap-2 self-stretch text-center">
      <span
        className={`flex h-10 w-10 items-center justify-center rounded-full ${
          finishes ? "bg-accent-soft text-accent-ink" : "bg-[#fde7e5] text-bad"
        }`}
      >
        {finishes ? (
          <GraduationCap size={20} strokeWidth={2} aria-hidden="true" />
        ) : (
          <CircleAlert size={20} strokeWidth={2} aria-hidden="true" />
        )}
      </span>
      <span
        className={`text-[11px] font-semibold uppercase tracking-wide ${finishes ? "text-accent-ink" : "text-bad"}`}
      >
        {finishes ? "Finish" : "Can't finish yet"}
      </span>
      <span className={`text-[13px] font-bold leading-snug ${finishes ? "text-ink" : "text-bad"}`}>
        {termLabel}
      </span>
    </div>
  );
}

// ---- Accept / reject a transfer match (decisions are saved in the browser) ------------------
function MappingDecisionButtons({ m }: { m: Mapping }) {
  const decide = useCrosswalk((s) => s.decideMapping);
  const decided = useCrosswalk((s) => s.decisions[m.id]);
  const student = useCrosswalk((s) => s.student);
  const [options, setOptions] = useState<AlternativeMatch[] | null>(null);
  const [open, setOpen] = useState(false);
  if (m.flags.includes("below_min_grade")) return null;
  const btn = "inline-flex min-h-8 items-center rounded-md px-2.5 text-xs font-semibold";
  if (decided) {
    return (
      <div className="mt-2">
        <button type="button" className={`${btn} border border-line-strong bg-white text-ink-2`} onClick={() => decide(m.id, null)}>
          Undo decision
        </button>
      </div>
    );
  }
  if (!needsReview(m)) return null;
  const choose = () => {
    setOpen(true);
    if (!options) aiService.suggestAlternatives(student, m.id).then(setOptions);
  };
  return (
    <div className="mt-2 flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={`${btn} bg-accent text-white`} onClick={() => decide(m.id, { status: "accepted" })}>
          Accept
        </button>
        <button type="button" className={`${btn} border border-line-strong bg-white text-ink`} onClick={() => decide(m.id, { status: "rejected" })}>
          Reject
        </button>
        <button type="button" className={`${btn} border border-line-strong bg-white text-ink`} onClick={open ? () => setOpen(false) : choose}>
          {open ? "Hide options" : "Choose a different course"}
        </button>
      </div>
      {open && (
        <div className="rounded-lg border border-line bg-white p-2.5">
          {!options ? (
            <span className="text-xs text-muted">Looking for closer matches…</span>
          ) : options.length === 0 ? (
            <span className="text-xs text-ink-2">
              No closer Northgate match found. Elective credit is the best fit, so Accept keeps it that way.
            </span>
          ) : (
            <ul className="flex flex-col gap-2">
              {options.map((o) => (
                <li key={o.toCourseId ?? "elective"} className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="text-xs font-semibold text-ink">{o.label}</span>
                    <span className="text-xs text-muted">{o.rationale}</span>
                    <ConfidenceChip band={o.band} confidence={o.confidence} />
                  </div>
                  <button
                    type="button"
                    className={`${btn} border border-accent bg-white text-accent-ink`}
                    onClick={() => decide(m.id, { status: "overridden", toCourseId: o.toCourseId })}
                  >
                    Use this
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
