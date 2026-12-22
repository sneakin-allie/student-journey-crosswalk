// The term board (plan §6b, Pathway Planner): fixed-width term columns, draggable course cards
// (dnd-kit), a "Move to…" menu on every card for keyboard users, suggestion previews, the finish
// marker, an "Add a term" drop column, and the unscheduled tray.
import { useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { ArrowRightLeft, CalendarOff, CircleAlert, GripVertical, Plus } from "lucide-react";
import { DATA } from "../data";
import type { PlanEvaluation, PlanIssue, TermSummary } from "../lib/planEngine";
import { UNSCHEDULED, diffPlans } from "../lib/scenarios";
import { isSummer, labelOfTermId, nextNGTerm, orderOfTermId } from "../lib/terms";
import type { Course, DegreePlan } from "../lib/types";
import type { PlanSuggestion } from "../ai/types";
import { FinishMarker, OfferingNote, RequirementLabel, Tag, requirementOf } from "./ui";

const courseById = new Map(DATA.courses.map((c) => [c.id, c]));
const MAX = DATA.institutions.find((i) => i.id === "NG")!.maxCreditsPerTerm;
const ADD_TERM = "add-term";
const slotLabel = (s: string) => (s === UNSCHEDULED ? "Unscheduled" : labelOfTermId(s));

export interface BoardProps {
  plan: DegreePlan;
  original: DegreePlan;
  evaluation: PlanEvaluation;
  suggestion: PlanSuggestion | null;
  onMove: (courseId: string, to: string) => void;
  onTurnTermOn: (termId: string) => void;
}

export function TermBoard({ plan, original, evaluation: ev, suggestion, onMove, onTurnTermOn }: BoardProps) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const [dragging, setDragging] = useState<string | null>(null);

  const movedFrom = new Map(diffPlans(original, plan).map((m) => [m.courseId, m.from]));
  const pending = suggestion?.ok ? suggestion.moves : [];
  const leaving = new Map(pending.map((m) => [m.courseId, m.to]));
  const arriving = new Map<string, { courseId: string; from: string }[]>();
  for (const m of pending) arriving.set(m.to, [...(arriving.get(m.to) ?? []), m]);
  const creditsIn = (p: DegreePlan, termId: string) =>
    (p.terms.find((t) => t.termId === termId)?.courseIds ?? []).reduce((n, id) => n + (courseById.get(id)?.credits ?? 0), 0);

  const termIds = [
    ...new Set([...plan.terms.map((t) => t.termId), ...(pending.length ? suggestion!.plan.terms.map((t) => t.termId) : [])]),
  ].sort((a, b) => orderOfTermId(a) - orderOfTermId(b));
  const lastTerm = termIds[termIds.length - 1] ?? nextNGTerm(DATA.currentTermId);
  const moveTargets = [...termIds, nextNGTerm(lastTerm)];

  const issuesByCard = new Map<string, PlanIssue[]>();
  for (const i of ev.issues) {
    if (!i.termId || !i.courseId) continue;
    const k = `${i.termId}|${i.courseId}`;
    issuesByCard.set(k, [...(issuesByCard.get(k) ?? []), i]);
  }

  const dropLabel = (id: string) => (id === ADD_TERM ? `a new term, ${labelOfTermId(nextNGTerm(lastTerm))}` : slotLabel(id));
  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null);
    const id = String(e.active.id);
    const over = e.over?.id ? String(e.over.id) : null;
    if (!over) return;
    const to = over === ADD_TERM ? nextNGTerm(lastTerm) : over;
    const from = plan.unscheduled.includes(id) ? UNSCHEDULED : plan.terms.find((t) => t.courseIds.includes(id))?.termId;
    if (to !== from) onMove(id, to);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={(e) => setDragging(String(e.active.id))}
      onDragCancel={() => setDragging(null)}
      onDragEnd={onDragEnd}
      accessibility={{
        announcements: {
          onDragStart: ({ active }) => `Picked up ${courseById.get(String(active.id))?.code}.`,
          onDragOver: ({ active, over }) =>
            over ? `${courseById.get(String(active.id))?.code} is over ${dropLabel(String(over.id))}.` : "Not over a term.",
          onDragEnd: ({ active, over }) =>
            over ? `${courseById.get(String(active.id))?.code} moved to ${dropLabel(String(over.id))}.` : "Move cancelled.",
          onDragCancel: () => "Move cancelled.",
        },
      }}
    >
      <div className="overflow-x-auto pb-2">
        <div className="flex min-w-max gap-2.5">
          {termIds.map((termId) => {
            const courseIds = plan.terms.find((t) => t.termId === termId)?.courseIds ?? [];
            const t: TermSummary = ev.terms.find((x) => x.termId === termId) ?? {
              termId,
              label: labelOfTermId(termId),
              isSummer: isSummer(termId),
              isOff: false,
              credits: 0,
              load: "No courses",
            };
            const after = pending.length ? creditsIn(suggestion!.plan, termId) : t.credits;
            return (
              <div key={termId} className="flex">
                <TermColumn summary={t} creditsAfter={after} onTurnOn={() => onTurnTermOn(termId)}>
                  {courseIds.map((id) => {
                    const goingTo = leaving.get(id);
                    return goingTo ? (
                      <LeavingCard key={id} course={courseById.get(id)!} to={goingTo} />
                    ) : (
                      <CourseCard
                        key={id}
                        course={courseById.get(id)!}
                        from={termId}
                        movedFrom={movedFrom.get(id)}
                        problems={issuesByCard.get(`${termId}|${id}`) ?? []}
                        targets={moveTargets}
                        onMove={onMove}
                      />
                    );
                  })}
                  {(arriving.get(termId) ?? []).map((m) => (
                    <GhostCard key={`ghost-${m.courseId}`} course={courseById.get(m.courseId)!} from={m.from} />
                  ))}
                </TermColumn>
                {termId === ev.finishTermId && <FinishMarker finishes termLabel={t.label} />}
              </div>
            );
          })}
          {!ev.finishTermId && (
            <FinishMarker
              finishes={false}
              termLabel={
                plan.unscheduled.length
                  ? `${plan.unscheduled.length} ${plan.unscheduled.length === 1 ? "course" : "courses"} not scheduled`
                  : "Degree not complete"
              }
            />
          )}
          <AddTermColumn termLabel={labelOfTermId(nextNGTerm(lastTerm))} active={dragging !== null} />
        </div>
      </div>

      <UnscheduledTray courseIds={plan.unscheduled} targets={moveTargets} onMove={onMove} dragging={dragging !== null} />

      <DragOverlay dropAnimation={null}>
        {dragging && courseById.get(dragging) ? (
          <div className="w-44 rotate-2 rounded-lg border-2 border-accent bg-white px-3 py-2 shadow-lg">
            <CardBody course={courseById.get(dragging)!} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function TermColumn({
  summary: t,
  creditsAfter,
  onTurnOn,
  children,
}: {
  summary: TermSummary;
  creditsAfter: number;
  onTurnOn: () => void;
  children: React.ReactNode;
}) {
  const { isOver, setNodeRef } = useDroppable({ id: t.termId, disabled: t.isOff });
  const over = t.credits > MAX || creditsAfter > MAX;
  const base = over
    ? "border-2 border-bad bg-[#fdf1f0]"
    : t.isOff
      ? "border border-line bg-[#f3f4f6]"
      : t.isSummer
        ? "border border-line bg-white"
        : "border border-line bg-[#eef1f5]";
  return (
    <div
      ref={setNodeRef}
      aria-label={`${t.label}, ${t.credits} credits`}
      className={`flex w-44 flex-col gap-2 rounded-xl p-2.5 transition-shadow ${base} ${isOver ? "ring-2 ring-accent ring-offset-1" : ""}`}
    >
      <div className="flex items-baseline justify-between">
        <span className="text-[13px] font-bold">{t.label}</span>
        <span className={`text-xs font-semibold ${over ? "text-bad" : "text-ink-2"}`}>
          {creditsAfter !== t.credits ? `${t.credits} → ${creditsAfter}` : t.credits} cr
        </span>
      </div>
      <LoadMeter credits={creditsAfter} />
      {over ? (
        <span>
          <Tag tone="blocked" label={`Over max (${MAX})`} />
        </span>
      ) : t.isOff ? (
        <div className="flex flex-col items-start gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted">
            <CalendarOff size={12} aria-hidden="true" /> Term off
          </span>
          <button type="button" onClick={onTurnOn} className="text-xs font-semibold text-accent-ink hover:underline">
            Turn back on
          </button>
        </div>
      ) : (
        <span className="text-[11px] font-semibold text-muted">{t.load}</span>
      )}
      {children}
    </div>
  );
}

/** Credits out of the 18 max; red past it. */
function LoadMeter({ credits }: { credits: number }) {
  const pct = Math.min(100, (credits / MAX) * 100);
  const color = credits > MAX ? "bg-bad" : "bg-accent";
  return (
    <div aria-hidden="true" className="h-1.5 w-full overflow-hidden rounded-full bg-[#e3e6eb]">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function CardBody({ course: c, muted = false }: { course: Course; muted?: boolean }) {
  return (
    <>
      <div className="flex justify-between text-xs">
        <span className={`font-bold ${muted ? "text-muted line-through" : ""}`}>{c.code}</span>
        <span className="text-muted">{c.credits} cr</span>
      </div>
      <div className={`text-[13px] leading-snug ${muted ? "text-muted" : ""}`}>{c.title}</div>
    </>
  );
}

function CourseCard({
  course: c,
  from,
  movedFrom,
  problems,
  targets,
  onMove,
}: {
  course: Course;
  from: string;
  movedFrom?: string;
  problems: PlanIssue[];
  targets: string[];
  onMove: (courseId: string, to: string) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: c.id });
  const border = problems.length ? "border-2 border-bad" : movedFrom ? "border-2 border-accent" : "border border-line";
  return (
    <div
      ref={setNodeRef}
      className={`relative rounded-lg bg-white px-3 py-2 ${border} ${isDragging ? "opacity-40" : ""}`}
    >
      <div className="flex items-start gap-1">
        <button
          type="button"
          {...listeners}
          {...attributes}
          aria-label={`Drag ${c.code}`}
          className="-ml-1.5 mt-px cursor-grab rounded p-0.5 text-[#9aa3b2] hover:text-ink-2 active:cursor-grabbing"
        >
          <GripVertical size={14} aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <CardBody course={c} />
        </div>
        <MoveMenu courseId={c.id} code={c.code} from={from} targets={targets} onMove={onMove} />
      </div>
      <div className="mt-1">
        <RequirementLabel tag={requirementOf(c.requirementTags)} />
      </div>
      <OfferingNote seasons={c.seasonsOffered} />
      {movedFrom && <div className="mt-1 text-[11px] font-semibold text-accent-ink">Moved from {slotLabel(movedFrom)}</div>}
      {problems.map((i) => (
        <div key={i.kind} className="mt-1.5 flex items-start gap-1 text-[11px] leading-snug font-semibold text-bad">
          <CircleAlert size={12} strokeWidth={2.4} className="mt-px shrink-0" aria-hidden="true" />
          {i.title}
        </div>
      ))}
    </div>
  );
}

/** Keyboard-friendly alternative to dragging: a native select behind a small icon. */
function MoveMenu({
  courseId,
  code,
  from,
  targets,
  onMove,
}: {
  courseId: string;
  code: string;
  from: string;
  targets: string[];
  onMove: (courseId: string, to: string) => void;
}) {
  return (
    <span
      title="Move to…"
      className="relative -mr-1.5 mt-px inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[#9aa3b2] focus-within:text-accent-ink focus-within:ring-2 focus-within:ring-accent hover:bg-ground hover:text-ink-2"
    >
      <ArrowRightLeft size={13} aria-hidden="true" />
      <select
        aria-label={`Move ${code} to`}
        value=""
        onChange={(e) => e.target.value && onMove(courseId, e.target.value)}
        className="absolute inset-0 cursor-pointer appearance-none opacity-0"
      >
        <option value="">Move to…</option>
        {targets
          .filter((t) => t !== from)
          .map((t) => (
            <option key={t} value={t}>
              {labelOfTermId(t)}
            </option>
          ))}
        {from !== UNSCHEDULED && <option value={UNSCHEDULED}>Unscheduled</option>}
      </select>
    </span>
  );
}

function LeavingCard({ course, to }: { course: Course; to: string }) {
  return (
    <div className="rounded-lg border border-line bg-ground px-3 py-2">
      <span className="mb-1 inline-block rounded bg-[#eef0f3] px-1.5 py-0.5 text-[10px] font-semibold text-muted">
        Moves to {slotLabel(to)}
      </span>
      <CardBody course={course} muted />
    </div>
  );
}

function GhostCard({ course, from }: { course: Course; from: string }) {
  return (
    <div className="rounded-lg border-2 border-accent bg-[#f5f8fe] px-3 py-2">
      <span className="mb-1 inline-block rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-accent-ink">
        SUGGESTED · from {slotLabel(from)}
      </span>
      <CardBody course={course} />
      <OfferingNote seasons={course.seasonsOffered} />
    </div>
  );
}

function AddTermColumn({ termLabel, active }: { termLabel: string; active: boolean }) {
  const { isOver, setNodeRef } = useDroppable({ id: ADD_TERM });
  return (
    <div
      ref={setNodeRef}
      className={`flex w-36 shrink-0 flex-col items-center justify-center gap-1.5 self-stretch rounded-xl border p-3 text-center text-xs transition-colors ${
        isOver ? "border-accent bg-accent-soft text-accent-ink" : active ? "border-line-strong bg-white text-ink-2" : "border-line bg-transparent text-muted"
      }`}
    >
      <Plus size={16} aria-hidden="true" />
      <span className="font-semibold">Add a term</span>
      <span>Drop a course here to add {termLabel}</span>
    </div>
  );
}

function UnscheduledTray({
  courseIds,
  targets,
  onMove,
  dragging,
}: {
  courseIds: string[];
  targets: string[];
  onMove: (courseId: string, to: string) => void;
  dragging: boolean;
}) {
  const { isOver, setNodeRef } = useDroppable({ id: UNSCHEDULED });
  const has = courseIds.length > 0;
  return (
    <div
      ref={setNodeRef}
      className={`mt-2 rounded-xl border p-3 ${
        has ? "border-[#f3b8b2] bg-[#fdf1f0]" : "border-line bg-white"
      } ${isOver ? "ring-2 ring-accent ring-offset-1" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[13px] font-bold">Unscheduled ({courseIds.length})</h3>
        {has ? (
          <Tag tone="blocked" label="Needed to finish" />
        ) : (
          <span className="text-xs text-muted">
            {dragging ? "Drop here to take a course out of the plan." : "Every remaining course is in a term. Drag a card here to unschedule it."}
          </span>
        )}
      </div>
      {has && (
        <div className="mt-2 flex flex-wrap gap-2.5">
          {courseIds.map((id) => (
            <div key={id} className="w-44">
              <CourseCard course={courseById.get(id)!} from={UNSCHEDULED} problems={[]} targets={targets} onMove={onMove} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
