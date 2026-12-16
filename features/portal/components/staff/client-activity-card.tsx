import { AlertTriangle, CheckCircle2, Clock, MessageSquareWarning, Receipt, RefreshCw } from "lucide-react";
import Link from "next/link";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate } from "@/features/projects/format";

import type { ClientActivitySummary } from "../../queries/client-management-queries";

function Stat({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: number; tone?: "warn" | "ok" }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border p-3">
      <span className={tone === "warn" && value > 0 ? "text-amber-600" : tone === "ok" ? "text-emerald-600" : "text-primary"}>{icon}</span>
      <div>
        <p className="text-2xl font-semibold tabular-nums">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

/** Indicators for staff: awaiting approvals, new and unresolved change requests, outdated approvals, expired quotations. */
export function ClientActivityCard({ summary, showQuotations }: { summary: ClientActivitySummary; showQuotations: boolean }) {
  const lists: { title: string; empty: string; items: { key: string; href: string; label: string; detail: string }[] }[] = [
    {
      title: "Awaiting client approval",
      empty: "No design is waiting for a client decision.",
      items: summary.awaitingApproval.map((a) => ({ key: a.projectId, href: `/projects/${a.projectId}/client`, label: a.projectName, detail: `Version ${a.reviewNumber} · ${formatDate(a.publishedAt)}` })),
    },
    {
      title: "New change requests",
      empty: "No new change requests.",
      items: summary.newChangeRequests.map((r) => ({ key: r.id, href: `/projects/${r.projectId}/client#change-requests`, label: r.title, detail: `${r.projectName} · ${formatDate(r.createdAt)}` })),
    },
    {
      title: "Projects requiring a new approval",
      empty: "Every approved design is still current.",
      items: summary.needsNewApproval.map((p) => ({ key: p.projectId, href: `/projects/${p.projectId}/client`, label: p.projectName, detail: "Design changed after approval" })),
    },
  ];
  if (showQuotations) {
    lists.push({
      title: "Expired quotations",
      empty: "No expired quotations.",
      items: summary.expiredQuotations.map((q) => ({ key: q.id, href: `/quotations/${q.id}`, label: q.label, detail: `${q.projectName}${q.validUntil ? ` · valid until ${formatDate(q.validUntil)}` : ""}` })),
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Client activity</CardTitle>
        <CardDescription>Across the projects you can access.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <Stat icon={<Clock className="size-5" aria-hidden />} label="Awaiting approval" value={summary.awaitingApproval.length} />
          <Stat icon={<MessageSquareWarning className="size-5" aria-hidden />} label="New feedback" value={summary.newChangeRequests.length} tone="warn" />
          <Stat icon={<AlertTriangle className="size-5" aria-hidden />} label="Unresolved requests" value={summary.unresolvedChangeRequests} tone="warn" />
          <Stat icon={<CheckCircle2 className="size-5" aria-hidden />} label="Approved designs" value={summary.approvedDesigns} tone="ok" />
          <Stat icon={<RefreshCw className="size-5" aria-hidden />} label="Need new approval" value={summary.needsNewApproval.length} tone="warn" />
          {showQuotations && <Stat icon={<Receipt className="size-5" aria-hidden />} label="Expired quotations" value={summary.expiredQuotations.length} tone="warn" />}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {lists.map((list) => (
            <section key={list.title} className="space-y-2">
              <h3 className="text-sm font-medium">{list.title}</h3>
              {list.items.length === 0 ? (
                <p className="text-sm text-muted-foreground">{list.empty}</p>
              ) : (
                <ul className="divide-y rounded-lg border">
                  {list.items.slice(0, 8).map((item) => (
                    <li key={item.key}>
                      <Link href={item.href} className="flex flex-col gap-0.5 p-2.5 text-sm hover:bg-muted/50 sm:flex-row sm:items-center sm:justify-between">
                        <span className="font-medium break-words">{item.label}</span>
                        <span className="text-xs text-muted-foreground">{item.detail}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
