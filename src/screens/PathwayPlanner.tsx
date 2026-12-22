// Pathway Planner (plan §6b): plan summary with metrics vs the original, quick actions, the
// "Ask about your plan" bar, the AI suggestion strip, and the term board.
import { useMemo, useState, type ReactNode } from "react";
import {
  ArrowRight,
  CalendarOff,
  ChevronDown,
  CircleCheck,
  Feather,
  Flag,
  RotateCcw,
  Save,
  Sun,
  Trash2,
  Undo2,
  Zap,
} from "lucide-react";
import { EXAMPLE_QUESTIONS } from "../ai/intents";
import { AiBadge, SuggestionCard, Thinking } from "../components/ai";
import { TermBoard } from "../components/board";
import { Button, Card, IssueBanner, MetricTile, RequirementLegend, Select } from "../components/ui";
import { Link, navigate } from "../app/router";
import { DATA } from "../data";
import type { PlanEvaluation } from "../lib/planEngine";
import { diffPlans, regularTermsBetween } from "../lib/scenarios";
import { isSummer, labelOfTermId, nextNGTerm, orderOfTermId } from "../lib/terms";
import { useCrosswalk } from "../state/store";
import { fmt, MAX_CREDITS, plural, useEvaluations } from "./shared";

export function PathwayPlanner() {
  const { ev, originalEv } = useEvaluations();
  const working = useCrosswalk((s) => s.working);
  const original = useCrosswalk((s) => s.original);
  const suggestion = useCrosswalk((s) => s.suggestion);
  const thinking = useCrosswalk((s) => s.thinking);
  const run = useCrosswalk((s) => s.run);
  const moved = diffPlans(original, working).length;

  return (
    <div className="flex flex-col gap-4">
      <PlanSummary ev={ev} originalEv={originalEv} />
      <Card>
        <div className="flex flex-col gap-5">
          <QuickActions finishTermId={ev.finishTermId} />
          <AskBar />
        </div>
      </Card>
      <SuggestionArea />

      <section aria-labelledby="board-title" className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="board-title" className="text-sm font-bold">
            {working === original ? "Original plan" : working.isOriginal ? "Edited plan (not saved)" : working.name}
            {moved > 0 && <span className="ml-2 font-normal text-muted">· {plural(moved, "course")} moved from the original</span>}
          </h2>
          <div className="flex flex-wrap items-center gap-4">
            <RequirementLegend />
            {moved > 0 && (
              <Link to="compare" className="inline-flex items-center gap-1 text-sm font-semibold text-accent-ink hover:underline">
                Compare with original <ArrowRight size={14} aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
        <p className="text-xs text-muted">
          Drag a course to another term, or use the move button on its card. {suggestion?.ok && !thinking ? "Blue cards show the AI suggestion." : ""}
        </p>
        <TermBoard
          plan={working}
          original={original}
          evaluation={ev}
          suggestion={thinking ? null : suggestion}
          onMove={(courseId, to) => run({ kind: "move", courseId, to })}
          onTurnTermOn={(termId) => run({ kind: "turnTermOn", termId })}
        />
        <IssuesSummary ev={ev} />
      </section>
    </div>
  );
}

// ---- Plan summary --------------------------------------------------------------------------------
function PlanSummary({ ev, originalEv }: { ev: PlanEvaluation; originalEv: PlanEvaluation }) {
  const s = useCrosswalk((x) => x);
  const edited = s.working !== s.original;
  const active = s.scenarios.find((x) => x.id === s.activeScenarioId);
  const [name, setName] = useState("");
  const [naming, setNaming] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const finishDelta = ev.finishTermId && originalEv.finishTermId ? regularTermsBetween(originalEv.finishTermId, ev.finishTermId) : null;
  const finishSub = !ev.finishTermId
    ? s.working.unscheduled.length
      ? `${plural(s.working.unscheduled.length, "course")} not scheduled`
      : "Degree not complete"
    : !edited || finishDelta === null
      ? undefined
      : finishDelta === 0
        ? "Same as original"
        : finishDelta < 0
          ? `${plural(-finishDelta, "term")} sooner than original`
          : `${plural(finishDelta, "term")} later than original`;
  const was = (a: number, b: number, unit = "") => (edited && a !== b ? `was ${fmt(b)}${unit}` : undefined);
  const overMax = ev.metrics.heaviest.credits > MAX_CREDITS;
  const defaultName = ev.finishTermId ? `Finish ${ev.metrics.finishLabel}` : "My plan";

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-sm text-muted">
          Plan
          <Select
            value={s.activeScenarioId ?? ""}
            onChange={(v) => s.openScenario(v || null)}
            options={[{ value: "", label: "Original plan" }, ...s.scenarios.map((x) => ({ value: x.id, label: x.name }))]}
          />
        </label>
        {edited && !active && <span className="text-xs font-semibold text-warn">Edited · not saved</span>}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button size="sm" icon={<Undo2 size={14} aria-hidden="true" />} onClick={s.undo} disabled={!s.history.length}>
            Undo
          </Button>
          <Button size="sm" icon={<RotateCcw size={14} aria-hidden="true" />} onClick={s.resetToOriginal} disabled={!edited}>
            Reset to original
          </Button>
          {active && (
            <>
              <Button size="sm" icon={<Save size={14} aria-hidden="true" />} onClick={() => s.saveActive()}>
                Save “{active.name}”
              </Button>
              <Button
                size="sm"
                variant="quiet"
                icon={<Trash2 size={14} aria-hidden="true" />}
                onClick={() => {
                  if (confirmDelete) {
                    s.deleteScenario(active.id);
                    setConfirmDelete(false);
                  } else setConfirmDelete(true);
                }}
              >
                {confirmDelete ? "Click again to delete" : "Delete"}
              </Button>
            </>
          )}
          {naming ? (
            <form
              className="flex items-center gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                s.saveAs(name.trim() || defaultName);
                setName("");
                setNaming(false);
              }}
            >
              <label htmlFor="plan-name" className="sr-only">
                Plan name
              </label>
              <input
                id="plan-name"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={defaultName}
                className="min-h-8 w-44 rounded-lg border border-line-strong bg-white px-2.5 text-sm"
              />
              <Button size="sm" type="submit" variant="primary">
                Save
              </Button>
              <Button size="sm" variant="quiet" onClick={() => setNaming(false)}>
                Cancel
              </Button>
            </form>
          ) : (
            <Button size="sm" variant="primary" icon={<Save size={14} aria-hidden="true" />} onClick={() => setNaming(true)}>
              Save as new
            </Button>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-5">
        <MetricTile
          label="Projected finish"
          value={ev.metrics.finishLabel}
          tone={!ev.finishTermId ? "bad" : finishDelta && finishDelta < 0 ? "good" : finishDelta && finishDelta > 0 ? "warn" : "normal"}
          sub={finishSub}
        />
        <MetricTile
          label="Terms remaining"
          value={String(ev.metrics.termsRemaining)}
          sub={was(ev.metrics.termsRemaining, originalEv.metrics.termsRemaining)}
        />
        <MetricTile
          label="Avg credits / term"
          value={fmt(ev.metrics.avgCreditsPerTerm)}
          sub={was(ev.metrics.avgCreditsPerTerm, originalEv.metrics.avgCreditsPerTerm)}
        />
        <MetricTile
          label="Heaviest term"
          value={`${ev.metrics.heaviest.credits} cr`}
          tone={overMax ? "bad" : "normal"}
          sub={overMax ? `${ev.metrics.heaviest.label} · over the ${MAX_CREDITS} max` : ev.metrics.heaviest.label}
        />
        <MetricTile
          label="Summers used"
          value={String(ev.metrics.summersUsed)}
          sub={was(ev.metrics.summersUsed, originalEv.metrics.summersUsed)}
        />
      </div>
      <IssueBanner issues={ev.issues} className="mt-4" />
    </Card>
  );
}

// ---- Quick actions ------------------------------------------------------------------------------------
function QuickActions({ finishTermId }: { finishTermId: string | null }) {
  const working = useCrosswalk((s) => s.working);
  const suggest = useCrosswalk((s) => s.suggest);
  const thinking = useCrosswalk((s) => s.thinking);

  const planTerms = working.terms.map((t) => t.termId);
  const withCourses = working.terms.filter((t) => t.courseIds.length).map((t) => t.termId);
  const regular = planTerms.filter((t) => !isSummer(t) && !working.offTermIds.includes(t));
  const summers = planTerms.filter((t) => isSummer(t));
  const finishOptions = useMemo(() => {
    const out: string[] = [];
    let t = nextNGTerm(DATA.currentTermId);
    while (out.length < 8) {
      if (!isSummer(t)) out.push(t);
      t = nextNGTerm(t);
    }
    return out;
  }, []);
  const lastRegular = [...planTerms].reverse().find((t) => !isSummer(t));
  const defaultFinish = finishTermId
    ? finishOptions.filter((t) => orderOfTermId(t) < orderOfTermId(finishTermId)).pop() ?? finishOptions[0]
    : lastRegular ?? finishOptions[0];

  const [finish, setFinish] = useState("");
  const [summer, setSummer] = useState("");
  const [light, setLight] = useState("");
  const [off, setOff] = useState("");
  const pick = (v: string, opts: string[], fallback?: string) =>
    opts.includes(v) ? v : fallback && opts.includes(fallback) ? fallback : opts[0] ?? "";
  const ft = pick(finish, finishOptions, defaultFinish);
  const st = pick(summer, summers);
  const lt = pick(light, withCourses);
  const ot = pick(off, regular);

  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-sm font-bold">Quick actions</h2>
      <div className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <ActionGroup icon={<Flag size={14} />} label="Finish by">
          <TermSelect value={ft} options={finishOptions} onChange={setFinish} label="Finish by term" />
          <GoButton disabled={thinking} onClick={() => suggest({ kind: "finishBy", termId: ft })} />
        </ActionGroup>
        <ActionGroup icon={<Zap size={14} />} label="Finish sooner">
          <span className="flex min-h-10 min-w-0 flex-1 items-center truncate rounded-lg bg-ground px-3 text-sm whitespace-nowrap text-muted">
            Earliest term
          </span>
          <GoButton disabled={thinking} onClick={() => suggest({ kind: "finishSooner" })} />
        </ActionGroup>
        <ActionGroup icon={<Sun size={14} />} label="Use summer">
          <TermSelect value={st} options={summers} onChange={setSummer} label="Summer term" />
          <GoButton disabled={!st || thinking} onClick={() => suggest({ kind: "useSummer", termId: st })} />
        </ActionGroup>
        <ActionGroup icon={<Feather size={14} />} label="Lighter term">
          <TermSelect value={lt} options={withCourses} onChange={setLight} label="Term to lighten" />
          <GoButton disabled={!lt || thinking} onClick={() => suggest({ kind: "lighterTerm", termId: lt })} />
        </ActionGroup>
        <ActionGroup icon={<CalendarOff size={14} />} label="Take a term off">
          <TermSelect value={ot} options={regular} onChange={setOff} label="Term to take off" />
          <GoButton disabled={!ot || thinking} onClick={() => suggest({ kind: "takeTermOff", termId: ot })} />
        </ActionGroup>
      </div>
    </div>
  );
}

function ActionGroup({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex min-w-0 flex-col gap-1.5">
      <span className="flex items-center gap-1.5 text-sm font-semibold text-ink">
        <span className="text-muted" aria-hidden="true">
          {icon}
        </span>
        {label}
      </span>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}

function TermSelect({ value, options, onChange, label }: { value: string; options: string[]; onChange: (v: string) => void; label: string }) {
  return (
    <Select
      fullWidth
      ariaLabel={label}
      value={value}
      disabled={!options.length}
      onChange={onChange}
      options={options.map((t) => ({ value: t, label: labelOfTermId(t) }))}
    />
  );
}

function GoButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="min-h-10 shrink-0 rounded-lg bg-accent px-3.5 text-sm font-semibold text-white hover:bg-accent-ink disabled:opacity-40"
    >
      Go
    </button>
  );
}

// ---- Ask bar ----------------------------------------------------------------------------------------
function AskBar() {
  const ask = useCrosswalk((s) => s.ask);
  const answer = useCrosswalk((s) => s.answer);
  const thinking = useCrosswalk((s) => s.thinking);
  const [q, setQ] = useState("");
  const go = (text: string) => {
    setQ(text);
    ask(text);
  };
  const chips = answer?.examples ?? EXAMPLE_QUESTIONS.slice(0, 4);
  return (
    <div className="flex flex-col gap-2">
      <form
        className="flex items-center gap-2 rounded-lg border border-line-strong bg-white py-1 pr-1 pl-3 focus-within:border-accent"
        onSubmit={(e) => {
          e.preventDefault();
          ask(q);
        }}
      >
        <AiBadge />
        <label htmlFor="ask" className="sr-only">
          Ask about your plan
        </label>
        <input
          id="ask"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Ask about your plan, e.g. Can I finish by Fall 2028?"
          className="min-h-9 min-w-0 flex-1 bg-transparent text-sm text-ink outline-none"
        />
        <button type="submit" disabled={thinking} className="min-h-9 rounded-md bg-accent px-4 text-sm font-semibold text-white disabled:opacity-40">
          Ask
        </button>
      </form>
      {!thinking && answer && (
        <p className="text-sm text-ink">
          <span className="font-semibold">You asked:</span> “{answer.text}” <span className="text-ink-2">· {answer.reply}</span>
        </p>
      )}
      {(!answer || answer.examples) && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          Try:
          {chips.map((x) => (
            <button
              key={x}
              type="button"
              onClick={() => go(x)}
              className="min-h-8 rounded-full border border-line-strong bg-white px-3 text-xs text-ink hover:bg-ground"
            >
              {x}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---- AI suggestion strip and the "applied" state ------------------------------------------------------
function SuggestionArea() {
  const s = useCrosswalk((x) => x);
  if (s.thinking) return <Thinking />;
  if (s.suggestion)
    return (
      <SuggestionCard
        suggestion={s.suggestion}
        onAcceptMove={s.acceptMove}
        onRejectMove={s.rejectMove}
        onAcceptAll={s.acceptAll}
        onDismiss={s.dismissSuggestion}
        onTryAlternative={s.suggestion.alternative ? () => s.suggest(s.suggestion!.alternative!) : undefined}
      />
    );
  if (s.applied)
    return (
      <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white px-4 py-3 text-sm">
        <CircleCheck size={18} className="text-good" aria-hidden="true" />
        <p className="flex-1 text-ink">
          <strong>{plural(s.applied.count, "change")} applied.</strong> You'd finish in <strong>{s.applied.finishLabel}</strong>.
        </p>
        <Button size="sm" variant="primary" onClick={() => navigate("compare")}>
          Compare with original →
        </Button>
        <Button size="sm" icon={<Undo2 size={14} aria-hidden="true" />} onClick={s.undo}>
          Undo
        </Button>
      </div>
    );
  return null;
}

// ---- Issues summary under the board -------------------------------------------------------------------
function IssuesSummary({ ev }: { ev: PlanEvaluation }) {
  const [open, setOpen] = useState(false);
  if (!ev.issues.length)
    return (
      <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-good">
        <CircleCheck size={16} aria-hidden="true" /> No issues found
      </p>
    );
  return (
    <div className="mt-1 rounded-xl border border-[#f3b8b2] bg-white">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-4 py-2.5 text-sm font-semibold text-bad"
      >
        Issues ({ev.issues.length})
        <ChevronDown size={16} className={`transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && (
        <ul className="flex flex-col gap-2 border-t border-line px-4 py-3 text-sm">
          {ev.issues.map((i, n) => (
            <li key={n}>
              <span className="font-semibold text-ink">{i.title}.</span> <span className="text-ink-2">{i.message}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
