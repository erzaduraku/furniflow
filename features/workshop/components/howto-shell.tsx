import { Check } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import type { ManufacturingResult } from "@/engines/manufacturing";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

import { HOWTO_LABELS as L, materialText } from "../labels";
import type { WorkshopComponent } from "../logic/parts";
import { loadDrawing, loadWorkshopOrder, type ComponentDrawing, type WorkshopOrder } from "../queries";
import { ComponentList } from "./component-list";

export const CARD = "rounded-xl border bg-card p-5";
export const PRIMARY_LINK = "inline-flex min-h-[46px] items-center justify-center rounded-lg bg-primary px-5 text-[15px] font-semibold text-primary-foreground hover:bg-primary-hover";
export const SECONDARY_LINK = "inline-flex min-h-[46px] items-center justify-center rounded-lg border border-input bg-card px-5 text-[15px] font-medium hover:bg-muted";

const STEPS = ["pjeset", "prerja", "montimi"] as const;
export type HowToStep = (typeof STEPS)[number];

export type HowToContext = {
  order: WorkshopOrder;
  result: ManufacturingResult;
  component: WorkshopComponent;
  drawing: ComponentDrawing | null;
};

/** Frame shared by the three "Si ta bësh" screens: header, step tabs and the component list. */
export async function HowToPage({
  params,
  searchParams,
  step,
  children,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  step: HowToStep;
  children: (context: HowToContext) => ReactNode;
}) {
  await requireUser(STAFF_ROLES);
  const [{ id }, { k }] = await Promise.all([params, searchParams]);
  const order = await loadWorkshopOrder(id);
  if (!order) notFound();

  const back = (
    <Link href={`/production/${order.id}`} className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
      {L.back(order.number, order.project.name)}
    </Link>
  );
  const component = order.components.find((c) => c.code === k) ?? order.components[0];
  if (!order.result || !component)
    return (
      <div className="space-y-4">
        {back}
        <p className={CARD}>{order.result ? L.noComponents : L.noSnapshot}</p>
      </div>
    );

  const { drawing, changed } = await loadDrawing(await createClient(), order, component);
  const dims = drawing?.cabinet.config;
  const side = component.parts.find((p) => p.type === "side_left");
  const front = component.parts.find((p) => p.type === "door" || p.type === "drawer_front" || p.type === "flap" || p.type === "filler" || p.type === "end_panel" || p.type === "dishwasher_front" || p.type === "floating_shelf");
  const facts = [
    dims && !dims.filler && L.dims(dims.width, dims.height, dims.depth),
    side && L.carcass(materialText(side.materialName, side.thickness)),
    front && L.front(materialText(front.materialName, front.thickness)),
    L.pieces(component.pieces),
  ].filter(Boolean);
  const current = STEPS.indexOf(step);

  return (
    <div className="space-y-[22px]">
      <div>
        {back}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{L.title(component.code, component.name)}</h1>
            <p className="text-[15px] text-muted-foreground">{facts.join(" · ")}</p>
          </div>
          <span className="rounded-sm bg-surface-2 px-3 py-1 text-[13px] font-medium">{L.position(order.components.indexOf(component) + 1, order.components.length)}</span>
        </div>
      </div>

      <nav aria-label={L.pageTitle} className="grid grid-cols-3 gap-2">
        {STEPS.map((s, i) => (
          <Link
            key={s}
            href={`/production/${order.id}/${s}?k=${component.code}`}
            aria-current={s === step ? "step" : undefined}
            className={cn("flex min-h-[52px] items-center justify-center gap-2 rounded-lg border bg-card px-3 text-center text-[15px] font-medium hover:border-primary", s === step && "border-primary bg-primary text-primary-foreground")}
          >
            {i < current ? <Check className="size-4 text-primary" aria-hidden /> : <span aria-hidden>{i + 1}</span>}
            {L.steps[s]}
          </Link>
        ))}
      </nav>

      {changed && (
        <p role="status" className="rounded-xl border border-attention bg-attention-soft p-4 text-sm text-attention-foreground">
          {L.designChanged}
        </p>
      )}

      <div className="flex flex-col gap-[18px] lg:flex-row lg:items-start">
        <ComponentList orderId={order.id} step={step} selected={component.code} components={order.components.map(({ id: componentId, code, name }) => ({ id: componentId, code, name }))} />
        <div className="min-w-0 flex-1">{children({ order, result: order.result, component, drawing })}</div>
      </div>
    </div>
  );
}
