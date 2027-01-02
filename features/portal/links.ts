export type PortalScreen = "ec-brenda" | "detajet" | "plani" | "shenim" | "mirato" | "porosia";

/** Address of a client screen. Without a screen it is the project's own link, which opens the walk-in. */
export function portalHref(projectId: string, screen?: PortalScreen, query: Record<string, string | undefined> = {}): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value) search.set(key, value);
  return `/portal/projects/${projectId}${screen ? `/${screen}` : ""}${search.size > 0 ? `?${search}` : ""}`;
}
