import Link from "next/link";

import type { BoardOrder } from "@/features/production/queries/production-queries";
import { productionListHref, type ProductionSearchParams } from "@/features/production/schemas";
import { PRODUCTION_STAGE_GROUPS, PRODUCTION_STAGES, PRODUCTION_STATUS_LABELS, productionProgress, type ProductionStage } from "@/features/production/status";
import { personName } from "@/features/projects/format";
import { formatShortDaySq, formatTimeSq, localDayKey } from "@/lib/format/date-sq";
import { cn } from "@/lib/utils";

import { BOARD_LABELS as L } from "../labels";
import { MoveButton } from "./move-button";

/** "E · Punëtoria": one card per active order, the ten stages grouped into five columns. */
export function WorkshopBoard({ orders, params, userId }: { orders: BoardOrder[]; params: ProductionSearchParams; userId: string }) {
  const today = localDayKey(new Date());
  const mine = params.assignee === userId;
  const filter = (active: boolean) => cn("inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-medium", active ? "bg-card shadow-xs" : "text-muted-foreground hover:text-foreground");
  return (
    <div className="space-y-[22px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{L.title}</h1>
          <p className="text-[15px] text-muted-foreground">{L.hint}</p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Link href={productionListHref({ view: "list" })} className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
            {L.list}
          </Link>
          <nav aria-label={L.filter} className="flex rounded-[10px] bg-surface-2 p-[3px]">
            <Link href={productionListHref({ ...params, assignee: "" })} aria-current={!mine ? "true" : undefined} className={filter(!mine)}>
              {L.all}
            </Link>
            <Link href={productionListHref({ ...params, assignee: userId })} aria-current={mine ? "true" : undefined} className={filter(mine)}>
              {L.mine}
            </Link>
          </nav>
        </div>
      </div>

      <div className="flex gap-3 overflow-x-auto pb-2">
        {PRODUCTION_STAGE_GROUPS.map((group) => {
          const cards = orders.filter((o) => (group.stages as readonly string[]).includes(o.status));
          return (
            <section key={group.key} aria-label={group.label} className="flex min-w-[190px] flex-1 flex-col gap-2.5 rounded-[14px] bg-surface-2 p-3">
              <h2 className="flex justify-between px-1 text-sm font-bold">
                {group.label} <span className="font-medium text-muted-foreground">{cards.length}</span>
              </h2>
              {cards.length === 0 && <p className="px-1 text-[13px] text-muted-foreground">{L.empty}</p>}
              {cards.map((o) => (
                <OrderCard key={o.id} order={o} today={today} />
              ))}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function OrderCard({ order, today }: { order: BoardOrder; today: string }) {
  const stage = order.status as ProductionStage;
  const next = PRODUCTION_STAGES[PRODUCTION_STAGES.indexOf(stage) + 1];
  const late = !!order.planned_completion_date && order.planned_completion_date < today;
  const showInstallation = (stage === "ready_for_installation" || stage === "installation") && order.installationStart;
  const installsToday = !!order.installationStart && localDayKey(order.installationStart) === today;
  const when = showInstallation
    ? installsToday
      ? L.todayAt(formatTimeSq(order.installationStart!))
      : L.installation(formatShortDaySq(order.installationStart!))
    : order.planned_completion_date
      ? L.due(formatShortDaySq(order.planned_completion_date))
      : L.noDate;
  const chip = showInstallation && installsToday ? L.today : late ? L.late : stage === "design_approved" ? L.isNew : null;
  const progress = productionProgress(order.status) ?? 0;
  const assignee = order.assignee ? personName(order.assignee) : null;
  const client = order.project?.customer?.name;
  const title = order.project?.name ?? order.order_number;
  return (
    <article className="relative space-y-2 rounded-[14px] border bg-card p-3.5 hover:border-primary">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-bold">
          <Link href={`/production/${order.id}`} className="after:absolute after:inset-0 after:rounded-[14px]">
            {title}
          </Link>
        </h3>
        {chip && <span className="shrink-0 rounded-full bg-attention-soft px-2 py-0.5 text-xs font-medium text-attention-foreground">{chip}</span>}
      </div>
      {client && <p className="text-[13px] text-muted-foreground">{client}</p>}
      <div className="flex items-center justify-between gap-2">
        <span className={cn("text-[13px]", late ? "font-medium text-destructive" : "text-muted-foreground")}>{when}</span>
        {assignee && (
          <span title={assignee} aria-label={assignee} role="img" className="flex size-7 items-center justify-center rounded-full bg-teal-soft text-xs font-semibold text-primary">
            {assignee.charAt(0).toUpperCase()}
          </span>
        )}
      </div>
      <div className="space-y-1">
        <div className="h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
          <div className="h-full bg-primary" style={{ width: `${progress}%` }} />
        </div>
        <p className="text-xs text-muted-foreground">{L.stage(PRODUCTION_STATUS_LABELS[order.status], progress)}</p>
      </div>
      {next && order.canMove && <MoveButton orderId={order.id} updatedAt={order.updated_at} next={next} order={title} />}
    </article>
  );
}
