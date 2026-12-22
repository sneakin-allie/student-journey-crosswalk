// Data Crosswalk (plan §6b): rules M1–M10 showing how each school's raw fields became the unified
// record, each with this student's own example, plus a toggle to see the raw source rows.
import { useEffect, useState } from "react";
import { ArrowRight, Code } from "lucide-react";
import { aiService } from "../ai/aiService";
import { bandOf, type SchemaExample } from "../ai/types";
import { AiBadge, ConfidenceChip, Thinking } from "../components/ai";
import { Button, Card, SourceBadge } from "../components/ui";
import { RAW_DATA } from "../data/raw";
import { useCrosswalk } from "../state/store";

export function DataCrosswalk() {
  const student = useCrosswalk((s) => s.student);
  const [rows, setRows] = useState<SchemaExample[] | null>(null);
  const [showRaw, setShowRaw] = useState(false);

  useEffect(() => {
    let live = true;
    setRows(null);
    aiService.explainSchemaMappings(student).then((r) => live && setRows(r));
    return () => {
      live = false;
    };
  }, [student.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-col gap-4">
      <Card
        title={
          <span className="flex items-center gap-2">
            Mapping rules <AiBadge />
          </span>
        }
        action={
          <Button size="sm" icon={<Code size={14} aria-hidden="true" />} onClick={() => setShowRaw((v) => !v)}>
            {showRaw ? "Hide raw record" : "Show raw record"}
          </Button>
        }
      >
        <p className="mb-3 text-sm text-ink-2">
          Riverbend and Northgate store records differently: quarters vs semesters, decimal vs letter grades, different term codes
          and field names. These rules translate both into one format. The right column shows each rule applied to{" "}
          {student.displayName}'s own records.
        </p>
        {!rows ? (
          <Thinking label="Mapping records…" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="py-1 pr-3 font-semibold">Rule</th>
                  <th className="py-1 pr-3 font-semibold">Raw fields</th>
                  <th className="py-1 pr-3 font-semibold">{student.displayName.split(" ")[0]}'s record</th>
                  <th className="py-1 font-semibold">Confidence</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-line align-top">
                    <td className="py-2.5 pr-3">
                      <span className="font-semibold text-ink">{r.id}</span> · {r.title}
                      <div className="text-xs text-muted">{r.rule}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-ink-2">
                      {r.from.RB && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <SourceBadge institution="RB" /> <code>{r.from.RB}</code>
                        </div>
                      )}
                      {r.from.NG && (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <SourceBadge institution="NG" /> <code>{r.from.NG}</code>
                        </div>
                      )}
                      <div className="mt-1 text-muted">→ {r.to}</div>
                    </td>
                    <td className="py-2.5 pr-3">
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
                    <td className="py-2.5">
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
      </Card>
      {showRaw && <RawRecord />}
    </div>
  );
}

/** The student's rows exactly as each school's (synthetic) export has them. */
function RawRecord() {
  const student = useCrosswalk((s) => s.student);
  const rbId = student.identities.find((i) => i.institution === "RB")?.localId;
  const ngId = student.identities.find((i) => i.institution === "NG")?.localId;
  const rb = rbId
    ? {
        "riverbend/students.json": RAW_DATA.riverbend.students.filter((s) => s.STU_ID === rbId),
        "riverbend/transcript.json": RAW_DATA.riverbend.transcript.filter((r) => r.STU_ID === rbId),
      }
    : null;
  const ng = ngId
    ? {
        "northgate/students.json": RAW_DATA.northgate.students.filter((s) => s.studentNumber === ngId),
        "northgate/enrollments.json": RAW_DATA.northgate.enrollments.filter((r) => r.studentNumber === ngId),
      }
    : null;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {[
        { inst: "RB" as const, files: rb },
        { inst: "NG" as const, files: ng },
      ].map(({ inst, files }) => (
        <Card key={inst} title={<SourceBadge institution={inst} />}>
          {!files ? (
            <p className="text-sm text-muted">No record at this school.</p>
          ) : (
            Object.entries(files).map(([file, rows]) => (
              <div key={file} className="mb-3 last:mb-0">
                <div className="mb-1 text-xs font-semibold text-ink-2">
                  {file} · {rows.length} {rows.length === 1 ? "row" : "rows"}
                </div>
                <pre className="max-h-72 overflow-auto rounded-lg bg-ground p-3 text-[11px] leading-relaxed text-ink-2">
                  {(rows as unknown[]).map((r) => JSON.stringify(r)).join("\n")}
                </pre>
              </div>
            ))
          )}
        </Card>
      ))}
    </div>
  );
}
