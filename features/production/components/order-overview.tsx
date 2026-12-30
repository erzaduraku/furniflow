import { Check, Printer } from "lucide-react";
import Link from "next/link";

import type { ManufacturingResult } from "@/engines/manufacturing";
import { itemName } from "@/features/manufacturing/engine-text";
import { materialText } from "@/features/workshop/labels";
import { cn } from "@/lib/utils";

import { ORDER_CARDS, ORDER_LABELS as L } from "../labels";
import { PRODUCTION_STAGES, type ProductionStatus } from "../status";

const CARD = "rounded-xl border bg-card p-5";

/** The five stage cards of the design; the ticks follow the order's stage. */
export function OrderStages({ status }: { status: ProductionStatus }) {
  const current = status === "cancelled" ? -1 : PRODUCTION_STAGES.indexOf(status);
  return (
    <ol className="space-y-3">
      {ORDER_CARDS.map((card) => {
        const items = card.items.map((item) => {
          const index = PRODUCTION_STAGES.indexOf(item.stage);
          return { ...item, done: index < current || status === "completed" };
        });
        const state = items.every((i) => i.done) ? "done" : card.items.some((i) => i.stage === status) ? "now" : "later";
        return (
          <li key={card.title} className={cn(CARD, "py-4", state === "now" && "border-2 border-attention")}>
            <div className="mb-1 flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold">{card.title}</h2>
              <span className={cn("text-[13px] font-semibold", state === "done" ? "text-success" : state === "now" ? "text-attention-foreground" : "text-muted-foreground")}>{L.chips[state]}</span>
            </div>
            <ul>
              {items.map((item) => (
                <li key={item.stage} className="flex min-h-10 items-center gap-2.5 text-[15px]">
                  <span aria-hidden className={cn("flex size-5 items-center justify-center rounded border", item.done ? "border-primary bg-primary text-primary-foreground" : "border-input")}>
                    {item.done && <Check className="size-3.5" />}
                  </span>
                  <span>{item.label}</span>
                  {item.done && <span className="sr-only">({L.chips.done})</span>}
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}

/** "Për punëtorët": the three "Si ta bësh" screens and the print view of all documents. */
export function WorkerLinks({ orderId, projectId, snapshotId }: { orderId: string; projectId: string; snapshotId: string }) {
  const link = "flex min-h-[46px] items-center rounded-lg border border-input bg-card px-4 text-[15px] font-medium hover:bg-muted";
  return (
    <section aria-labelledby="workers" className={cn(CARD, "space-y-2")}>
      <h2 id="workers" className="text-base font-semibold">
        {L.workers}
      </h2>
      <Link href={`/production/${orderId}/pjeset`} className="flex min-h-[46px] items-center rounded-lg bg-primary px-4 text-[15px] font-medium text-primary-foreground">
        {L.howTo}
      </Link>
      <Link href={`/production/${orderId}/pjeset`} className={link}>
        {L.cutList}
      </Link>
      <Link href={`/production/${orderId}/prerja`} className={link}>
        {L.boardPlan}
      </Link>
      <Link href={`/production/${orderId}/montimi`} className={link}>
        {L.assemblySteps}
      </Link>
      <Link href={`/projects/${projectId}/manufacturing/print?snapshot=${snapshotId}`} className={cn(link, "gap-2")}>
        <Printer className="size-4" aria-hidden />
        {L.printAll}
      </Link>
    </section>
  );
}

/** Components, materials and hardware of the order's own manufacturing snapshot. */
export function OrderContents({ result }: { result: ManufacturingResult }) {
  const components = new Map<string, { name: string; parts: number }>();
  for (const part of result.parts) {
    const entry = components.get(part.instanceId) ?? { name: part.instanceName, parts: 0 };
    entry.parts += 1;
    components.set(part.instanceId, entry);
  }
  const materials = result.bom.filter((b) => b.kind !== "hardware");
  const hardware = result.bom.filter((b) => b.kind === "hardware");
  const groups = [
    { title: L.components, rows: [...components].map(([id, c]) => ({ key: id, name: c.name, value: L.parts(c.parts) })) },
    { title: L.materials, rows: materials.map((m) => ({ key: m.key, name: m.thicknessMm ? materialText(m.name, m.thicknessMm) : itemName(m.name), value: `${m.quantity} ${m.unit === "sheet" ? "pllaka" : m.unit === "m2" ? "m²" : m.unit}` })) },
    { title: L.hardware, rows: hardware.map((h) => ({ key: h.key, name: itemName(h.name), value: `${h.quantity} ${h.unit === "pair" ? "palë" : h.unit === "pcs" ? "copë" : h.unit}` })) },
  ];
  return (
    <>
      {groups.map((group) => (
        <section key={group.title} className={CARD}>
          <h2 className="mb-1 text-base font-semibold">{group.title}</h2>
          <ul className="text-sm">
            {group.rows.map((row) => (
              <li key={row.key} className="flex justify-between gap-3 border-b border-line-soft py-2 last:border-b-0">
                <span>{row.name}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{row.value}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
