// Preview of the Data Crosswalk screen (Phase 3 data, Phase 4 screen): rules M1–M10, each shown with
// how it applied to this student's own raw records.
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { aiService } from "../ai/aiService";
import { bandOf, type SchemaExample } from "../ai/types";
import { AiBadge, ConfidenceChip, Thinking } from "../components/ai";
import { useCrosswalk } from "../state/store";

export function CrosswalkPreview() {
  const student = useCrosswalk((s) => s.student);
  const [rows, setRows] = useState<SchemaExample[] | null>(null);

  useEffect(() => {
    let live = true;
    setRows(null);
    aiService.explainSchemaMappings(student).then((r) => live && setRows(r));
    return () => {
      live = false;
    };
  }, [student.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="rounded-xl border border-line bg-white p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-bold">Data crosswalk</h2>
        <AiBadge />
        <span className="text-xs text-muted">How each school's raw fields became this student's unified record</span>
      </div>
      {!rows ? (
        <div className="mt-3">
          <Thinking label="Mapping records…" />
        </div>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="py-1 pr-3 font-semibold">Rule</th>
                <th className="py-1 pr-3 font-semibold">Raw fields</th>
                <th className="py-1 pr-3 font-semibold">This student's record</th>
                <th className="py-1 font-semibold">Confidence</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-line align-top">
                  <td className="py-2 pr-3">
                    <span className="font-semibold text-ink">{r.id}</span> · {r.title}
                    <div className="text-xs text-muted">{r.rule}</div>
                  </td>
                  <td className="py-2 pr-3 text-xs text-ink-2">
                    {r.from.RB && (
                      <div>
                        <span className="font-semibold text-ink">Riverbend:</span> {r.from.RB}
                      </div>
                    )}
                    {r.from.NG && (
                      <div>
                        <span className="font-semibold text-ink">Northgate:</span> {r.from.NG}
                      </div>
                    )}
                    <div className="mt-0.5 text-muted">→ {r.to}</div>
                  </td>
                  <td className="py-2 pr-3">
                    {r.studentExample ? (
                      <div className="flex flex-col gap-0.5 text-xs">
                        <code className="rounded bg-ground px-1.5 py-0.5 text-ink-2">{r.studentExample.from}</code>
                        <span className="flex items-center gap-1 font-semibold text-accent-ink">
                          <ArrowRight size={12} aria-hidden="true" /> {r.studentExample.to}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-muted">No Riverbend record for this student</span>
                    )}
                  </td>
                  <td className="py-2">
                    <span className="whitespace-nowrap">
                      <ConfidenceChip band={bandOf(r.confidence)} confidence={r.confidence} />
                    </span>
                    <div className="mt-0.5 max-w-56 text-xs text-muted">{r.rationale}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
