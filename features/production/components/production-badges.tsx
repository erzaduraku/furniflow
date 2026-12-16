import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import { PRIORITY_LABELS, PRODUCTION_STATUS_LABELS, productionProgress, type Priority, type ProductionStatus } from "../status";

export function ProductionStatusBadge({ status }: { status: ProductionStatus }) {
  return <Badge variant={status === "completed" ? "default" : status === "cancelled" ? "outline" : "secondary"}>{PRODUCTION_STATUS_LABELS[status]}</Badge>;
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <Badge variant={priority === "urgent" ? "destructive" : "outline"} className={cn(priority === "high" && "border-amber-500 text-amber-700")}>
      {PRIORITY_LABELS[priority]}
    </Badge>
  );
}

export function ProductionProgress({ status }: { status: ProductionStatus }) {
  const pct = productionProgress(status);
  if (pct === null) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <div className="flex items-center gap-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Production progress">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
        <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs text-muted-foreground tabular-nums">{pct}%</span>
    </div>
  );
}
