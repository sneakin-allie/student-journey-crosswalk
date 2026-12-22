// Shared UI pieces (plan §6b, "Shared UI patterns"). Rules they follow:
// one Tag shape with three tones (red = breaks the plan, amber = review, gray = info), problems shown
// where they happen, color always paired with a label or icon, no dashed lines anywhere.
import { useEffect, type ReactNode } from "react";
import {
  CalendarDays,
  ChevronDown,
  CircleAlert,
  CircleX,
  GraduationCap,
  Info,
  TriangleAlert,
  Undo2,
  X,
} from "lucide-react";
import type { PlanIssue } from "../lib/planEngine";
import { offeringNote } from "../lib/terms";
import type { RequirementTag, Season } from "../lib/types";
import { useCrosswalk } from "../state/store";

// ---- Tag ------------------------------------------------------------------------
export type TagTone = "review" | "info" | "blocked";

const TAG_STYLE: Record<TagTone, { className: string; Icon: typeof Info }> = {
  review: { className: "bg-[#fde8c4] text-warn", Icon: TriangleAlert },
  info: { className: "bg-[#eef0f3] text-ink-2", Icon: Info },
  blocked: { className: "bg-[#fde7e5] text-bad", Icon: CircleX },
};

export function Tag({ tone, label }: { tone: TagTone; label: string }) {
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

// ---- Offering note ----------------------------------------------------------------
export function OfferingNote({ seasons }: { seasons: Season[] }) {
  const note = offeringNote(seasons);
  if (!note) return null;
  return (
    <div className="mt-1 flex items-start gap-1 text-[11px] leading-snug font-medium text-muted">
      <CalendarDays size={12} strokeWidth={2.2} className="mt-px shrink-0" aria-hidden="true" />
      {note}
    </div>
  );
}

// ---- Requirement tag (color + shape, so it never relies on color alone) -------------
const REQ: Record<RequirementTag, { label: string; color: string; shape: string }> = {
  CS_CORE: { label: "CS Core", color: "#2b5fd9", shape: "rounded-[2px]" },
  MATH: { label: "Math", color: "#b45309", shape: "rounded-full" },
  GEN_ED: { label: "Gen Ed", color: "#6b7385", shape: "rounded-full" },
  CS_ELECTIVE: { label: "CS Elective", color: "#0f766e", shape: "rounded-[2px] rotate-45" },
  FREE_ELECTIVE: { label: "Elective", color: "#9aa3b2", shape: "rounded-[2px] rotate-45 scale-75" },
};

export function requirementOf(tags: RequirementTag[]): RequirementTag {
  return tags[0] ?? "FREE_ELECTIVE";
}

export function RequirementDot({ tag }: { tag: RequirementTag }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block h-2 w-2 shrink-0 ${REQ[tag].shape}`}
      style={{ background: REQ[tag].color }}
    />
  );
}

export function RequirementLabel({ tag }: { tag: RequirementTag }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
      <RequirementDot tag={tag} />
      {REQ[tag].label}
    </span>
  );
}

export function RequirementLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      {(Object.keys(REQ) as RequirementTag[]).map((t) => (
        <RequirementLabel key={t} tag={t} />
      ))}
    </div>
  );
}

// ---- Source badge: Riverbend vs Northgate --------------------------------------------
export function SourceBadge({ institution }: { institution: "RB" | "NG" }) {
  return institution === "RB" ? (
    <span className="inline-flex items-center rounded-md bg-[#e3f2ef] px-1.5 py-0.5 text-[11px] font-semibold text-[#0b5d56]">
      Riverbend · quarters
    </span>
  ) : (
    <span className="inline-flex items-center rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] font-semibold text-accent-ink">
      Northgate · semesters
    </span>
  );
}

// ---- Metric tile (with an optional comparison line) --------------------------------------
export function MetricTile({
  label,
  value,
  sub,
  tone = "normal",
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "normal" | "bad" | "good" | "warn";
}) {
  const valueTone = tone === "bad" ? "text-bad" : "";
  const subTone =
    tone === "bad" ? "font-semibold text-bad" : tone === "good" ? "font-semibold text-good" : tone === "warn" ? "font-semibold text-warn" : "text-muted";
  return (
    <div className="flex flex-col gap-0.5 border-line sm:border-l sm:pl-4 sm:first:border-l-0 sm:first:pl-0">
      <span className="text-xs text-muted">{label}</span>
      <span className={`text-xl font-bold tracking-tight ${valueTone}`}>{value}</span>
      {sub && <span className={`text-xs ${subTone}`}>{sub}</span>}
    </div>
  );
}

// ---- Problem banner -----------------------------------------------------------------------
export function IssueBanner({ issues, className = "" }: { issues: PlanIssue[]; className?: string }) {
  if (!issues.length) return null;
  return (
    <div role="alert" className={`rounded-lg border border-[#f3b8b2] bg-[#fdf1f0] px-4 py-3 ${className}`}>
      {issues.length > 1 && (
        <p className="mb-2 text-xs font-semibold tracking-wide text-bad uppercase">{issues.length} problems with this plan</p>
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

// ---- Finish marker ------------------------------------------------------------------------
export function FinishMarker({ finishes, termLabel }: { finishes: boolean; termLabel: string }) {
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
      <span className={`text-[11px] font-semibold tracking-wide uppercase ${finishes ? "text-accent-ink" : "text-bad"}`}>
        {finishes ? "Finish" : "Can't finish yet"}
      </span>
      <span className={`text-[13px] leading-snug font-bold ${finishes ? "text-ink" : "text-bad"}`}>{termLabel}</span>
    </div>
  );
}

// ---- Layout helpers -------------------------------------------------------------------------
export function Card({
  title,
  action,
  children,
  className = "",
  labelledBy,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  labelledBy?: string;
}) {
  return (
    <section aria-labelledby={labelledBy} className={`rounded-xl border border-line bg-white p-5 ${className}`}>
      {(title || action) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && (
            <h2 id={labelledBy} className="text-sm font-bold text-ink">
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function ProgressBar({
  value,
  max,
  segments,
  label,
}: {
  value?: number;
  max: number;
  /** Stacked parts in order, e.g. completed then planned. Each gets a 2px gap. */
  segments?: { value: number; className: string; label: string }[];
  label: string;
}) {
  const parts = segments ?? [{ value: value ?? 0, className: "bg-accent", label }];
  return (
    <div role="img" aria-label={label} className="flex h-2.5 w-full gap-[2px] overflow-hidden rounded-full bg-[#e3e6eb]">
      {parts.map((p) => (
        <div
          key={p.label}
          className={`h-full first:rounded-l-full ${p.className}`}
          style={{ width: `${Math.min(100, (p.value / max) * 100)}%` }}
          title={p.label}
        />
      ))}
    </div>
  );
}

export function Button({
  children,
  onClick,
  variant = "secondary",
  disabled,
  type = "button",
  icon,
  size = "md",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "quiet";
  disabled?: boolean;
  type?: "button" | "submit";
  icon?: ReactNode;
  size?: "sm" | "md";
}) {
  const base = `inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold disabled:opacity-40 ${
    size === "sm" ? "min-h-8 px-2.5 text-xs" : "min-h-10 px-3.5 text-sm"
  }`;
  const look =
    variant === "primary"
      ? "bg-accent text-white hover:bg-accent-ink"
      : variant === "quiet"
        ? "text-ink-2 hover:bg-ground"
        : "border border-line-strong bg-white text-ink hover:bg-ground";
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={`${base} ${look}`}>
      {icon}
      {children}
    </button>
  );
}

// ---- Select: the one dropdown style (first used for "Viewing as") -----------------------------------
export function Select({
  value,
  onChange,
  options,
  ariaLabel,
  disabled,
  fullWidth,
}: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  /** Only when there's no visible <label> around it. */
  ariaLabel?: string;
  disabled?: boolean;
  /** Stretch to fill the space it's in. */
  fullWidth?: boolean;
}) {
  return (
    <span className={`relative ${fullWidth ? "min-w-0 flex-1" : ""}`}>
      <select
        aria-label={ariaLabel}
        className={`${fullWidth ? "w-full" : ""} min-h-10 appearance-none rounded-lg border border-line-strong bg-white pr-9 pl-3 text-sm font-semibold text-ink disabled:opacity-40`}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-muted"
        aria-hidden="true"
      />
    </span>
  );
}

// ---- Toast with undo ----------------------------------------------------------------------------
export function ToastHost() {
  const toast = useCrosswalk((s) => s.toast);
  const dismiss = useCrosswalk((s) => s.dismissToast);
  const undo = useCrosswalk((s) => s.undoToast);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(dismiss, 7000);
    return () => clearTimeout(t);
  }, [toast, dismiss]);
  if (!toast) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      key={toast.id}
      className="fixed right-6 bottom-6 z-50 flex max-w-md items-center gap-3 rounded-xl bg-ink px-4 py-3 text-sm text-white shadow-lg"
    >
      <span className="flex-1">{toast.message}</span>
      {toast.undo && (
        <button
          type="button"
          onClick={undo}
          className="inline-flex min-h-8 items-center gap-1 rounded-md px-2 font-semibold text-[#b9cdfa] hover:bg-white/10"
        >
          <Undo2 size={14} aria-hidden="true" /> Undo
        </button>
      )}
      <button type="button" onClick={dismiss} aria-label="Dismiss" className="rounded-md p-1 text-white/70 hover:bg-white/10">
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
