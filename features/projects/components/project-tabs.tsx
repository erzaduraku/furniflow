import { SegmentedNav } from "@/components/layout/segmented-nav";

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
  const items = tabs.map((tab) => ({ key: tab, href: projectTabHref(tab, q), label: PROJECT_LIST_LABELS.tabs[tab] }));
  return <SegmentedNav items={items} current={current} label={PROJECT_LIST_LABELS.tabsLabel} />;
}
