"use client";

import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { objectBox } from "@/features/furniture/layout/objects";
import type { RoomContext } from "@/features/furniture/layout/collision";
import { categoryOf } from "@/features/furniture/layout/placement";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";
import { kindOf } from "@/lib/kitchen/cabinets";
import { wallName } from "@/lib/kitchen/room-shapes";
import { alongOf, sameDirection, type RunFrame } from "@/lib/kitchen/run-frame";
import { gapsOf, type KitchenRun, type Unit } from "@/lib/kitchen/units";
import { cn } from "@/lib/utils";

import { ADJUST_LABELS as L } from "../../labels";

const PAD = 150;
const DIMENSION_ROOM = 320;
/** Fillers get their own line of dimensions: the number is wider than the strip. */
const FILLER_LINE = 110;
const MIN_HIT_MM = 200;

type Props = {
  ctx: RoomContext;
  layout: LayoutDocument;
  runs: KitchenRun[];
  frame: RunFrame;
  selectedId: string | null;
  onSelect: (id: string) => void;
  allSizes: boolean;
};

/** One wall seen from the front; heights and widths in millimetres. */
export function WallElevation({ ctx, layout, runs, frame, selectedId, onSelect, allSizes }: Props) {
  const canEdit = useLayoutEditor((s) => s.canEdit);
  const room = ctx.doc;
  const wall = room.walls.find((w) => w.id === frame.wallId);
  const ceiling = room.ceilingHeightMm;
  const length = frame.lengthMm;
  const y = (heightMm: number) => ceiling - heightMm;
  const forward = wall ? frame.origin.x === wall.start.x && frame.origin.y === wall.start.y : true;
  const openings = room.openings
    .filter((o) => o.wallId === frame.wallId)
    .map((o) => ({ ...o, s: forward ? o.offsetMm : length - o.offsetMm - o.widthMm }));
  const hoods = (layout.objects ?? []).flatMap((o) => {
    const box = o.catalogId.startsWith("aspirator") ? objectBox(o) : null;
    if (!box || !sameDirection(box.rotationDeg, frame.rotationDeg)) return [];
    const s = alongOf(frame, box.origin);
    return s > -1 && s < length ? [{ id: o.id, s, box }] : [];
  });
  const fillers = runs.flatMap((run) =>
    gapsOf(ctx, layout, run).flatMap(({ filler, from }) => (filler ? [{ run, unit: { id: filler.id, kind: "filler" as const, s: from, widthMm: filler.config.width }, cabinet: filler }] : [])),
  );
  const units = [...runs.flatMap((run) => run.units.map((unit) => ({ run, unit, cabinet: layout.cabinets.find((c) => c.id === unit.id) }))), ...fillers];
  const base = units.filter((u) => u.run.level === "base");
  const extra = allSizes && fillers.some((f) => f.run.level === "base") ? FILLER_LINE : 0;

  return (
    <svg viewBox={`${-PAD} ${-PAD} ${length + PAD * 2} ${ceiling + PAD + DIMENSION_ROOM + extra}`} className="max-h-[52vh] w-full" role="group" aria-label={wall ? wallName(room.walls, wall.id) : L.island}>
      <line x1={-PAD / 2} x2={length + PAD / 2} y1={y(ceiling)} y2={y(ceiling)} strokeDasharray="60 45" strokeWidth={8} className="stroke-muted-2" />
      <text x={length + PAD / 2} y={y(ceiling) - 30} textAnchor="end" fontSize={90} className="fill-muted-2">
        {L.ceiling}
      </text>
      <line x1={-PAD / 2} x2={length + PAD / 2} y1={y(0)} y2={y(0)} strokeWidth={14} className="stroke-foreground" />

      {openings.map((o) => (
        <rect key={o.id} x={o.s} y={y(o.sillHeightMm + o.heightMm)} width={o.widthMm} height={o.heightMm} className={o.type === "window" ? "fill-info-soft/60 stroke-info" : "fill-surface-2 stroke-muted-2"} strokeWidth={10} />
      ))}

      {units.map(({ unit, cabinet }) => (
        <ElevationUnit key={unit.id} unit={unit} cabinet={cabinet} y={y} selected={unit.id === selectedId} onSelect={canEdit ? onSelect : undefined} />
      ))}
      {base.map(({ unit, cabinet }) =>
        (cabinet && categoryOf(cabinet.config) === "tall") ? null : (
          <rect key={`top-${unit.id}`} x={unit.s} y={y((cabinet?.config.height ?? baseHeight(layout)) + 38)} width={unit.widthMm} height={38} className="pointer-events-none fill-wood" />
        ),
      )}
      {hoods.map(({ id, s, box }) => (
        <g key={id} className="pointer-events-none fill-card stroke-ink-2" strokeWidth={10}>
          <rect x={s + box.widthMm / 2 - 90} y={y(box.topMm)} width={180} height={box.topMm - box.bottomMm - 140} />
          <path d={`M${s},${y(box.bottomMm)}h${box.widthMm}l-40,-140h${80 - box.widthMm}Z`} />
        </g>
      ))}

      <Dimension from={0} to={length} at={y(0) + (allSizes ? 230 : 130) + extra} />
      {allSizes && base.map(({ unit }) => <Dimension key={`d-${unit.id}`} from={unit.s} to={unit.s + unit.widthMm} at={y(0) + 90 + (unit.kind === "filler" ? FILLER_LINE : 0)} />)}
      {allSizes &&
        units
          .filter((u) => u.run.level === "upper")
          .map(({ unit, cabinet }) => <Dimension key={`u-${unit.id}`} from={unit.s} to={unit.s + unit.widthMm} at={y((cabinet?.placement.elevationMm ?? 0) + (cabinet?.config.height ?? 0)) - 70 - (unit.kind === "filler" ? FILLER_LINE : 0)} />)}
    </svg>
  );
}

const baseHeight = (layout: LayoutDocument) => layout.cabinets.find((c) => c.config.type.startsWith("base_"))?.config.height ?? 880;

function Dimension({ from, to, at }: { from: number; to: number; at: number }) {
  return (
    <g className="pointer-events-none stroke-primary" strokeWidth={6}>
      <line x1={from} x2={to} y1={at} y2={at} />
      <line x1={from} x2={from} y1={at - 35} y2={at + 35} />
      <line x1={to} x2={to} y1={at - 35} y2={at + 35} />
      <rect x={(from + to) / 2 - 110} y={at - 45} width={220} height={90} className="fill-card stroke-none" />
      <text x={(from + to) / 2} y={at} textAnchor="middle" dominantBaseline="central" fontSize={80} className="fill-primary stroke-none font-semibold">
        {Math.round(to - from)}
      </text>
    </g>
  );
}

type Shown = Omit<Unit, "kind"> & { kind: Unit["kind"] | "filler" };

function ElevationUnit({ unit, cabinet, y, selected, onSelect }: { unit: Shown; cabinet: PlacedCabinet | undefined; y: (mm: number) => number; selected: boolean; onSelect?: (id: string) => void }) {
  const height = cabinet?.config.height ?? 880;
  const bottom = cabinet?.placement.elevationMm ?? 0;
  const plinth = cabinet?.config.base?.height ?? (unit.kind === "dishwasher" ? 100 : 0);
  const x = unit.s;
  const w = unit.widthMm;
  const top = y(bottom + height);
  const frontHeight = height - plinth;
  const section = cabinet?.config.sections[0];
  const kind = unit.kind === "dishwasher" || !cabinet ? "dishwasher" : kindOf(cabinet.config);
  const drawers = kind === "drawer" ? (section?.drawerCount ?? 3) : 0;
  const doors = section?.front === "doors" ? section.doorCount : 0;
  const name = cabinet?.name ?? "";
  const label = name || L.kinds.appliance;
  const labelWidth = Math.max(460, label.length * 40 + 80);
  return (
    <g
      onClick={onSelect && (() => onSelect(unit.id))}
      onKeyDown={onSelect && ((e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(unit.id)))}
      tabIndex={onSelect ? 0 : undefined}
      role={onSelect ? "button" : undefined}
      aria-label={name || undefined}
      aria-pressed={onSelect ? selected : undefined}
      className={cn(onSelect && "cursor-pointer outline-none focus-visible:opacity-70")}
    >
      <rect x={x} y={top} width={w} height={frontHeight} className={cn("fill-surface-2/60 stroke-ink-2", selected && "fill-accent stroke-primary")} strokeWidth={selected ? 30 : 8} />
      {plinth > 0 && <rect x={x} y={y(bottom + plinth)} width={w} height={plinth} className="fill-ink-2" />}
      <g className={cn("pointer-events-none stroke-ink-2", selected && "stroke-primary")} strokeWidth={12} fill="none">
        {Array.from({ length: drawers }, (_, i) => {
          const h = frontHeight / drawers;
          return (
            <g key={i}>
              {i > 0 && <line x1={x} x2={x + w} y1={top + i * h} y2={top + i * h} strokeWidth={8} />}
              <line x1={x + w / 2 - 80} x2={x + w / 2 + 80} y1={top + i * h + h / 2} y2={top + i * h + h / 2} />
            </g>
          );
        })}
        {doors === 2 && <line x1={x + w / 2} x2={x + w / 2} y1={top} y2={top + frontHeight} strokeWidth={8} />}
        {doors > 0 &&
          (doors === 2 ? [w / 2 - 50, w / 2 + 50] : [w - 70]).map((dx) => <line key={dx} x1={x + dx} x2={x + dx} y1={top + 80} y2={top + 260} />)}
        {kind === "dishwasher" && <line x1={x + w * 0.2} x2={x + w * 0.8} y1={top + 90} y2={top + 90} />}
        {(kind === "hob" || kind === "oven") && <rect x={x + 60} y={top + (kind === "oven" ? frontHeight * 0.35 : 80)} width={w - 120} height={Math.min(420, frontHeight - 240)} className="fill-foreground/80" />}
        {kind === "fridge" && <line x1={x} x2={x + w} y1={top + frontHeight * 0.3} y2={top + frontHeight * 0.3} strokeWidth={8} />}
        {kind === "open" && <line x1={x} x2={x + w} y1={top + frontHeight / 2} y2={top + frontHeight / 2} strokeWidth={8} />}
      </g>
      {kind === "filler" && onSelect && <rect x={x + w / 2 - Math.max(w, MIN_HIT_MM) / 2} y={top} width={Math.max(w, MIN_HIT_MM)} height={height} fill="none" pointerEvents="all" />}
      {selected && (
        <g className="pointer-events-none">
          <rect x={x + w / 2 - labelWidth / 2} y={top - 150} width={labelWidth} height={110} rx={55} className="fill-primary" />
          <text x={x + w / 2} y={top - 95} textAnchor="middle" dominantBaseline="central" fontSize={70} className="fill-primary-foreground font-semibold">
            {label}
          </text>
        </g>
      )}
    </g>
  );
}
