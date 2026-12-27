"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { CuttingPlan, ManufacturingPart } from "@/engines/manufacturing";
import { cn } from "@/lib/utils";

import { cuttingText, edgePosition, itemName, partName, partNote, pieceLabel } from "../engine-text";
import { MANUFACTURING_LABELS as M } from "../labels";
import { BoardSvg } from "./board-svg";

type PartInfo = Pick<ManufacturingPart, "id" | "instanceName" | "name" | "cutLength" | "cutWidth" | "length" | "width" | "thickness" | "grain" | "edges" | "notes">;

/** Material → board switcher with a to-scale board view, statistics and a part inspector. */
export function CuttingLayoutViewer({ plans, parts }: { plans: CuttingPlan[]; parts: PartInfo[] }) {
  const [planIndex, setPlanIndex] = useState(0);
  const [boardIndex, setBoardIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);

  if (!plans.length)
    return <p className="text-sm text-muted-foreground">Nuk ka plane prerjeje: asnjë material nuk ka të dhëna të plota prodhimi (shiko Kontrolli).</p>;

  const plan = plans[Math.min(planIndex, plans.length - 1)];
  const board = plan.boards[Math.min(boardIndex, Math.max(0, plan.boards.length - 1))];
  const part = selected ? parts.find((p) => p.id === selected) : undefined;
  const placement = board?.placements.find((p) => p.pieceId === selected);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Materiali">
        {plans.map((p, i) => (
          <Button
            key={p.key}
            size="sm"
            variant={p === plan ? "default" : "outline"}
            role="tab"
            aria-selected={p === plan}
            onClick={() => {
              setPlanIndex(i);
              setBoardIndex(0);
              setSelected(null);
            }}
          >
            {itemName(p.materialName)} · {p.thicknessMm} mm ({p.boards.length})
          </Button>
        ))}
      </div>

      <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4 lg:grid-cols-6">
        {[
          ["Madhësia e pllakës", `${plan.sheet.length} × ${plan.sheet.width} mm`],
          ["Pllaka", plan.boards.length],
          ["Përdorur", `${plan.usedAreaM2} m²`],
          ["Mbetje", `${plan.wasteAreaM2} m²`],
          ["Shfrytëzimi", `${plan.utilizationPct} %`],
          ["Sharra / buzët", `${plan.settings.kerfMm} / ${plan.settings.trimMm} mm`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-md border p-2">
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      {plan.warnings.map((w) => (
        <p key={w} className="text-sm text-amber-700 dark:text-amber-400">
          {cuttingText(w)}
        </p>
      ))}

      {board && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {plan.boards.map((b) => (
              <button
                key={b.index}
                type="button"
                onClick={() => {
                  setBoardIndex(b.index);
                  setSelected(null);
                }}
                className={cn("rounded-md border px-2 py-1 text-xs", b === board ? "border-primary bg-primary/10 font-medium" : "hover:bg-muted")}
              >
                Pllaka {b.index + 1} · {b.utilizationPct} %
              </button>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
            <div className="overflow-auto rounded-md border bg-muted/30 p-2">
              <BoardSvg board={board} trimMm={plan.settings.trimMm} selectedId={selected} onSelect={setSelected} />
              <p className="mt-1 text-xs text-muted-foreground">
                Pllaka {board.index + 1}: {board.placements.length} pjesë, përdorur {board.usedAreaM2} m², mbetje {board.wasteAreaM2} m² (shfrytëzimi {board.utilizationPct} %).
                Me vija = mbetje, vija e ndërprerë = prerja e buzëve, hapësira mes pjesëve = sharra. Fija shkon majtas → djathtas.
              </p>
            </div>
            <aside className="space-y-2 rounded-md border p-3 text-sm">
              {part && placement ? (
                <>
                  <p className="font-medium">{partName(part.name)}</p>
                  <p className="text-muted-foreground">{part.instanceName}</p>
                  <dl className="grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1">
                    <dt className="text-muted-foreground">Masa e prerjes</dt>
                    <dd>
                      {part.cutLength} × {part.cutWidth} × {part.thickness} mm
                    </dd>
                    <dt className="text-muted-foreground">Masa e gatshme</dt>
                    <dd>
                      {part.length} × {part.width} mm
                    </dd>
                    <dt className="text-muted-foreground">Pozicioni</dt>
                    <dd>
                      x {placement.x}, y {placement.y} mm{placement.rotated ? " · e rrotulluar 90°" : ""}
                    </dd>
                    <dt className="text-muted-foreground">Fija</dt>
                    <dd>{part.grain === "length" ? M.alongLength : M.noGrain}</dd>
                    <dt className="text-muted-foreground">Materiali</dt>
                    <dd>
                      {itemName(plan.materialName)} ({plan.materialId})
                    </dd>
                    <dt className="text-muted-foreground">Kantimi</dt>
                    <dd>{part.edges.map((e) => `${e.edge} ${edgePosition(e.position)}`).join(", ") || "–"}</dd>
                  </dl>
                  {part.notes.length > 0 && <p className="text-xs text-muted-foreground">{part.notes.map(partNote).join(" ")}</p>}
                </>
              ) : (
                <p className="text-muted-foreground">Zgjidh një pjesë në pllakë për ta parë.</p>
              )}
            </aside>
          </div>
        </>
      )}
      {plan.unplaced.length > 0 && (
        <div className="text-sm">
          <p className="font-medium text-destructive">Pjesë të pavendosura</p>
          <ul className="list-disc pl-5">
            {plan.unplaced.map((u) => (
              <li key={u.pieceId}>
                {pieceLabel(u.label)} ({u.length} × {u.width} mm): {cuttingText(u.reason)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
