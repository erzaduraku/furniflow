import type { Metadata } from "next";
import Link from "next/link";

import { ExplodedView } from "@/features/workshop/components/exploded-view";
import { CARD, HowToPage, PRIMARY_LINK, SECONDARY_LINK } from "@/features/workshop/components/howto-shell";
import { edgeText, HOWTO_LABELS, materialText, PARTS_LABELS as L } from "@/features/workshop/labels";
import { componentBanding, componentHardware } from "@/features/workshop/logic/parts";

export const metadata: Metadata = { title: `${HOWTO_LABELS.pageTitle} · ${HOWTO_LABELS.steps.pjeset}` };

const UNITS: Record<string, string> = { pcs: "", pair: " palë", set: " sete", m: " m" };

export default function PartsPage({ params, searchParams }: PageProps<"/production/[id]/pjeset">) {
  return (
    <HowToPage params={params} searchParams={searchParams} step="pjeset">
      {({ order, result, component, drawing }) => {
        const hardware = componentHardware(result.hardware, component.id);
        const banding = componentBanding(result.edgeBanding, component.id);
        const back = component.parts.find((p) => p.type === "back");
        const numbers = Object.fromEntries(component.parts.flatMap((p) => p.partIds.map((id) => [id.slice(component.id.length + 1), p.nr])));
        return (
          <div className="flex flex-col gap-[18px] xl:flex-row xl:items-start">
            <div className="min-w-0 space-y-[18px] xl:flex-[1_1_380px]">
              <section className={CARD}>
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-base font-semibold">{component.parts[0].type === "filler" ? L.fillerDrawing : component.parts[0].type === "floating_shelf" ? L.shelfDrawing : component.parts[0].type === "end_panel" || component.parts[0].type === "dishwasher_front" ? L.panelDrawing : L.drawing}</h2>
                  <span className="text-[13px] text-muted-foreground">{L.drawingHint}</span>
                </div>
                <ExplodedView key={component.id} cabinet={drawing?.cabinet ?? null} numbers={numbers} label={L.drawingAlt(component.code, component.pieces)} />
              </section>
              <section className={CARD}>
                <h2 className="mb-1 text-base font-semibold">{L.hardware}</h2>
                {hardware.length === 0 && <p className="text-sm text-muted-foreground">{L.noHardware}</p>}
                <ul className="text-sm">
                  {hardware.map((h) => (
                    <li key={h.key} className="flex justify-between gap-3 border-b border-line-soft py-2 last:border-b-0">
                      <span>{h.name}</span>
                      <span className="shrink-0 font-semibold tabular-nums">
                        {h.quantity}
                        {UNITS[h.unit]}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            <div className="min-w-0 space-y-[18px] xl:flex-[1_1_520px]">
              <section className={CARD}>
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-base font-semibold">{L.cutList}</h2>
                  <span className="text-[13px] text-muted-foreground">{L.cutListHint}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="text-[13px] text-muted-foreground">
                      <tr className="border-b">
                        {Object.entries(L.columns).map(([key, label]) => (
                          <th key={key} scope="col" className="py-2 pr-3 font-medium last:pr-0">
                            {label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {component.parts.map((p) => (
                        <tr key={p.nr} className="border-b border-line-soft align-top last:border-b-0">
                          <td className="py-2.5 pr-3">
                            <span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{p.nr}</span>
                          </td>
                          <td className="py-2.5 pr-3 font-medium">
                            {p.name}
                            {p.note && <span className="block text-[13px] font-normal text-attention-foreground">{p.note}</span>}
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums">
                            {p.length} × {p.width} × {p.thickness}
                          </td>
                          <td className="py-2.5 pr-3">{materialText(p.materialName, p.thickness)}</td>
                          <td className="py-2.5 pr-3">{p.grainLocked ? L.grain.locked : L.grain.free}</td>
                          <td className="py-2.5 pr-3">{edgeText(p.edges)}</td>
                          <td className="py-2.5 tabular-nums">{p.quantity}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
              <section className={`${CARD} space-y-1.5 text-sm`}>
                <h2 className="text-base font-semibold">{L.banding}</h2>
                <p>{banding.length ? banding.map((b) => `${L.bandingName(b.name, b.thicknessMm)}: ${L.meters(b.meters)}`).join(" · ") : L.noBanding}</p>
                {back && drawing?.groovedBack && (
                  <p className="text-muted-foreground">{L.groove(back.thickness, drawing.groovedBack.depth, drawing.groovedBack.setback, drawing.groovedBack.top)}</p>
                )}
              </section>
              <div className="flex flex-wrap justify-between gap-3">
                <Link href={`/production/${order.id}/etiketat?k=${component.code}`} className={SECONDARY_LINK}>
                  {L.printLabels}
                </Link>
                <Link href={`/production/${order.id}/prerja?k=${component.code}`} className={PRIMARY_LINK}>
                  {L.next}
                </Link>
              </div>
            </div>
          </div>
        );
      }}
    </HowToPage>
  );
}
