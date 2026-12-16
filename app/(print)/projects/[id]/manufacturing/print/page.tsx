import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BoardSvg } from "@/features/manufacturing/components/board-svg";
import { PrintButton } from "@/features/manufacturing/components/print-button";
import {
  BomReport,
  CuttingListReport,
  EdgeBandingReport,
  HardwareReport,
  IssuesReport,
  STATUS_LABELS,
  SummaryReport,
} from "@/features/manufacturing/components/reports";
import { loadManufacturingView } from "@/features/manufacturing/queries/view";
import { formatDateTime } from "@/features/projects/format";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Manufacturing documents" };

/** All six manufacturing documents of one snapshot in a print layout (browser print → PDF). */
export default async function ManufacturingPrintPage({ params, searchParams }: PageProps<"/projects/[id]/manufacturing/print">) {
  const user = await requireUser(STAFF_ROLES);
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();
  const view = await loadManufacturingView(supabase, user, id, typeof sp.snapshot === "string" ? sp.snapshot : null);
  if (!view?.snapshot || view.snapshotNotFound) notFound();
  const { project, snapshot } = view;
  const result = snapshot.result;

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
        <div className="space-y-1 text-sm">
          <h1 className="text-2xl font-semibold">Manufacturing documents · {project.name}</h1>
          <p>
            Project {project.code} · ID {project.id} · project version {snapshot.projectVersion ?? "–"}
          </p>
          <p>
            Generated {formatDateTime(snapshot.createdAt)} · calculation v{snapshot.calculationVersion} · cabinet engine v{snapshot.engineVersion} · printed{" "}
            {formatDateTime(new Date().toISOString())}
          </p>
          <p className="font-medium">{STATUS_LABELS[result.status]}</p>
          {view.outdated && (
            <p className="font-semibold text-destructive">
              OUTDATED: {view.isLatest ? "the project changed after this result was generated. Do not use for production." : "a newer result exists."}
            </p>
          )}
        </div>
        <PrintButton />
      </header>

      <SummaryReport result={result} />
      <IssuesReport issues={result.issues} />
      <div className="break-before-page" />
      <BomReport result={result} />
      <div className="break-before-page" />
      <CuttingListReport result={result} />
      <div className="break-before-page" />
      <EdgeBandingReport result={result} />
      <HardwareReport result={result} />

      <section className="space-y-6">
        <h2 className="break-before-page text-lg font-semibold">Cutting layouts</h2>
        {result.cuttingPlans.length === 0 && <p className="text-sm">No cutting layouts (materials without complete manufacturing data).</p>}
        {result.cuttingPlans.flatMap((plan) =>
          plan.boards.map((board) => (
            <figure key={`${plan.key}-${board.index}`} className="break-inside-avoid space-y-2">
              <figcaption className="text-sm">
                <span className="font-medium">
                  {plan.materialName} · {plan.thicknessMm} mm · board {board.index + 1} of {plan.boards.length}
                </span>{" "}
                · sheet {board.sheetLength} × {board.sheetWidth} mm · kerf {plan.settings.kerfMm} mm · trim {plan.settings.trimMm} mm · {board.placements.length} parts ·
                used {board.usedAreaM2} m² · waste {board.wasteAreaM2} m² · {board.utilizationPct} %
              </figcaption>
              <BoardSvg board={board} trimMm={plan.settings.trimMm} className="max-h-[60vh] border" />
              <ol className="columns-2 text-xs">
                {board.placements.map((p) => (
                  <li key={p.pieceId}>
                    {p.label}: {p.sizeX} × {p.sizeY} mm at ({p.x}, {p.y}){p.rotated ? ", rotated" : ""}
                  </li>
                ))}
              </ol>
            </figure>
          )),
        )}
      </section>
    </>
  );
}
