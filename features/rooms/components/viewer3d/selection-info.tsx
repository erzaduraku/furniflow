"use client";

import { EyeOff } from "lucide-react";

import { Button } from "@/components/ui/button";

import { formatMm } from "../../format";
import { OPENING_LABELS, SWING_LABELS } from "../../labels";
import type { RoomModel } from "../../three/room-model";
import type { SelectionItem } from "../../types";
import { OBSTACLE_SPECS } from "../../calculations/obstacles";

type Row = [string, string];

const point = (x: number, y: number) => `${Math.round(x)}, ${Math.round(y)} mm`;

function rowsFor(model: RoomModel, item: SelectionItem | null): { title: string; rows: Row[] } {
  if (item?.kind === "wall" || item?.kind === "corner") {
    const wall = model.walls.find((w) => w.id === item.id);
    if (wall && item.kind === "corner") return { title: `Këndi ${wall.index + 1}`, rows: [["Lloji", "Kënd"], ["Pozicioni", point(wall.start.x, wall.start.y)]] };
    if (wall) {
      return {
        title: wall.label,
        rows: [
          ["Lloji", "Mur"],
          ["Gjatësia", formatMm(wall.lengthMm)],
          ["Trashësia", formatMm(wall.thicknessMm)],
          ["Lartësia", formatMm(wall.heightMm)],
          ["Fillimi", point(wall.start.x, wall.start.y)],
          ["Fundi", point(wall.end.x, wall.end.y)],
        ],
      };
    }
  }
  if (item?.kind === "opening") {
    const o = model.openings.find((x) => x.id === item.id);
    if (o) {
      const rows: Row[] = [
        ["Lloji", OPENING_LABELS[o.type]],
        ["Muri", o.wallLabel],
        ["Masat", `${formatMm(o.widthMm)} × ${formatMm(o.heightMm)}`],
        ["Nga fillimi i murit", formatMm(o.offsetMm)],
        ["Parapeti", formatMm(o.sillHeightMm)],
      ];
      if (o.type === "door" && o.swing) rows.push(["Hapja", `${SWING_LABELS[o.swing]}${o.swing === "sliding" || o.swing === "none" ? "" : o.opensInward ? ", brenda" : ", jashtë"}`]);
      return { title: OPENING_LABELS[o.type], rows };
    }
  }
  if (item?.kind === "obstacle") {
    const o = model.obstacles.find((x) => x.id === item.id);
    if (o) {
      return {
        title: o.name,
        rows: [
          ["Lloji", OBSTACLE_SPECS[o.type].label],
          ["Masat (Gj × Th × L)", `${Math.round(o.footprint.widthMm)} × ${Math.round(o.footprint.depthMm)} × ${Math.round(o.heightMm)} mm`],
          ["Qendra", point(o.footprint.center.x, o.footprint.center.y)],
          ["Nga dyshemeja", formatMm(o.zMm)],
          ["Rrotullimi", `${Math.round(o.footprint.rotationDeg * 10) / 10}°`],
          ["Muri", o.wallLabel ?? "Pa mur"],
        ],
      };
    }
  }
  const { innerBounds: b } = model;
  return {
    title: model.name,
    rows: [
      ["Lloji", "Dhomë"],
      ["Gjerësia × gjatësia", `${formatMm(b.maxX - b.minX)} × ${formatMm(b.maxY - b.minY)}`],
      ["Lartësia e tavanit", formatMm(model.ceilingHeightMm)],
      ["Muret", String(model.walls.length)],
      ["Hapjet", String(model.openings.length)],
      ["Objektet", String(model.obstacles.length)],
    ],
  };
}

/** Read-only summary of the 3D selection (the editable properties panel shares the same selection). */
export function SelectionInfo({
  model,
  item,
  onHideWall,
}: {
  model: RoomModel;
  item: SelectionItem | null;
  onHideWall: (id: string) => void;
}) {
  const { title, rows } = rowsFor(model, item);
  return (
    <div className="pointer-events-auto w-64 rounded-md border bg-background/95 p-3 text-xs shadow-md">
      <p className="mb-2 truncate text-sm font-medium">{title}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {item?.kind === "wall" && (
        <Button type="button" size="sm" variant="outline" className="mt-3 w-full" onClick={() => onHideWall(item.id)}>
          <EyeOff aria-hidden /> Fshih këtë mur
        </Button>
      )}
    </div>
  );
}
