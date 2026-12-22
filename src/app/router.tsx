// Tiny hash router: #/ , #/crosswalk , #/transfer , #/progress , #/planner , #/planner/compare.
// Hash routes keep the build static-host friendly (no server rewrites needed).
import { useEffect, useState, type ReactNode } from "react";

export type RouteId = "records" | "crosswalk" | "transfer" | "progress" | "planner" | "compare";

export const ROUTES: { id: RouteId; path: string; label: string; inNav: boolean }[] = [
  { id: "records", path: "/", label: "My Records", inNav: true },
  { id: "crosswalk", path: "/crosswalk", label: "Data Crosswalk", inNav: true },
  { id: "transfer", path: "/transfer", label: "Transfer Credits", inNav: true },
  { id: "progress", path: "/progress", label: "Degree Progress", inNav: true },
  { id: "planner", path: "/planner", label: "Pathway Planner", inNav: true },
  { id: "compare", path: "/planner/compare", label: "Compare plans", inNav: false },
];

function current(): RouteId {
  const path = window.location.hash.replace(/^#/, "") || "/";
  return ROUTES.find((r) => r.path === path)?.id ?? "records";
}

export function useRoute(): RouteId {
  const [route, setRoute] = useState<RouteId>(current);
  useEffect(() => {
    const on = () => {
      setRoute(current());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export const hrefFor = (id: RouteId) => `#${ROUTES.find((r) => r.id === id)!.path}`;

export function navigate(id: RouteId) {
  window.location.hash = ROUTES.find((r) => r.id === id)!.path;
}

export function Link({
  to,
  children,
  className,
  ariaCurrent,
}: {
  to: RouteId;
  children: ReactNode;
  className?: string;
  ariaCurrent?: boolean;
}) {
  return (
    <a href={hrefFor(to)} className={className} aria-current={ariaCurrent ? "page" : undefined}>
      {children}
    </a>
  );
}
