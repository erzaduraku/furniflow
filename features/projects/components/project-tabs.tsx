import Link from "next/link";

import { cn } from "@/lib/utils";

import { PROJECT_LIST_LABELS } from "../labels";
import type { ProjectTab } from "../queries/overview-queries";

export function projectTabHref(tab: ProjectTab, q = "", page = 1): string {
  const params = new URLSearchParams();
  if (tab !== "active") params.set("tab", tab);
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `/projects?${search}` : "/projects";
}

export function ProjectTabs({ current, q, tabs }: { current: ProjectTab; q: string; tabs: readonly ProjectTab[] }) {
  return (
    <nav aria-label={PROJECT_LIST_LABELS.tabsLabel} className="-mx-1 overflow-x-auto px-1">
      <ul className="flex gap-1 rounded-xl border bg-card p-1 sm:inline-flex">
        {tabs.map((tab) => (
          <li key={tab}>
            <Link
              href={projectTabHref(tab, q)}
              aria-current={tab === current ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center rounded-lg px-4 text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-muted",
                tab === current && "bg-accent text-accent-foreground hover:bg-accent",
              )}
            >
              {PROJECT_LIST_LABELS.tabs[tab]}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
