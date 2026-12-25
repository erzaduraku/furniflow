import type { Metadata } from "next";

import { CuttingPlan } from "@/features/workshop/components/cutting-plan";
import { HowToPage } from "@/features/workshop/components/howto-shell";
import { planData } from "@/features/workshop/components/plan-data";
import { HOWTO_LABELS } from "@/features/workshop/labels";

export const metadata: Metadata = { title: `${HOWTO_LABELS.pageTitle} · ${HOWTO_LABELS.steps.prerja}` };

export default function CuttingPage({ params, searchParams }: PageProps<"/production/[id]/prerja">) {
  return (
    <HowToPage params={params} searchParams={searchParams} step="prerja">
      {({ order, result, component }) => <CuttingPlan key={component.id} orderId={order.id} code={component.code} {...planData(result, order.components)} />}
    </HowToPage>
  );
}
