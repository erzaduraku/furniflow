"use client";

import { EyeOff } from "lucide-react";

import { Button } from "@/components/ui/button";

import { formatMm } from "../../format";
import type { RoomModel } from "../../three/room-model";
import type { SelectionItem } from "../../types";
import { OBSTACLE_SPECS } from "../../calculations/obstacles";

type Row = [string, string];

const OPENING_LABEL = { door: "Door", window: "Window", passage: "Passage", other: "Opening" } as const;
const point = (x: number, y: number) => `${Math.round(x)}, ${Math.round(y)} mm`;

function rowsFor(model: RoomModel, item: SelectionItem | null): { title: string; rows: Row[] } {
  if (item?.kind === "wall" || item?.kind === "corner") {
    const wall = model.walls.find((w) => w.id === item.id);
    if (wall && item.kind === "corner") return { title: `Corner ${wall.index + 1}`, rows: [["Type", "Corner"], ["Position", point(wall.start.x, wall.start.y)]] };
    if (wall) {
      return {
        title: wall.label,
        rows: [
          ["Type", "Wall"],
          ["Length", formatMm(wall.lengthMm)],
          ["Thickness", formatMm(wall.thicknessMm)],
          ["Height", formatMm(wall.heightMm)],
          ["Start", point(wall.start.x, wall.start.y)],
          ["End", point(wall.end.x, wall.end.y)],
        ],
      };
    }
  }
  if (item?.kind === "opening") {
    const o = model.openings.find((x) => x.id === item.id);
    if (o) {
      const rows: Row[] = [
        ["Type", OPENING_LABEL[o.type]],
        ["Wall", o.wallLabel],
        ["Size", `${formatMm(o.widthMm)} × ${formatMm(o.heightMm)}`],
        ["From wall start", formatMm(o.offsetMm)],
        ["Sill height", formatMm(o.sillHeightMm)],
      ];
      if (o.type === "door" && o.swing) rows.push(["Opening", `${o.swing}${o.swing === "sliding" || o.swing === "none" ? "" : o.opensInward ? ", inward" : ", outward"}`]);
      return { title: OPENING_LABEL[o.type], rows };
    }
  }
  if (item?.kind === "obstacle") {
    const o = model.obstacles.find((x) => x.id === item.id);
    if (o) {
      return {
        title: o.name,
        rows: [
          ["Type", OBSTACLE_SPECS[o.type].label],
          ["Size (W × D × H)", `${Math.round(o.footprint.widthMm)} × ${Math.round(o.footprint.depthMm)} × ${Math.round(o.heightMm)} mm`],
          ["Centre", point(o.footprint.center.x, o.footprint.center.y)],
          ["Above floor", formatMm(o.zMm)],
          ["Rotation", `${Math.round(o.footprint.rotationDeg * 10) / 10}°`],
          ["Wall", o.wallLabel ?? "Free-standing"],
        ],
      };
    }
  }
  const { innerBounds: b } = model;
  return {
    title: model.name,
    rows: [
      ["Type", "Room"],
      ["Width × length", `${formatMm(b.maxX - b.minX)} × ${formatMm(b.maxY - b.minY)}`],
      ["Ceiling height", formatMm(model.ceilingHeightMm)],
      ["Walls", String(model.walls.length)],
      ["Openings", String(model.openings.length)],
      ["Objects", String(model.obstacles.length)],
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
          <EyeOff aria-hidden /> Hide this wall
        </Button>
      )}
    </div>
  );
}
