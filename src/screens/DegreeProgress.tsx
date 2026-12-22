// Degree Progress (plan §6b): each requirement group with a progress bar and the status of every
// course in it (completed, transferred, waived, in progress, planned, unscheduled, not in plan),
// plus per-area Gen Ed bars.
import { ArrowRight, CircleAlert, CircleCheck } from "lucide-react";
import { Link } from "../app/router";
import { Card, ProgressBar, RequirementDot, Tag } from "../components/ui";
import { DATA } from "../data";
import { appliedMappings, waivedCourseIds } from "../lib/planEngine";
import { labelOfTermId } from "../lib/terms";
import type { Course, GenEdArea, RequirementGroup, RequirementTag } from "../lib/types";
import { useCrosswalk } from "../state/store";
import { courseById, fmt, plural, useEvaluations } from "./shared";

type Status = "completed" | "transferred" | "waived" | "in_progress" | "planned" | "unscheduled" | "missing";
interface CourseStatus {
  status: Status;
  detail: string;
  credits: number;
}

const STATUS: Record<Status, { label: string; className: string; done: boolean }> = {
  completed: { label: "Completed", className: "bg-[#e6f2eb] text-good", done: true },
  transferred: { label: "Transferred", className: "bg-[#e3f2ef] text-[#0b5d56]", done: true },
  waived: { label: "Waived", className: "bg-[#eef0f3] text-ink-2", done: true },
  in_progress: { label: "In progress", className: "bg-accent-soft text-accent-ink", done: false },
  planned: { label: "Planned", className: "bg-[#f1f3f6] text-ink-2", done: false },
  unscheduled: { label: "Unscheduled", className: "bg-[#fde7e5] text-bad", done: false },
  missing: { label: "Not in plan", className: "bg-[#fde7e5] text-bad", done: false },
};

const AREA_LABEL: Record<GenEdArea, string> = {
  writing: "Writing",
  oral: "Oral communication",
  humanities: "Humanities",
  social: "Social sciences",
  lab: "Lab science",
};

function useStatuses() {
  const student = useCrosswalk((s) => s.student);
  const working = useCrosswalk((s) => s.working);
  const waived = waivedCourseIds(DATA, student);
  const program = DATA.programs.find((p) => p.id === student.programId)!;
  const applied = appliedMappings(student);
  const transferredTo = new Map<string, string>(); // NG course id → Riverbend code
  for (const m of applied) if (m.toCourseId) transferredTo.set(m.toCourseId, courseById.get(m.fromCourseId)?.code ?? "");

  const statusOf = (id: string): CourseStatus => {
    const c = courseById.get(id)!;
    if (waived.has(id)) {
      const note = program.waivers.find((w) => w.courseId === id)?.note ?? "";
      return { status: "waived", detail: note, credits: 0 };
    }
    if (transferredTo.has(id)) {
      const m = applied.find((x) => x.toCourseId === id)!;
      return { status: "transferred", detail: `From ${transferredTo.get(id)}`, credits: m.creditsAwardedSem };
    }
    const rec = student.records.find((r) => r.courseId === id && r.status !== "withdrawn");
    if (rec?.status === "completed")
      return { status: "completed", detail: `${labelOfTermId(rec.termId)} · ${rec.grade?.letter ?? ""}`, credits: c.credits };
    if (rec?.status === "in_progress") return { status: "in_progress", detail: labelOfTermId(rec.termId), credits: c.credits };
    const term = working.terms.find((t) => t.courseIds.includes(id));
    if (term) return { status: "planned", detail: labelOfTermId(term.termId), credits: c.credits };
    if (working.unscheduled.includes(id)) return { status: "unscheduled", detail: "Needs a term", credits: c.credits };
    return { status: "missing", detail: "Add it to a term", credits: c.credits };
  };

  // Every Northgate course the student has or plans, plus elective-only transfers.
  const owned = new Set<string>([
    ...student.records.map((r) => r.courseId).filter((id) => id.startsWith("NG:")),
    ...working.terms.flatMap((t) => t.courseIds),
    ...working.unscheduled,
    ...transferredTo.keys(),
  ]);
  return { student, program, statusOf, owned, applied, working };
}

export function DegreeProgress() {
  const { program, statusOf, owned, applied, student, working } = useStatuses();
  const { ev } = useEvaluations();
  const progressFor = (id: string) => ev.groups.find((g) => g.groupId === id)!;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-bold">{program.name}</span>
            <span className="text-sm text-ink-2">
              {ev.groups.filter((g) => g.met).length} of {ev.groups.length} requirement groups met with your plan ·{" "}
              {fmt(ev.totalCredits)} of {program.totalCredits} credits
            </span>
          </div>
          <Link to="planner" className="inline-flex items-center gap-1 text-sm font-semibold text-accent-ink hover:underline">
            Open your plan <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        {program.groups.map((g) => {
          const p = progressFor(g.id);
          return (
            <Card
              key={g.id}
              title={<GroupTitle group={g} />}
              action={
                p.met ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-good">
                    <CircleCheck size={14} aria-hidden="true" /> Met by plan
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-bad">
                    <CircleAlert size={14} aria-hidden="true" /> Not met
                  </span>
                )
              }
            >
              {g.rule.type === "all_of" && <AllOf ids={g.rule.courseIds} statusOf={statusOf} />}
              {g.rule.type === "credits_from" && (
                <CreditsFrom
                  tag={g.rule.tag}
                  min={g.rule.minCredits}
                  minLevel={g.rule.minLevel ?? 0}
                  owned={owned}
                  statusOf={statusOf}
                />
              )}
              {g.rule.type === "gen_ed_areas" && (
                <GenEd minByArea={g.rule.minByArea} student={student} applied={applied} working={working} />
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function GroupTitle({ group }: { group: RequirementGroup }) {
  const tag = (group.id === "CS_ELECTIVE" ? "CS_ELECTIVE" : group.id) as RequirementTag;
  return (
    <span className="inline-flex items-center gap-2">
      <RequirementDot tag={tag} />
      {group.label}
      <span className="font-normal text-muted">· {group.minCredits} credits</span>
    </span>
  );
}

function Bar({ done, planned, max, unit }: { done: number; planned: number; max: number; unit: string }) {
  return (
    <div className="mb-3 flex flex-col gap-1.5">
      <ProgressBar
        max={max}
        label={`${fmt(done)} ${unit} done, ${fmt(planned)} planned, of ${max}`}
        segments={[
          { value: done, className: "bg-accent", label: "Done" },
          { value: planned, className: "bg-[#c9d6f5]", label: "Planned" },
        ].filter((s) => s.value > 0)}
      />
      <span className="text-xs text-muted">
        <strong className="text-ink">{fmt(done)}</strong> done · <strong className="text-ink">{fmt(planned)}</strong> in progress or
        planned · {max} {unit} needed
      </span>
    </div>
  );
}

function CourseRow({ course, s }: { course: Course; s: CourseStatus }) {
  const st = STATUS[s.status];
  return (
    <li className="flex items-center gap-3 py-1.5 text-sm">
      <span className="w-24 shrink-0 font-semibold">{course.code}</span>
      <span title={course.title} className="min-w-0 flex-1 truncate text-ink-2">{course.title}</span>
      <span title={s.detail} className="hidden w-36 shrink-0 truncate text-right text-xs text-muted sm:block">{s.detail}</span>
      <span className={`w-24 shrink-0 rounded-full px-2 py-0.5 text-center text-xs font-semibold ${st.className}`}>{st.label}</span>
    </li>
  );
}

function AllOf({ ids, statusOf }: { ids: string[]; statusOf: (id: string) => CourseStatus }) {
  const rows = ids.map((id) => ({ c: courseById.get(id)!, s: statusOf(id) }));
  const done = rows.filter((r) => STATUS[r.s.status].done).length;
  const planned = rows.filter((r) => r.s.status === "planned" || r.s.status === "in_progress").length;
  const gaps = rows.filter((r) => r.s.status === "missing" || r.s.status === "unscheduled");
  return (
    <>
      <Bar done={done} planned={planned} max={ids.length} unit="courses" />
      {gaps.length > 0 && (
        <div className="mb-2">
          <Tag tone="blocked" label={`${plural(gaps.length, "course")} without a term`} />
        </div>
      )}
      <ul className="divide-y divide-line">
        {rows.map((r) => (
          <CourseRow key={r.c.id} course={r.c} s={r.s} />
        ))}
      </ul>
    </>
  );
}

function CreditsFrom({
  tag,
  min,
  minLevel,
  owned,
  statusOf,
}: {
  tag: RequirementTag;
  min: number;
  minLevel: number;
  owned: Set<string>;
  statusOf: (id: string) => CourseStatus;
}) {
  const rows = [...owned]
    .map((id) => courseById.get(id)!)
    .filter((c) => c.requirementTags.includes(tag) && c.level >= minLevel)
    .map((c) => ({ c, s: statusOf(c.id) }));
  const done = rows.filter((r) => STATUS[r.s.status].done).reduce((n, r) => n + r.s.credits, 0);
  const planned = rows.filter((r) => r.s.status === "planned" || r.s.status === "in_progress").reduce((n, r) => n + r.s.credits, 0);
  return (
    <>
      <Bar done={done} planned={planned} max={min} unit="credits" />
      {rows.length ? (
        <ul className="divide-y divide-line">
          {rows.map((r) => (
            <CourseRow key={r.c.id} course={r.c} s={r.s} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">No courses chosen yet. Any {minLevel}-level CS elective counts.</p>
      )}
    </>
  );
}

function GenEd({
  minByArea,
  student,
  applied,
  working,
}: {
  minByArea: Record<GenEdArea, number>;
  student: ReturnType<typeof useStatuses>["student"];
  applied: ReturnType<typeof useStatuses>["applied"];
  working: ReturnType<typeof useStatuses>["working"];
}) {
  const done: Partial<Record<GenEdArea, number>> = {};
  const planned: Partial<Record<GenEdArea, number>> = {};
  const add = (bucket: typeof done, area: GenEdArea | undefined, cr: number) => {
    if (area) bucket[area] = (bucket[area] ?? 0) + cr;
  };
  const counted = new Set<string>();
  for (const m of applied) {
    const to = m.toCourseId ? courseById.get(m.toCourseId) : undefined;
    if (to && counted.has(to.id)) continue;
    if (to) counted.add(to.id);
    add(done, to?.genEdArea ?? m.genEdArea, m.creditsAwardedSem);
  }
  for (const r of student.records) {
    const c = courseById.get(r.courseId);
    if (!c || c.institution !== "NG" || r.status === "withdrawn" || counted.has(c.id)) continue;
    counted.add(c.id);
    add(r.status === "completed" ? done : planned, c.genEdArea, c.credits);
  }
  for (const t of working.terms)
    for (const id of t.courseIds) {
      const c = courseById.get(id)!;
      if (counted.has(id)) continue;
      counted.add(id);
      add(planned, c.genEdArea, c.credits);
    }

  return (
    <ul className="flex flex-col gap-3">
      {(Object.keys(minByArea) as GenEdArea[]).map((a) => {
        const d = Math.min(done[a] ?? 0, minByArea[a]);
        const p = Math.min(planned[a] ?? 0, minByArea[a] - d);
        const met = d + p >= minByArea[a] - 0.005;
        return (
          <li key={a} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-semibold">{AREA_LABEL[a]}</span>
              <span className={`text-xs ${met ? "text-muted" : "font-semibold text-bad"}`}>
                {fmt(d + p)} of {minByArea[a]} credits{met ? "" : " · short"}
              </span>
            </div>
            <ProgressBar
              max={minByArea[a]}
              label={`${AREA_LABEL[a]}: ${fmt(d)} done, ${fmt(p)} planned, of ${minByArea[a]}`}
              segments={[
                { value: d, className: "bg-accent", label: "Done" },
                { value: p, className: "bg-[#c9d6f5]", label: "Planned" },
              ].filter((s) => s.value > 0)}
            />
          </li>
        );
      })}
    </ul>
  );
}
