// Compare plans (plan §6b): the original plan next to the edited one — metric deltas, a per-term
// credits chart (with a table view), both timelines with moved courses highlighted, and the change list.
import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, GraduationCap, Save, Table, ChartColumn } from "lucide-react";
import { Link, navigate } from "../app/router";
import { Button, Card, MetricTile } from "../components/ui";
import { DATA } from "../data";
import type { PlanEvaluation } from "../lib/planEngine";
import { comparePlans, type Move } from "../lib/scenarios";
import { labelOfTermId, orderOfTermId } from "../lib/terms";
import type { DegreePlan } from "../lib/types";
import { useCrosswalk } from "../state/store";
import { codeOf, courseById, fmt, MAX_CREDITS, plural, slotLabel } from "./shared";

const ORIGINAL = "#f47230";
const EDITED = "#257de0";

export function Compare() {
  const student = useCrosswalk((s) => s.student);
  const working = useCrosswalk((s) => s.working);
  const original = useCrosswalk((s) => s.original);
  const cmp = useMemo(() => comparePlans(DATA, student, original, working), [student, original, working]);

  if (!cmp.moves.length) {
    return (
      <Card>
        <p className="text-sm text-ink-2">Your plan matches the original, so there's nothing to compare yet.</p>
        <div className="mt-3">
          <Link to="planner" className="inline-flex items-center gap-1 text-sm font-semibold text-accent-ink hover:underline">
            <ArrowLeft size={14} aria-hidden="true" /> Back to the planner
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <CompareActions plan={working} />
      <Metrics a={cmp.original} b={cmp.edited} delta={cmp.finishTermsDelta} />
      <CreditsChart original={original} edited={working} a={cmp.original} b={cmp.edited} />
      <Card title="Side by side">
        <div className="flex flex-col gap-4">
          <Timeline label="Original plan" plan={original} ev={cmp.original} moves={cmp.moves} side="original" />
          <Timeline label="Edited plan" plan={working} ev={cmp.edited} moves={cmp.moves} side="edited" />
        </div>
      </Card>
      <Card title={`Changes (${cmp.moves.length})`}>
        <ul className="divide-y divide-line">
          {cmp.moves.map((m) => (
            <li key={m.courseId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
              <span className="w-24 font-semibold">{codeOf(m.courseId)}</span>
              <span className="min-w-40 flex-1 text-ink-2">{courseById.get(m.courseId)?.title}</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="text-muted">{slotLabel(m.from)}</span>
                <ArrowRight size={14} className="text-muted" aria-hidden="true" />
                <span className="font-semibold text-accent-ink">{slotLabel(m.to)}</span>
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function CompareActions({ plan }: { plan: DegreePlan }) {
  const s = useCrosswalk((x) => x);
  const active = s.scenarios.find((x) => x.id === s.activeScenarioId);
  const [name, setName] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link to="planner" className="inline-flex min-h-10 items-center gap-1 pr-2 text-sm font-semibold text-accent-ink hover:underline">
        <ArrowLeft size={14} aria-hidden="true" /> Keep editing
      </Link>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        {active ? (
          <Button variant="primary" icon={<Save size={14} aria-hidden="true" />} onClick={() => s.saveActive()}>
            Save “{active.name}”
          </Button>
        ) : (
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              s.saveAs(name.trim() || (plan.isOriginal ? "My plan" : plan.name));
              setName("");
            }}
          >
            <label htmlFor="compare-name" className="sr-only">
              Plan name
            </label>
            <input
              id="compare-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name this plan"
              className="min-h-10 w-48 rounded-lg border border-line-strong bg-white px-3 text-sm"
            />
            <Button type="submit" variant="primary" icon={<Save size={14} aria-hidden="true" />}>
              Save as new
            </Button>
          </form>
        )}
        <Button
          onClick={() => {
            s.resetToOriginal();
            navigate("planner");
          }}
        >
          Discard changes
        </Button>
      </div>
    </div>
  );
}

function Metrics({ a, b, delta }: { a: PlanEvaluation; b: PlanEvaluation; delta: number | null }) {
  const change = (x: number, y: number, unit = "") => {
    const d = Math.round((y - x) * 10) / 10;
    return d === 0 ? "No change" : `${d > 0 ? "+" : ""}${fmt(d)}${unit} vs original`;
  };
  const finishSub =
    !b.finishTermId ? "Doesn't finish" : delta === null ? undefined : delta === 0 ? "Same as original" : delta < 0 ? `${plural(-delta, "term")} sooner` : `${plural(delta, "term")} later`;
  return (
    <Card>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        <MetricTile
          label="Finish"
          value={`${a.metrics.finishLabel} → ${b.metrics.finishLabel}`}
          tone={!b.finishTermId ? "bad" : delta && delta < 0 ? "good" : delta && delta > 0 ? "warn" : "normal"}
          sub={finishSub}
        />
        <MetricTile
          label="Terms remaining"
          value={`${a.metrics.termsRemaining} → ${b.metrics.termsRemaining}`}
          sub={change(a.metrics.termsRemaining, b.metrics.termsRemaining)}
        />
        <MetricTile
          label="Avg credits / term"
          value={`${fmt(a.metrics.avgCreditsPerTerm)} → ${fmt(b.metrics.avgCreditsPerTerm)}`}
          sub={change(a.metrics.avgCreditsPerTerm, b.metrics.avgCreditsPerTerm)}
        />
        <MetricTile
          label="Heaviest term"
          value={`${a.metrics.heaviest.credits} → ${b.metrics.heaviest.credits} cr`}
          tone={b.metrics.heaviest.credits > MAX_CREDITS ? "bad" : "normal"}
          sub={b.metrics.heaviest.label}
        />
        <MetricTile
          label="Summers used"
          value={`${a.metrics.summersUsed} → ${b.metrics.summersUsed}`}
          sub={change(a.metrics.summersUsed, b.metrics.summersUsed)}
        />
      </div>
    </Card>
  );
}

// ---- Per-term credits chart --------------------------------------------------------------------------
function CreditsChart({ original, edited, a, b }: { original: DegreePlan; edited: DegreePlan; a: PlanEvaluation; b: PlanEvaluation }) {
  const [asTable, setAsTable] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const credits = (ev: PlanEvaluation, id: string) => ev.terms.find((t) => t.termId === id)?.credits ?? 0;
  const termIds = [...new Set([...original.terms, ...edited.terms].map((t) => t.termId))]
    .filter((id) => credits(a, id) > 0 || credits(b, id) > 0)
    .sort((x, y) => orderOfTermId(x) - orderOfTermId(y));
  const rows = termIds.map((id) => ({ id, label: labelOfTermId(id), a: credits(a, id), b: credits(b, id) }));

  const H = 200;
  const PAD = { top: 12, right: 12, bottom: 34, left: 30 };
  const COL = 72;
  const BAR = 22;
  const W = PAD.left + PAD.right + rows.length * COL;
  const top = Math.max(MAX_CREDITS + 2, ...rows.map((r) => Math.max(r.a, r.b)));
  const y = (v: number) => PAD.top + (H - PAD.top - PAD.bottom) * (1 - v / top);
  const ticks = [0, 6, 12, 18].filter((t) => t <= top);
  const barPath = (x: number, v: number) => {
    if (v <= 0) return "";
    const y0 = y(0);
    const y1 = y(v);
    const r = Math.min(4, (y0 - y1) / 2);
    return `M${x},${y0} V${y1 + r} Q${x},${y1} ${x + r},${y1} H${x + BAR - r} Q${x + BAR},${y1} ${x + BAR},${y1 + r} V${y0} Z`;
  };

  return (
    <Card
      title="Credits per term"
      action={
        <div className="flex flex-wrap items-center gap-4">
          <ul className="flex items-center gap-4 text-xs text-ink-2" aria-label="Legend">
            <li className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ background: ORIGINAL }} /> Original plan
            </li>
            <li className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ background: EDITED }} /> Edited plan
            </li>
            <li className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-0.5 w-4 bg-bad" /> {MAX_CREDITS}-credit max
            </li>
          </ul>
          <Button
            size="sm"
            icon={asTable ? <ChartColumn size={14} aria-hidden="true" /> : <Table size={14} aria-hidden="true" />}
            onClick={() => setAsTable((v) => !v)}
          >
            {asTable ? "Show as chart" : "Show as table"}
          </Button>
        </div>
      }
    >
      {asTable ? (
        <table className="w-full max-w-xl text-left text-sm">
          <thead className="text-xs text-muted">
            <tr>
              <th className="py-1 pr-3 font-semibold">Term</th>
              <th className="py-1 pr-3 text-right font-semibold">Original</th>
              <th className="py-1 pr-3 text-right font-semibold">Edited</th>
              <th className="py-1 text-right font-semibold">Change</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-line">
                <td className="py-1.5 pr-3">{r.label}</td>
                <td className="py-1.5 pr-3 text-right">{r.a}</td>
                <td className={`py-1.5 pr-3 text-right ${r.b > MAX_CREDITS ? "font-semibold text-bad" : ""}`}>{r.b}</td>
                <td className="py-1.5 text-right text-ink-2">{r.b === r.a ? "—" : `${r.b > r.a ? "+" : ""}${r.b - r.a}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="relative overflow-x-auto">
          <svg
            width={W}
            height={H}
            role="img"
            aria-label={`Credits per term, original vs edited. ${rows.map((r) => `${r.label}: ${r.a} to ${r.b}`).join("; ")}.`}
            onMouseLeave={() => setHover(null)}
          >
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#c9ced6" : "#eef0f3"} />
                <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#5b6475">
                  {t}
                </text>
              </g>
            ))}
            {rows.map((r, i) => {
              const cx = PAD.left + i * COL + COL / 2;
              return (
                <g key={r.id}>
                  {hover === i && <rect x={cx - COL / 2 + 4} y={PAD.top} width={COL - 8} height={y(0) - PAD.top} fill="#f3f5f8" rx={6} />}
                  <path d={barPath(cx - BAR - 1, r.a)} fill={ORIGINAL} />
                  <path d={barPath(cx + 1, r.b)} fill={EDITED} />
                  <text x={cx} y={H - PAD.bottom + 16} textAnchor="middle" fontSize="11" fill="#3a4354">
                    {r.label.replace(/ (\d{4})$/, " ’$1").replace("’20", "’")}
                  </text>
                  <rect
                    x={cx - COL / 2}
                    y={0}
                    width={COL}
                    height={H}
                    fill="transparent"
                    onMouseEnter={() => setHover(i)}
                    tabIndex={0}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    aria-label={`${r.label}: original ${r.a} credits, edited ${r.b} credits`}
                  />
                </g>
              );
            })}
            <line x1={PAD.left} x2={W - PAD.right} y1={y(MAX_CREDITS)} y2={y(MAX_CREDITS)} stroke="#b42318" strokeWidth={1.5} />
          </svg>
          {hover !== null && rows[hover] && (
            <div
              className="pointer-events-none absolute z-10 rounded-lg border border-line bg-white px-3 py-2 text-xs shadow-md"
              style={{ left: Math.min(PAD.left + hover * COL + COL - 4, W - 150), top: 8 }}
            >
              <div className="mb-1 font-bold text-ink">{rows[hover].label}</div>
              <div className="flex items-center gap-1.5 text-ink-2">
                <span className="h-2 w-2 rounded-sm" style={{ background: ORIGINAL }} /> Original <strong className="ml-auto pl-3 text-ink">{rows[hover].a} cr</strong>
              </div>
              <div className="flex items-center gap-1.5 text-ink-2">
                <span className="h-2 w-2 rounded-sm" style={{ background: EDITED }} /> Edited <strong className="ml-auto pl-3 text-ink">{rows[hover].b} cr</strong>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

// ---- Timelines ----------------------------------------------------------------------------------------
function Timeline({
  label,
  plan,
  ev,
  moves,
  side,
}: {
  label: string;
  plan: DegreePlan;
  ev: PlanEvaluation;
  moves: Move[];
  side: "original" | "edited";
}) {
  const movedIds = new Set(moves.map((m) => m.courseId));
  const terms = [...plan.terms].filter((t) => t.courseIds.length).sort((x, y) => orderOfTermId(x.termId) - orderOfTermId(y.termId));
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2 text-xs font-semibold text-ink-2">
        <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ background: side === "original" ? ORIGINAL : EDITED }} />
        {label}
      </div>
      <div className="overflow-x-auto pb-1">
        <div className="flex min-w-max gap-2">
          {terms.map((t) => {
            const total = t.courseIds.reduce((n, id) => n + (courseById.get(id)?.credits ?? 0), 0);
            return (
              <div key={t.termId} className="flex">
                <div className={`w-36 rounded-lg border p-2 ${total > MAX_CREDITS ? "border-2 border-bad" : "border-line"} bg-white`}>
                  <div className="mb-1 flex justify-between text-[11px]">
                    <span className="font-bold">{labelOfTermId(t.termId)}</span>
                    <span className={total > MAX_CREDITS ? "font-semibold text-bad" : "text-muted"}>{total} cr</span>
                  </div>
                  <ul className="flex flex-col gap-0.5">
                    {t.courseIds.map((id) => {
                      const m = movedIds.has(id);
                      return (
                        <li
                          key={id}
                          className={`rounded px-1.5 py-0.5 text-[11px] ${
                            m
                              ? side === "edited"
                                ? "bg-accent-soft font-semibold text-accent-ink"
                                : "bg-[#fdeee5] font-semibold text-[#9a3c0d]"
                              : "text-ink-2"
                          }`}
                        >
                          {codeOf(id)}
                          {m && <span className="sr-only"> (moved)</span>}
                        </li>
                      );
                    })}
                  </ul>
                </div>
                {t.termId === ev.finishTermId && (
                  <div className="flex w-14 flex-col items-center justify-center gap-1 text-center">
                    <GraduationCap size={16} className="text-accent-ink" aria-hidden="true" />
                    <span className="text-[10px] font-semibold tracking-wide text-accent-ink uppercase">Finish</span>
                  </div>
                )}
              </div>
            );
          })}
          {plan.unscheduled.length > 0 && (
            <div className="w-36 rounded-lg border-2 border-bad bg-[#fdf1f0] p-2">
              <div className="mb-1 text-[11px] font-bold text-bad">Unscheduled</div>
              <ul className="flex flex-col gap-0.5">
                {plan.unscheduled.map((id) => (
                  <li key={id} className="px-1.5 text-[11px] text-ink-2">
                    {codeOf(id)}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
