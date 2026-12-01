// Phase 2 preview controls: run plan actions, undo, and save scenarios.
// A stand-in for the Phase 4 Quick actions + Plan summary. Copy follows the plan's UI rules.
import { useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarOff,
  Feather,
  Flag,
  Info,
  RotateCcw,
  Save,
  Sun,
  Trash2,
  TriangleAlert,
  Undo2,
} from "lucide-react";
import { DATA } from "../data";
import { evaluatePlan } from "../lib/planEngine";
import { UNSCHEDULED } from "../lib/scenarios";
import { isSummer, labelOfTermId, nextNGTerm, orderOfTermId } from "../lib/terms";
import { useCrosswalk } from "../state/store";

const termLabel = (id: string) => (id === UNSCHEDULED ? "Unscheduled" : labelOfTermId(id));

export function PlanActions() {
  const student = useCrosswalk((s) => s.student);
  const working = useCrosswalk((s) => s.working);
  const original = useCrosswalk((s) => s.original);
  const history = useCrosswalk((s) => s.history);
  const scenarios = useCrosswalk((s) => s.scenarios);
  const activeScenarioId = useCrosswalk((s) => s.activeScenarioId);
  const lastResult = useCrosswalk((s) => s.lastResult);
  const { run, undo, resetToOriginal, saveAs, saveActive, openScenario, deleteScenario } = useCrosswalk((s) => s);

  const courseCode = (id: string) => DATA.courses.find((c) => c.id === id)?.code ?? id;
  const finishId = useMemo(() => evaluatePlan(DATA, student, working).finishTermId, [student, working]);

  // Term choices
  const planTerms = working.terms.map((t) => t.termId);
  const withCourses = working.terms.filter((t) => t.courseIds.length).map((t) => t.termId);
  const regularInPlan = planTerms.filter((t) => !isSummer(t) && !working.offTermIds.includes(t));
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
  // Default: one term sooner than the current finish; if the plan doesn't finish, its last fall/spring term.
  const lastRegular = [...planTerms].reverse().find((t) => !isSummer(t));
  const defaultFinish = finishId
    ? finishOptions.filter((t) => orderOfTermId(t) < orderOfTermId(finishId)).pop() ?? finishOptions[0]
    : lastRegular ?? finishOptions[0];

  const [finishTerm, setFinishTerm] = useState<string>("");
  const [summerTerm, setSummerTerm] = useState<string>("");
  const [lightTerm, setLightTerm] = useState<string>("");
  const [offTerm, setOffTerm] = useState<string>("");
  const [name, setName] = useState("");
  const pick = (value: string, options: string[], fallback?: string) =>
    options.includes(value) ? value : fallback && options.includes(fallback) ? fallback : options[0] ?? "";

  const ft = pick(finishTerm, finishOptions, defaultFinish);
  const st = pick(summerTerm, summers);
  const lt = pick(lightTerm, withCourses);
  const ot = pick(offTerm, regularInPlan);
  const edited = working !== original;
  const active = scenarios.find((s) => s.id === activeScenarioId);

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold">Plan actions</h2>
        <span className="text-xs text-muted">Phase 2 preview controls · the real Quick actions arrive in Phase 4</span>
      </div>

      <div className="flex flex-wrap gap-2">
        <ActionGroup icon={<Flag size={14} />} label="Finish by">
          <TermSelect value={ft} options={finishOptions} onChange={setFinishTerm} label="Finish by term" />
          <GoButton onClick={() => run({ kind: "finishBy", termId: ft })} />
        </ActionGroup>
        <ActionGroup icon={<Sun size={14} />} label="Use summer">
          <TermSelect value={st} options={summers} onChange={setSummerTerm} label="Summer term" />
          <GoButton disabled={!st} onClick={() => run({ kind: "useSummer", termId: st })} />
        </ActionGroup>
        <ActionGroup icon={<Feather size={14} />} label="Lighter term">
          <TermSelect value={lt} options={withCourses} onChange={setLightTerm} label="Term to lighten" />
          <GoButton disabled={!lt} onClick={() => run({ kind: "lighterTerm", termId: lt })} />
        </ActionGroup>
        <ActionGroup icon={<CalendarOff size={14} />} label="Take a term off">
          <TermSelect value={ot} options={regularInPlan} onChange={setOffTerm} label="Term to take off" />
          <GoButton disabled={!ot} onClick={() => run({ kind: "takeTermOff", termId: ot })} />
        </ActionGroup>
      </div>

      {lastResult && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-3 text-sm ${
            lastResult.ok ? "border-line bg-ground" : "border-[#f2d29b] bg-[#fff6e5]"
          }`}
        >
          <div className="flex items-start gap-2">
            {lastResult.ok ? (
              <Info size={16} className="mt-0.5 shrink-0 text-accent-ink" aria-hidden="true" />
            ) : (
              <TriangleAlert size={16} className="mt-0.5 shrink-0 text-warn" aria-hidden="true" />
            )}
            <div className="flex flex-col gap-1">
              {!lastResult.ok && lastResult.reason && <p className="font-semibold text-ink">{lastResult.reason}</p>}
              {lastResult.summary && <p className="text-ink-2">{lastResult.summary}</p>}
              {lastResult.moves.length > 0 && (
                <ul className="mt-1 flex flex-col gap-0.5 text-[13px] text-ink-2">
                  {lastResult.moves.map((m) => (
                    <li key={m.courseId} className="flex items-center gap-1.5">
                      <span className="font-semibold text-ink">{courseCode(m.courseId)}</span>
                      {termLabel(m.from)}
                      <ArrowRight size={12} aria-hidden="true" />
                      <span className="font-semibold text-accent-ink">{termLabel(m.to)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <label className="flex items-center gap-2 text-sm text-muted">
          Plan
          <select
            className="min-h-9 rounded-lg border border-line-strong bg-white px-2 text-sm font-semibold text-ink"
            value={activeScenarioId ?? ""}
            onChange={(e) => openScenario(e.target.value || null)}
          >
            <option value="">Original plan</option>
            {scenarios.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <SmallButton onClick={undo} disabled={!history.length} icon={<Undo2 size={14} />}>
          Undo
        </SmallButton>
        <SmallButton onClick={resetToOriginal} disabled={!edited} icon={<RotateCcw size={14} />}>
          Reset to original
        </SmallButton>
        {active && (
          <>
            <SmallButton onClick={() => saveActive()} icon={<Save size={14} />}>
              Save “{active.name}”
            </SmallButton>
            <SmallButton onClick={() => deleteScenario(active.id)} icon={<Trash2 size={14} />}>
              Delete
            </SmallButton>
          </>
        )}
        <form
          className="ml-auto flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            saveAs(name || suggestName(lastResult?.summary));
            setName("");
          }}
        >
          <label className="sr-only" htmlFor="scenario-name">
            Scenario name
          </label>
          <input
            id="scenario-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name this plan"
            className="min-h-9 w-44 rounded-lg border border-line-strong bg-white px-3 text-sm"
          />
          <SmallButton type="submit" icon={<Save size={14} />} primary>
            Save as new
          </SmallButton>
        </form>
      </div>
    </section>
  );
}

function suggestName(summary?: string) {
  const m = summary?.match(/finish in (\w+ \d{4})/);
  return m ? `Finish by ${m[1]}` : "My plan";
}

function ActionGroup({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 rounded-lg border border-line-strong bg-white py-1 pr-1 pl-2.5">
      <span className="flex items-center gap-1.5 text-sm font-semibold text-ink">
        <span className="text-muted" aria-hidden="true">
          {icon}
        </span>
        {label}
      </span>
      {children}
    </div>
  );
}

function TermSelect({
  value,
  options,
  onChange,
  label,
}: {
  value: string;
  options: string[];
  onChange: (v: string) => void;
  label: string;
}) {
  return (
    <select
      aria-label={label}
      className="min-h-8 rounded-md border border-line bg-ground px-1.5 text-sm text-ink"
      value={value}
      disabled={!options.length}
      onChange={(e) => onChange(e.target.value)}
    >
      {options.map((t) => (
        <option key={t} value={t}>
          {labelOfTermId(t)}
        </option>
      ))}
    </select>
  );
}

function GoButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="min-h-8 rounded-md bg-accent px-3 text-sm font-semibold text-white disabled:opacity-40"
    >
      Go
    </button>
  );
}

function SmallButton({
  children,
  icon,
  onClick,
  disabled,
  primary,
  type = "button",
}: {
  children: React.ReactNode;
  icon?: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  primary?: boolean;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold disabled:opacity-40 ${
        primary ? "bg-accent text-white" : "border border-line-strong bg-white text-ink"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}
