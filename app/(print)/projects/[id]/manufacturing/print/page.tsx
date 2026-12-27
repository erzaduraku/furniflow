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
import { itemName, pieceLabel } from "@/features/manufacturing/engine-text";
import { MANUFACTURING_LABELS as M } from "@/features/manufacturing/labels";
import { loadManufacturingView } from "@/features/manufacturing/queries/view";
import { formatDateTime } from "@/features/projects/format";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Dokumentet e prodhimit" };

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
          <h1 className="text-2xl font-semibold">Dokumentet e prodhimit · {project.name}</h1>
          <p>
            Projekti {project.code} · ID {project.id} · versioni i projektit {snapshot.projectVersion ?? "–"}
          </p>
          <p>
            Krijuar më {formatDateTime(snapshot.createdAt)} · llogaritja v{snapshot.calculationVersion} · kutitë v{snapshot.engineVersion} · printuar më{" "}
            {formatDateTime(new Date().toISOString())}
          </p>
          <p className="font-medium">{STATUS_LABELS[result.status]}</p>
          {view.outdated && (
            <p className="font-semibold text-destructive">
              E VJETRUAR: {view.isLatest ? "projekti ndryshoi pas këtij rezultati. Mos e përdor për prodhim." : "ka një rezultat më të ri."}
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
        <h2 className="break-before-page text-lg font-semibold">{M.layouts}</h2>
        {result.cuttingPlans.length === 0 && <p className="text-sm">Nuk ka plane prerjeje (materiale pa të dhëna të plota prodhimi).</p>}
        {result.cuttingPlans.flatMap((plan) =>
          plan.boards.map((board) => (
            <figure key={`${plan.key}-${board.index}`} className="break-inside-avoid space-y-2">
              <figcaption className="text-sm">
                <span className="font-medium">
                  {itemName(plan.materialName)} · {plan.thicknessMm} mm · pllaka {board.index + 1} nga {plan.boards.length}
                </span>{" "}
                · madhësia {board.sheetLength} × {board.sheetWidth} mm · sharra {plan.settings.kerfMm} mm · buzët {plan.settings.trimMm} mm · {board.placements.length} pjesë ·
                përdorur {board.usedAreaM2} m² · mbetje {board.wasteAreaM2} m² · {board.utilizationPct} %
              </figcaption>
              <BoardSvg board={board} trimMm={plan.settings.trimMm} className="max-h-[60vh] border" />
              <ol className="columns-2 text-xs">
                {board.placements.map((p) => (
                  <li key={p.pieceId}>
                    {pieceLabel(p.label)}: {p.sizeX} × {p.sizeY} mm te ({p.x}, {p.y}){p.rotated ? ", e rrotulluar" : ""}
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
