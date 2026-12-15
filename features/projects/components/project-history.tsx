import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { formatDateTime, personName } from "../format";
import type { ProjectHistoryEntry } from "../types";

const TABLE_LABELS: Record<string, string> = {
  projects: "project details",
  project_internals: "internal details",
  project_financials: "costs",
  project_members: "team",
  project_versions: "versions",
  client_shares: "client access",
};

const ACTION_LABELS: Record<string, string> = { insert: "Added", update: "Changed", delete: "Removed" };

/** Audit trail (admins only). */
export function ProjectHistory({ entries }: { entries: ProjectHistoryEntry[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>History</CardTitle>
        <CardDescription>Latest {entries.length} changes from the audit log (visible to admins only).</CardDescription>
      </CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No recorded changes.</p>
        ) : (
          <ul className="divide-y text-sm">
            {entries.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-4 py-2">
                <span>
                  {ACTION_LABELS[entry.action] ?? entry.action} {TABLE_LABELS[entry.table_name] ?? entry.table_name}
                  <span className="text-muted-foreground"> · {entry.actor ? personName(entry.actor) : "System"}</span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">{formatDateTime(entry.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
