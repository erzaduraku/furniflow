import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { planData } from "@/features/workshop/components/plan-data";
import { PrintButton } from "@/features/workshop/components/print-button";
import { PrintPlan } from "@/features/workshop/components/print-plan";
import { PRINT_LABELS as L } from "@/features/workshop/labels";
import { loadWorkshopOrder } from "@/features/workshop/queries";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: L.plan };

export default async function PlanPrintPage({ params, searchParams }: PageProps<"/production/[id]/plani">) {
  await requireUser(STAFF_ROLES);
  const [{ id }, { k }] = await Promise.all([params, searchParams]);
  const order = await loadWorkshopOrder(id);
  if (!order?.result) notFound();
  const { groups, labels } = planData(order.result, order.components);
  return (
    <>
      <style>{"@page { size: A4 landscape; margin: 10mm }"}</style>
      <header className="flex items-center justify-between gap-4 print:hidden">
        <h1 className="text-xl font-semibold">
          {L.plan} · {L.order(order.number, order.project.name)}
        </h1>
        <PrintButton />
      </header>
      <PrintPlan code={typeof k === "string" ? k : null} groups={groups} labels={labels} />
    </>
  );
}
