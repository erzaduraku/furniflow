import Link from "next/link";
import { AlertTriangle, CheckCircle2, ClipboardList, Factory, PackageSearch, Scissors, ShieldCheck, Truck, Wrench } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, personName } from "@/features/projects/format";

import type { DashboardStats, ProductionOrderRow } from "../queries/production-queries";
import { productionListHref } from "../schemas";
import { PRODUCTION_STAGES, PRODUCTION_STATUS_LABELS, TASK_STATUS_LABELS } from "../status";
import { PriorityBadge, ProductionProgress, ProductionStatusBadge } from "./production-badges";

const STAT_CARDS = [
  { key: "active", label: "Active orders", icon: Factory },
  { key: "waiting_for_materials", label: "Waiting for materials", icon: PackageSearch },
  { key: "cutting", label: "Cutting & machining", icon: Scissors },
  { key: "assembly", label: "In assembly", icon: Wrench },
  { key: "quality_control", label: "Awaiting quality control", icon: ShieldCheck },
  { key: "ready_for_installation", label: "Ready for / in installation", icon: Truck },
] as const;

export function DashboardStatsCards({ stats }: { stats: DashboardStats }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
      {STAT_CARDS.map(({ key, label, icon: Icon }) => (
        <Link key={key} href={productionListHref({ group: key })} className="rounded-xl transition-colors hover:bg-muted/50">
          <Card size="sm">
            <CardHeader>
              <CardDescription className="flex items-center gap-1.5">
                <Icon className="size-4" aria-hidden /> {label}
              </CardDescription>
              <CardTitle className="text-2xl tabular-nums">{stats.counts[key]}</CardTitle>
            </CardHeader>
          </Card>
        </Link>
      ))}
      <Card size="sm">
        <CardHeader>
          <CardDescription className="flex items-center gap-1.5">
            <AlertTriangle className="size-4" aria-hidden /> Overdue
          </CardDescription>
          <CardTitle className="text-2xl tabular-nums">{stats.overdueTaskCount}</CardTitle>
          <p className="text-xs text-muted-foreground">tasks · {stats.overdueOrderCount} orders late</p>
        </CardHeader>
      </Card>
    </div>
  );
}

export function OverdueTasks({ tasks }: { tasks: DashboardStats["overdueTasks"] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ClipboardList className="size-4" aria-hidden /> Overdue tasks
        </CardTitle>
      </CardHeader>
      <CardContent>
        {tasks.length === 0 ? (
          <p className="text-sm text-muted-foreground">No overdue tasks.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {tasks.map((t) => (
              <li key={t.id} className="flex flex-wrap justify-between gap-2">
                <span>
                  {t.order ? (
                    <Link href={`/production/${t.order.id}`} className="font-medium hover:underline">
                      {t.order.order_number}
                    </Link>
                  ) : null}{" "}
                  · {t.title} <span className="text-muted-foreground">({TASK_STATUS_LABELS[t.status]}, {personName(t.assignee)})</span>
                </span>
                <span className="text-destructive">due {formatDate(t.due_date)}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function RecentlyCompleted({ orders }: { orders: ProductionOrderRow[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CheckCircle2 className="size-4" aria-hidden /> Recently completed
        </CardTitle>
      </CardHeader>
      <CardContent>
        {orders.length === 0 ? (
          <p className="text-sm text-muted-foreground">No completed orders yet.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {orders.map((o) => (
              <li key={o.id} className="flex justify-between gap-2">
                <Link href={`/production/${o.id}`} className="hover:underline">
                  <span className="font-medium">{o.order_number}</span> · {o.project?.name}
                </Link>
                <span className="text-muted-foreground">{o.actual_completion_date ? formatDate(o.actual_completion_date) : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function ProductionTable({ rows, today }: { rows: ProductionOrderRow[]; today: string }) {
  if (rows.length === 0) {
    return (
      <Card>
        <CardHeader className="items-center text-center">
          <Factory className="mx-auto size-8 text-muted-foreground" aria-hidden />
          <CardTitle>No production orders</CardTitle>
          <CardDescription>Orders are created from approved projects with current manufacturing data.</CardDescription>
        </CardHeader>
      </Card>
    );
  }
  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Order</TableHead>
            <TableHead>Project</TableHead>
            <TableHead>Stage</TableHead>
            <TableHead>Progress</TableHead>
            <TableHead>Priority</TableHead>
            <TableHead>Assigned</TableHead>
            <TableHead>Planned completion</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((o) => {
            const late = !!o.planned_completion_date && o.planned_completion_date < today && o.status !== "completed" && o.status !== "cancelled";
            return (
              <TableRow key={o.id}>
                <TableCell>
                  <Link href={`/production/${o.id}`} className="font-medium hover:underline">
                    {o.order_number}
                  </Link>
                </TableCell>
                <TableCell>
                  {o.project?.name}
                  <span className="block text-xs text-muted-foreground">
                    {o.project?.code} · {o.project?.customer?.name}
                  </span>
                </TableCell>
                <TableCell>
                  <ProductionStatusBadge status={o.status} />
                </TableCell>
                <TableCell>
                  <ProductionProgress status={o.status} />
                </TableCell>
                <TableCell>
                  <PriorityBadge priority={o.priority} />
                </TableCell>
                <TableCell>{personName(o.assignee)}</TableCell>
                <TableCell className={late ? "text-destructive" : undefined}>
                  {o.planned_completion_date ? formatDate(o.planned_completion_date) : "—"}
                  {late && " (late)"}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

/** Active orders in one column per stage. */
export function ProductionBoard({ orders }: { orders: ProductionOrderRow[] }) {
  const stages = PRODUCTION_STAGES.filter((s) => s !== "completed");
  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {stages.map((stage) => {
        const column = orders.filter((o) => o.status === stage);
        return (
          <section key={stage} className="w-60 shrink-0 space-y-2 rounded-lg bg-muted/40 p-2" aria-label={PRODUCTION_STATUS_LABELS[stage]}>
            <h3 className="flex justify-between px-1 text-sm font-medium">
              {PRODUCTION_STATUS_LABELS[stage]} <span className="text-muted-foreground">{column.length}</span>
            </h3>
            {column.map((o) => (
              <Link key={o.id} href={`/production/${o.id}`} className="block rounded-md border bg-background p-2 text-sm shadow-xs hover:border-primary">
                <p className="flex items-center justify-between gap-2 font-medium">
                  {o.order_number} <PriorityBadge priority={o.priority} />
                </p>
                <p className="truncate text-muted-foreground">{o.project?.name}</p>
                <p className="text-xs text-muted-foreground">
                  {personName(o.assignee)}
                  {o.planned_completion_date && ` · due ${formatDate(o.planned_completion_date)}`}
                </p>
              </Link>
            ))}
          </section>
        );
      })}
    </div>
  );
}
