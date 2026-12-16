"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { CuttingPlan, ManufacturingPart } from "@/engines/manufacturing";
import { cn } from "@/lib/utils";

import { BoardSvg } from "./board-svg";

type PartInfo = Pick<ManufacturingPart, "id" | "instanceName" | "name" | "cutLength" | "cutWidth" | "length" | "width" | "thickness" | "grain" | "edges" | "notes">;

/** Material → board switcher with a to-scale board view, statistics and a part inspector. */
export function CuttingLayoutViewer({ plans, parts }: { plans: CuttingPlan[]; parts: PartInfo[] }) {
  const [planIndex, setPlanIndex] = useState(0);
  const [boardIndex, setBoardIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);

  if (!plans.length)
    return <p className="text-sm text-muted-foreground">No cutting layouts: no material has complete manufacturing data (see Validation).</p>;

  const plan = plans[Math.min(planIndex, plans.length - 1)];
  const board = plan.boards[Math.min(boardIndex, Math.max(0, plan.boards.length - 1))];
  const part = selected ? parts.find((p) => p.id === selected) : undefined;
  const placement = board?.placements.find((p) => p.pieceId === selected);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Material">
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
            {p.materialName} · {p.thicknessMm} mm ({p.boards.length})
          </Button>
        ))}
      </div>

      <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4 lg:grid-cols-6">
        {[
          ["Sheet", `${plan.sheet.length} × ${plan.sheet.width} mm`],
          ["Sheets", plan.boards.length],
          ["Used", `${plan.usedAreaM2} m²`],
          ["Waste", `${plan.wasteAreaM2} m²`],
          ["Utilization", `${plan.utilizationPct} %`],
          ["Kerf / trim", `${plan.settings.kerfMm} / ${plan.settings.trimMm} mm`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-md border p-2">
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      {plan.warnings.map((w) => (
        <p key={w} className="text-sm text-amber-700 dark:text-amber-400">
          {w}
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
                Board {b.index + 1} · {b.utilizationPct} %
              </button>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
            <div className="overflow-auto rounded-md border bg-muted/30 p-2">
              <BoardSvg board={board} trimMm={plan.settings.trimMm} selectedId={selected} onSelect={setSelected} />
              <p className="mt-1 text-xs text-muted-foreground">
                Board {board.index + 1}: {board.placements.length} parts, used {board.usedAreaM2} m², waste {board.wasteAreaM2} m² ({board.utilizationPct} % used).
                Hatched = offcut, dashed line = trim, gaps between parts = kerf. Grain runs left → right.
              </p>
            </div>
            <aside className="space-y-2 rounded-md border p-3 text-sm">
              {part && placement ? (
                <>
                  <p className="font-medium">{part.name}</p>
                  <p className="text-muted-foreground">{part.instanceName}</p>
                  <dl className="grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1">
                    <dt className="text-muted-foreground">Cut size</dt>
                    <dd>
                      {part.cutLength} × {part.cutWidth} × {part.thickness} mm
                    </dd>
                    <dt className="text-muted-foreground">Finished</dt>
                    <dd>
                      {part.length} × {part.width} mm
                    </dd>
                    <dt className="text-muted-foreground">Position</dt>
                    <dd>
                      x {placement.x}, y {placement.y} mm{placement.rotated ? " · rotated 90°" : ""}
                    </dd>
                    <dt className="text-muted-foreground">Grain</dt>
                    <dd>{part.grain === "length" ? "along length" : "none"}</dd>
                    <dt className="text-muted-foreground">Material</dt>
                    <dd>
                      {plan.materialName} ({plan.materialId})
                    </dd>
                    <dt className="text-muted-foreground">Banding</dt>
                    <dd>{part.edges.map((e) => `${e.edge} ${e.position}`).join(", ") || "–"}</dd>
                  </dl>
                  {part.notes.length > 0 && <p className="text-xs text-muted-foreground">{part.notes.join(" ")}</p>}
                </>
              ) : (
                <p className="text-muted-foreground">Select a part on the board to inspect it.</p>
              )}
            </aside>
          </div>
        </>
      )}
      {plan.unplaced.length > 0 && (
        <div className="text-sm">
          <p className="font-medium text-destructive">Unplaced parts</p>
          <ul className="list-disc pl-5">
            {plan.unplaced.map((u) => (
              <li key={u.pieceId}>
                {u.label} ({u.length} × {u.width} mm): {u.reason}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
