import type { Metadata } from "next";

import { isLCorner } from "@/engines/cabinet";
import { AssemblyGuide } from "@/features/workshop/components/assembly-guide";
import { CARD, HowToPage, type HowToContext } from "@/features/workshop/components/howto-shell";
import { ASSEMBLY_LABELS as L, HOWTO_LABELS } from "@/features/workshop/labels";
import { assemblyMinutes, assemblySteps, stepNeeds } from "@/features/workshop/logic/assembly";
import { componentHardware } from "@/features/workshop/logic/parts";
import { signStepPictures, stepPicturePaths } from "@/features/workshop/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: `${HOWTO_LABELS.pageTitle} · ${HOWTO_LABELS.steps.montimi}` };

export default function AssemblyPage({ params, searchParams }: PageProps<"/production/[id]/montimi">) {
  return (
    <HowToPage params={params} searchParams={searchParams} step="montimi">
      {(context) => <Assembly {...context} />}
    </HowToPage>
  );
}

async function Assembly({ order, result, component, drawing }: HowToContext) {
  if (component.parts[0].type === "countertop") return <p className={CARD}>{L.worktop}</p>;
  if (!drawing) return <p className={CARD}>{HOWTO_LABELS.noDrawing}</p>;

  const { cabinet, groovedBack } = drawing;
  const hardware = componentHardware(result.hardware, component.id);
  const steps = assemblySteps({ category: cabinet.category, types: new Set(cabinet.parts.map((p) => p.type)), groovedBack: !!groovedBack, lShaped: isLCorner(cabinet.config), scribed: component.parts.some((p) => !!p.note) }).map((step) => {
    const needs = stepNeeds(step, component.parts, hardware);
    const list = [
      ...needs.parts.map((p) => `${p.name.toLowerCase()} ${p.nr}${p.quantity > 1 ? ` (${p.quantity} copë)` : ""}`),
      ...needs.hardware.map((h) => `${h.quantity} × ${h.name}`),
      ...(groovedBack && step.types.includes("back") ? [L.noScrews] : []),
    ];
    return { ...step, needs: list.join(" · ") };
  });
  const paths = stepPicturePaths(order.project.id, cabinet).slice(0, steps.length);
  const urls = await signStepPictures(await createClient(), paths);
  const next = order.components[order.components.indexOf(component) + 1];
  return (
    <AssemblyGuide
      key={component.id}
      orderId={order.id}
      componentId={component.id}
      steps={steps}
      minutes={assemblyMinutes(steps)}
      cabinet={cabinet}
      pictures={paths.map((path, i) => ({ path, url: urls[i] }))}
      nextComponent={next ? { code: next.code, href: `/production/${order.id}/montimi?k=${next.code}` } : null}
    />
  );
}
