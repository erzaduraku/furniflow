import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { formatDateTime, personName } from "../format";
import type { ProjectHistoryEntry } from "../types";

const TABLE_LABELS: Record<string, string> = {
  projects: "të dhënat e projektit",
  project_internals: "të dhënat e brendshme",
  project_financials: "kostot",
  project_members: "ekipi",
  project_versions: "versionet",
  client_shares: "qasja e klientit",
  project_invitations: "ftesat e klientit",
  project_payments: "pagesat",
  change_requests: "kërkesat për ndryshim",
  design_approvals: "miratimi i dizajnit",
  preproduction_checks: "kontrolli para prodhimit",
  quotations: "ofertat",
  quotation_client_responses: "përgjigjja për ofertën",
  production_orders: "porositë e prodhimit",
  production_tasks: "detyrat",
  installations: "montimi",
};

const ACTION_LABELS: Record<string, string> = { insert: "Shtuar", update: "Ndryshuar", delete: "Hequr" };

/** Audit trail (admins only). */
export function ProjectHistory({ entries }: { entries: ProjectHistoryEntry[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Historiku</CardTitle>
        <CardDescription>Ndryshimet e fundit ({entries.length}). I shohin vetëm administratorët.</CardDescription>
      </CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Asnjë ndryshim i regjistruar.</p>
        ) : (
          <ul className="divide-y text-sm">
            {entries.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-4 py-2">
                <span>
                  {ACTION_LABELS[entry.action] ?? entry.action}: {TABLE_LABELS[entry.table_name] ?? entry.table_name}
                  <span className="text-muted-foreground"> · {entry.actor ? personName(entry.actor) : "Sistemi"}</span>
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
