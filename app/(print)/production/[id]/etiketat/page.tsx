import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PrintButton } from "@/features/workshop/components/print-button";
import { edgeText, materialText, PRINT_LABELS as L } from "@/features/workshop/labels";
import { loadWorkshopOrder } from "@/features/workshop/queries";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { qrMatrix, qrPath } from "@/lib/qr/qr";

export const metadata: Metadata = { title: L.labels };

/** A4 label sheets, 3 × 8 labels of 70 × 37 mm: one label per piece of the cabinet (or of the whole order). */
const PER_PAGE = 24;

export default async function LabelsPage({ params, searchParams }: PageProps<"/production/[id]/etiketat">) {
  await requireUser(STAFF_ROLES);
  const [{ id }, { k }] = await Promise.all([params, searchParams]);
  const order = await loadWorkshopOrder(id);
  if (!order?.result) notFound();

  const components = k ? order.components.filter((c) => c.code === k) : order.components;
  const labels = components.flatMap((component) => component.parts.flatMap((part) => part.partIds.map((partId, i) => ({ component, part, partId, copy: i + 1 }))));
  const pages = Array.from({ length: Math.ceil(labels.length / PER_PAGE) }, (_, i) => labels.slice(i * PER_PAGE, (i + 1) * PER_PAGE));

  return (
    <>
      <style>{"@page { size: A4; margin: 0 }"}</style>
      <header className="flex items-center justify-between gap-4 print:hidden">
        <h1 className="text-xl font-semibold">
          {L.labels} · {L.order(order.number, order.project.name)}
        </h1>
        <PrintButton />
      </header>
      {pages.map((page, i) => (
        <ol key={i} className="grid w-[210mm] grid-cols-3 bg-card not-last:break-after-page">
          {page.map(({ component, part, partId, copy }) => {
            const qr = qrMatrix(partId);
            return (
              <li key={partId} className="flex h-[37mm] w-[70mm] items-center gap-[2mm] overflow-hidden border border-dashed border-line-soft p-[4mm] text-[8pt] leading-tight print:border-transparent">
                <div className="min-w-0 flex-1">
                  <p className="truncate">{L.order(order.number, order.project.name)}</p>
                  <p className="text-[15pt] leading-tight font-bold">
                    {part.label}
                    <span className="text-[8pt] font-normal">{L.copy(copy, part.quantity)}</span>
                  </p>
                  <p className="truncate">
                    <span className="font-semibold">{part.name}</span> · {component.name}
                  </p>
                  <p className="font-semibold">
                    {part.length} × {part.width} × {part.thickness} mm
                  </p>
                  <p className="truncate">{materialText(part.materialName, part.thickness)}</p>
                  <p className="line-clamp-2">
                    {L.edges(edgeText(part.edges))}
                    {part.note && ` · ${part.note}`}
                  </p>
                </div>
                {qr && (
                  <svg viewBox={`-2 -2 ${qr.length + 4} ${qr.length + 4}`} className="size-[18mm] shrink-0" role="img" aria-label={partId} shapeRendering="crispEdges">
                    <path d={qrPath(qr)} fill="black" />
                  </svg>
                )}
              </li>
            );
          })}
        </ol>
      ))}
    </>
  );
}
