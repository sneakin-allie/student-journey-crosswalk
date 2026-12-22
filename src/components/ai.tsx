// Shared AI UI pattern (plan §6b): AI badge, confidence (band + %), rationale, Accept / Reject.
// Used by the preview now and by the Phase 4 screens (Transfer Credits, Data Crosswalk, Pathway Planner).
import { ArrowRight, Check, LoaderCircle, Sparkles, TriangleAlert, X } from "lucide-react";
import type { ConfidenceBand, PlanSuggestion, SuggestedMove } from "../ai/types";
import { DATA } from "../data";
import { UNSCHEDULED } from "../lib/scenarios";
import { labelOfTermId } from "../lib/terms";

const slot = (s: string) => (s === UNSCHEDULED ? "Unscheduled" : labelOfTermId(s));
const code = (id: string) => DATA.courses.find((c) => c.id === id)?.code ?? id;
const title = (id: string) => DATA.courses.find((c) => c.id === id)?.title ?? "";

/** Small "AI" label. Every simulated-AI output carries one. */
export function AiBadge({ label = "AI" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] font-bold tracking-wide text-accent-ink">
      <Sparkles size={11} strokeWidth={2.4} aria-hidden="true" />
      {label}
    </span>
  );
}

/** "High · 86%": band in words plus the number, never color alone. */
export function ConfidenceChip({ band, confidence }: { band: ConfidenceBand; confidence: number }) {
  const tone =
    band === "High" ? "text-ink" : band === "Medium" ? "text-ink-2" : "text-warn";
  return (
    <span className="text-xs text-muted">
      Confidence:{" "}
      <strong className={`font-semibold ${tone}`}>
        {band} · {Math.round(confidence * 100)}%
      </strong>
    </span>
  );
}

export function Thinking({ label = "Working on it…" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-2 text-sm text-muted">
      <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
      {label}
    </div>
  );
}

/** One suggested move: course, from → to, why, and its own Accept / Reject. */
export function MoveCard({
  move,
  onAccept,
  onReject,
}: {
  move: SuggestedMove;
  onAccept?: () => void;
  onReject?: () => void;
}) {
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-accent bg-[#f5f8fe] p-3">
      <span className="text-xs font-semibold text-ink">
        {code(move.courseId)} · {title(move.courseId)}
      </span>
      <span className="flex items-center gap-1 text-[13px] font-semibold text-accent-ink">
        {slot(move.from)} <ArrowRight size={12} aria-hidden="true" /> {slot(move.to)}
      </span>
      <span className="text-xs leading-snug text-ink-2">{move.why}</span>
      {(onAccept || onReject) && (
        <div className="mt-auto flex gap-1.5 pt-1">
          {onAccept && (
            <button
              type="button"
              onClick={onAccept}
              className="inline-flex min-h-8 items-center gap-1 rounded-md border border-accent bg-white px-2.5 text-xs font-semibold text-accent-ink"
            >
              <Check size={12} aria-hidden="true" /> Accept
            </button>
          )}
          {onReject && (
            <button
              type="button"
              onClick={onReject}
              className="inline-flex min-h-8 items-center gap-1 rounded-md border border-line-strong bg-white px-2.5 text-xs font-semibold text-ink"
            >
              <X size={12} aria-hidden="true" /> Reject
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** The AI suggestion strip: summary, trade-offs, one card per move, Accept all / Dismiss. */
export function SuggestionCard({
  suggestion,
  onAcceptMove,
  onRejectMove,
  onAcceptAll,
  onDismiss,
  onTryAlternative,
}: {
  suggestion: PlanSuggestion;
  onAcceptMove: (courseId: string) => void;
  onRejectMove: (courseId: string) => void;
  onAcceptAll: () => void;
  onDismiss: () => void;
  onTryAlternative?: () => void;
}) {
  const s = suggestion;
  if (!s.ok) {
    return (
      <section aria-label="AI suggestion" className="rounded-xl border border-[#f2d29b] bg-[#fff6e5] p-4">
        <div className="flex items-start gap-3">
          <TriangleAlert size={18} className="mt-0.5 shrink-0 text-warn" aria-hidden="true" />
          <div className="flex flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <AiBadge />
              <h3 className="text-sm font-bold text-ink">{s.title}</h3>
            </div>
            {s.reason && <p className="text-sm text-ink-2">{s.reason}</p>}
            {s.rationale && <p className="text-sm font-semibold text-ink">{s.rationale}</p>}
            <div className="mt-1 flex flex-wrap gap-2">
              {s.alternative && onTryAlternative && (
                <button
                  type="button"
                  onClick={onTryAlternative}
                  className="min-h-9 rounded-lg bg-accent px-3 text-sm font-semibold text-white"
                >
                  Show me {s.alternative.kind === "finishBy" ? `Finish by ${labelOfTermId(s.alternative.termId)}` : "that"}
                </button>
              )}
              <button
                type="button"
                onClick={onDismiss}
                className="min-h-9 rounded-lg border border-line-strong bg-white px-3 text-sm font-semibold text-ink"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section aria-label="AI suggestion" className="flex flex-wrap gap-5 rounded-xl border border-accent bg-white p-4">
      <div className="flex min-w-[240px] flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <AiBadge label="AI SUGGESTION" />
          <ConfidenceChip band={s.band} confidence={s.confidence} />
        </div>
        <h3 className="text-base font-bold text-ink">{s.title}</h3>
        <p className="text-[13px] leading-relaxed text-ink-2">{s.rationale}</p>
        {s.tradeoffs.map((t) => (
          <p key={t} className="text-xs leading-relaxed font-medium text-warn">
            Trade-off: {t}
          </p>
        ))}
        <p className="text-xs text-muted">
          Finish: <strong className="text-ink">{s.before.finishLabel}</strong> →{" "}
          <strong className="text-accent-ink">{s.after.finishLabel}</strong>
        </p>
      </div>
      <div className="grid flex-[999_1_520px] grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2.5">
        {s.moves.length ? (
          s.moves.map((m) => (
            <MoveCard
              key={m.courseId}
              move={m}
              onAccept={() => onAcceptMove(m.courseId)}
              onReject={() => onRejectMove(m.courseId)}
            />
          ))
        ) : (
          <p className="text-sm text-muted">No moves left in this suggestion.</p>
        )}
      </div>
      <div className="flex min-w-[150px] flex-1 flex-col justify-center gap-2">
        <button
          type="button"
          disabled={!s.moves.length}
          onClick={onAcceptAll}
          className="min-h-11 rounded-lg bg-accent px-4 text-sm font-semibold text-white disabled:opacity-40"
        >
          Accept {s.moves.length > 1 ? `all ${s.moves.length}` : s.moves.length === 1 ? "it" : ""}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="min-h-11 rounded-lg border border-line-strong bg-white px-4 text-sm font-semibold text-ink"
        >
          Dismiss
        </button>
      </div>
    </section>
  );
}
