// Crosswalk app shell (Phase 4): collapsible sidebar, page header with the student switcher,
// the current section, and the toast host. Sections follow Maya's story (plan §6a) top to bottom.
import { useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  BookOpen,
  Home,
  ListChecks,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Route,
} from "lucide-react";
import { DATA } from "./data";
import { Link, ROUTES, useRoute, type RouteId } from "./app/router";
import { Select, ToastHost } from "./components/ui";
import { useCrosswalk } from "./state/store";
import { MyRecords } from "./screens/MyRecords";
import { DataCrosswalk } from "./screens/DataCrosswalk";
import { TransferCredits } from "./screens/TransferCredits";
import { DegreeProgress } from "./screens/DegreeProgress";
import { PathwayPlanner } from "./screens/PathwayPlanner";
import { Compare } from "./screens/Compare";

const ICONS: Record<Exclude<RouteId, "compare">, ReactNode> = {
  records: <Home size={18} aria-hidden="true" />,
  crosswalk: <ArrowLeftRight size={18} aria-hidden="true" />,
  transfer: <BookOpen size={18} aria-hidden="true" />,
  progress: <ListChecks size={18} aria-hidden="true" />,
  planner: <Route size={18} aria-hidden="true" />,
};

const PAGE: Record<RouteId, { title: string; blurb: string }> = {
  records: { title: "My Records", blurb: "Your records from both schools, combined into one profile." },
  crosswalk: { title: "Data Crosswalk", blurb: "How each school's raw records were translated into your unified record." },
  transfer: { title: "Transfer Credits", blurb: "How your Riverbend courses count at Northgate. Review anything the AI isn't sure about." },
  progress: { title: "Degree Progress", blurb: "What's done, what's planned, and what's still needed for your degree." },
  planner: { title: "Pathway Planner", blurb: "Rearrange your terms and see how it changes your workload and finish term." },
  compare: { title: "Compare plans", blurb: "Your original plan next to the one you're editing." },
};

export default function App() {
  const route = useRoute();
  const [collapsed, setCollapsed] = useState(false);
  return (
    <div className="flex min-h-screen flex-wrap bg-ground">
      <Sidebar route={route} collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
      <main id="main" className="min-w-0 flex-[999_1_560px] px-6 py-6 sm:px-8">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-5">
          <PageHeader route={route} />
          {route === "records" && <MyRecords />}
          {route === "crosswalk" && <DataCrosswalk />}
          {route === "transfer" && <TransferCredits />}
          {route === "progress" && <DegreeProgress />}
          {route === "planner" && <PathwayPlanner />}
          {route === "compare" && <Compare />}
        </div>
      </main>
      <ToastHost />
    </div>
  );
}

function Sidebar({ route, collapsed, onToggle }: { route: RouteId; collapsed: boolean; onToggle: () => void }) {
  const resetDemo = useCrosswalk((s) => s.resetDemo);
  const [confirming, setConfirming] = useState(false);
  const activeNav = route === "compare" ? "planner" : route;
  return (
    <nav
      aria-label="Main"
      className={`flex shrink-0 flex-col gap-6 border-r border-line bg-white py-5 ${
        collapsed ? "w-16 px-2" : "w-full px-4 sm:w-56"
      }`}
    >
      <div className={`flex items-start ${collapsed ? "justify-center" : "justify-between"} gap-2`}>
        {!collapsed && (
          <div className="flex flex-col px-2">
            <span className="text-xl font-bold tracking-tight">Crosswalk</span>
            <span className="text-xs text-muted">Higher Ed Student Persona</span>
          </div>
        )}
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          className="rounded-md p-1.5 text-muted hover:bg-ground hover:text-ink"
        >
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
      </div>
      <ul className="flex flex-col gap-1">
        {ROUTES.filter((r) => r.inNav).map((r) => {
          const active = r.id === activeNav;
          return (
            <li key={r.id}>
              <Link
                to={r.id}
                ariaCurrent={active}
                className={`flex min-h-10 items-center gap-2.5 rounded-lg px-3 text-sm ${
                  active ? "bg-accent-soft font-semibold text-accent-ink" : "text-ink-2 hover:bg-ground"
                } ${collapsed ? "justify-center px-0" : ""}`}
              >
                <span title={collapsed ? r.label : undefined}>{ICONS[r.id as Exclude<RouteId, "compare">]}</span>
                {collapsed ? <span className="sr-only">{r.label}</span> : r.label}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className={`mt-auto ${collapsed ? "flex justify-center" : "px-1"}`}>
        <button
          type="button"
          onClick={() => {
            if (confirming) {
              resetDemo();
              setConfirming(false);
            } else setConfirming(true);
          }}
          onBlur={() => setConfirming(false)}
          aria-label="Reset demo data"
          className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm ${
            confirming ? "font-semibold text-bad" : "text-muted hover:text-ink"
          }`}
        >
          <RotateCcw size={16} aria-hidden="true" />
          {!collapsed && (confirming ? "Click again to reset" : "Reset demo data")}
        </button>
      </div>
    </nav>
  );
}

function PageHeader({ route }: { route: RouteId }) {
  const studentId = useCrosswalk((s) => s.studentId);
  const student = useCrosswalk((s) => s.student);
  const selectStudent = useCrosswalk((s) => s.selectStudent);
  const page = PAGE[route];
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex min-w-[280px] flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight">{page.title}</h1>
          <span className="rounded-full border border-line-strong px-2 py-0.5 text-[11px] font-semibold tracking-wide text-muted uppercase">
            Synthetic data
          </span>
        </div>
        <p className="text-sm text-muted">
          {page.blurb} <span className="text-ink-2">· {student.situation}</span>
        </p>
      </div>
      <label className="flex shrink-0 items-center gap-2 text-sm text-muted">
        Viewing as
        <Select
          value={studentId}
          onChange={selectStudent}
          options={DATA.students.map((s) => ({ value: s.id, label: s.displayName }))}
        />
      </label>
    </header>
  );
}
