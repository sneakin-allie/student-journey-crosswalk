// Transfer Credits (plan §6b): how each Riverbend course counts at Northgate.
// Rows that need the student's attention come first; then the ones that didn't transfer; then matches.
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { aiService } from "../ai/aiService";
import type { AlternativeMatch } from "../ai/types";
import { AiBadge, ConfidenceChip } from "../components/ai";
import { Button, Card, MetricTile, Tag, type TagTone } from "../components/ui";
import { DATA } from "../data";
import { appliedMappings } from "../lib/planEngine";
import { qtrTotalToSem } from "../lib/credits";
import type { TransferMapping } from "../lib/types";
import { useCrosswalk } from "../state/store";
import { Link } from "../app/router";
import { courseById, fmt, needsReview, notApplied } from "./shared";

const termLabelById = new Map(DATA.terms.map((t) => [t.id, t.label]));
const pct = (n: number) => `${Math.round(n * 100)}%`;

const FLAG_LABEL: Record<string, string> = {
  credit_shortfall: "Credit shortfall",
  partial_sequence: "Partial sequence",
  no_direct_equivalent: "No direct match",
  below_min_grade: "Below C · not transferred",
};

type Filter = "all" | "review" | "partial" | "accepted";
const FILTERS: { id: Filter; label: string; test: (m: TransferMapping) => boolean }[] = [
  { id: "all", label: "All", test: () => true },
  { id: "review", label: "Needs review", test: needsReview },
  { id: "partial", label: "Partial sequence", test: (m) => m.flags.includes("partial_sequence") },
  { id: "accepted", label: "Accepted", test: (m) => !needsReview(m) && !notApplied(m) },
];

export function TransferCredits() {
  const student = useCrosswalk((s) => s.student);
  const [filter, setFilter] = useState<Filter>("all");
  const all = student.transferMappings;

  if (!all.length) {
    return (
      <Card>
        <p className="text-sm text-ink-2">
          {student.displayName} has no Riverbend courses, so there's nothing to transfer. Every course on their record was taken at
          Northgate.
        </p>
        <div className="mt-3">
          <Link to="progress" className="inline-flex items-center gap-1 text-sm font-semibold text-accent-ink hover:underline">
            See degree progress <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </Card>
    );
  }

  const termOf = (m: TransferMapping) => student.records.find((r) => r.courseId === m.fromCourseId)?.termId ?? "";
  const rows = all.filter(FILTERS.find((f) => f.id === filter)!.test);
  const review = rows.filter(needsReview);
  const blocked = rows.filter((m) => !needsReview(m) && notApplied(m));
  const matched = rows.filter((m) => !needsReview(m) && !notApplied(m));
  const applied = appliedMappings(student);
  const reviewCount = all.filter(needsReview).length;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <MetricTile label="Riverbend courses" value={String(all.length)} sub={`${all.reduce((s, m) => s + m.creditsQtr, 0)} quarter credits`} />
          <MetricTile
            label="Credits that count"
            value={fmt(qtrTotalToSem(applied.map((m) => m.creditsQtr)))}
            sub="semester credits (× ⅔)"
          />
          <MetricTile
            label="Needs review"
            value={String(reviewCount)}
            tone={reviewCount ? "warn" : "good"}
            sub={reviewCount ? "Decide on these below" : "Nothing to review"}
          />
          <MetricTile
            label="Not transferred"
            value={String(all.filter(notApplied).length)}
            sub="rejected or below a C"
          />
        </div>
      </Card>

      <Card
        title={
          <span className="flex items-center gap-2">
            Course matches <AiBadge />
          </span>
        }
        action={
          <div role="group" aria-label="Filter matches" className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => {
              const n = all.filter(f.test).length;
              const on = f.id === filter;
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setFilter(f.id)}
                  className={`min-h-8 rounded-full px-3 text-xs font-semibold ${
                    on ? "bg-ink text-white" : "border border-line-strong bg-white text-ink-2 hover:bg-ground"
                  }`}
                >
                  {f.label} ({n})
                </button>
              );
            })}
          </div>
        }
      >
        {rows.length === 0 ? (
          <p className="py-4 text-sm text-muted">No matches in this view.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="py-1 pr-3 pl-2 font-semibold">Term</th>
                  <th className="py-1 pr-3 font-semibold">Riverbend</th>
                  <th className="py-1 pr-3 font-semibold">Qtr</th>
                  <th className="py-1 pr-3 font-semibold">Northgate</th>
                  <th className="py-1 pr-3 font-semibold">Sem</th>
                  <th className="py-1 pr-3 font-semibold">Confidence</th>
                  <th className="py-1 font-semibold">Why</th>
                </tr>
              </thead>
              <MappingGroup title="Needs review" rows={review} tone="review" termOf={termOf} />
              <MappingGroup title="Not transferred" rows={blocked} tone="blocked" termOf={termOf} />
              <MappingGroup title="Matched" rows={matched} tone="normal" termOf={termOf} />
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function MappingGroup({
  title,
  rows,
  tone,
  termOf,
}: {
  title: string;
  rows: TransferMapping[];
  tone: "review" | "blocked" | "normal";
  termOf: (m: TransferMapping) => string;
}) {
  if (!rows.length) return null;
  const rowClass = tone === "review" ? "bg-[#fff6e5]" : tone === "blocked" ? "bg-ground text-muted" : "";
  return (
    <tbody>
      <tr>
        <th
          colSpan={7}
          scope="rowgroup"
          className={`pt-4 pb-1 pl-2 text-left text-xs font-semibold tracking-wide uppercase ${tone === "review" ? "text-warn" : "text-muted"}`}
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
            <td className="py-2 pr-3 pl-2 whitespace-nowrap text-muted">{termLabelById.get(termOf(m)) ?? ""}</td>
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

/** Which tags a row shows, most important first. In "Needs review" the amber tag names only the reason. */
function tagsFor(m: TransferMapping, tone: "review" | "blocked" | "normal"): { tone: TagTone; label: string }[] {
  const out: { tone: TagTone; label: string }[] = [];
  const flags = [...m.flags];
  if (m.status === "rejected" && !flags.includes("below_min_grade")) out.push({ tone: "blocked", label: "Rejected by you" });
  if (m.status === "accepted") out.push({ tone: "info", label: "Accepted by you" });
  if (m.status === "overridden") out.push({ tone: "info", label: "Changed by you" });
  if (tone === "review") {
    const reason = flags.find((f) => f !== "below_min_grade");
    out.push({ tone: "review", label: reason ? FLAG_LABEL[reason] ?? reason : "Low confidence" });
    if (reason) flags.splice(flags.indexOf(reason), 1);
  }
  for (const f of flags) out.push({ tone: f === "below_min_grade" ? "blocked" : "info", label: FLAG_LABEL[f] ?? f });
  return out;
}

function MappingDecisionButtons({ m }: { m: TransferMapping }) {
  const decide = useCrosswalk((s) => s.decideMapping);
  const decided = useCrosswalk((s) => s.decisions[m.id]);
  const student = useCrosswalk((s) => s.student);
  const [options, setOptions] = useState<AlternativeMatch[] | null>(null);
  const [open, setOpen] = useState(false);
  if (m.flags.includes("below_min_grade")) return null;
  if (decided) {
    return (
      <div className="mt-2">
        <Button size="sm" onClick={() => decide(m.id, null)}>
          Undo decision
        </Button>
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
        <Button size="sm" variant="primary" onClick={() => decide(m.id, { status: "accepted" })}>
          Accept
        </Button>
        <Button size="sm" onClick={() => decide(m.id, { status: "rejected" })}>
          Reject
        </Button>
        <Button size="sm" onClick={open ? () => setOpen(false) : choose}>
          {open ? "Hide options" : "Choose a different course"}
        </Button>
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
                  <Button size="sm" onClick={() => decide(m.id, { status: "overridden", toCourseId: o.toCourseId })}>
                    Use this
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <span className="text-xs text-muted">Your choice updates your degree progress and plan right away.</span>
    </div>
  );
}
