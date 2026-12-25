"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type Konva from "konva";
import { Circle, Group, Label, Layer, Line, Rect, Shape, Stage, Tag, Text } from "react-konva";

import { fitBounds, screenToWorld, worldToScreen, type Size, type Viewport } from "@/features/rooms/calculations/coordinates";
import { add, inwardNormal, orientation, pointAlongWall, projectOnWall, roomBounds, scale, sub, wallAngleDeg, wallLength, wallOutline } from "@/features/rooms/calculations/geometry";
import { footprintCorners, obstacleFootprint } from "@/features/rooms/calculations/obstacles";
import { moveObstacle, slideOpening } from "@/features/rooms/editor/document-ops";
import { useRoomEditor } from "@/features/rooms/store/editor-store";
import type { Opening, Point, RoomDocument, Wall } from "@/features/rooms/types";
import { floorAreaM2, wallName } from "@/lib/kitchen/room-shapes";

import { OPENING_LABELS, ROOM_LABELS } from "../../labels";
import { usePlanColors, type PlanColors } from "./plan-colors";

const GRID_PX = 25;
const PADDING_PX = 96;
const SNAP_MM = 10;

type View = { doc: RoomDocument; viewport: Viewport; colors: PlanColors; orient: number };

const flat = (points: Point[], v: Viewport) => points.flatMap((p) => {
  const s = worldToScreen(p, v);
  return [s.x, s.y];
});
/** Text angle that is never upside down. */
const upright = (deg: number) => (deg > 90 && deg <= 270 ? deg - 180 : deg);

/** A label centred on a point, turned with its wall, on a white pill. */
function Pill({ at, deg, text, color, background, size = 15, bold = true }: { at: Point; deg: number; text: string; color: string; background: string; size?: number; bold?: boolean }) {
  const ref = useRef<Konva.Label>(null);
  useEffect(() => {
    const node = ref.current;
    if (node) node.offset({ x: node.width() / 2, y: node.height() / 2 });
  });
  return (
    <Label ref={ref} x={at.x} y={at.y} rotation={upright(deg)} listening={false}>
      <Tag fill={background} cornerRadius={6} />
      <Text text={text} fontSize={size} fontStyle={bold ? "600" : "400"} fontFamily="Inter, sans-serif" fill={color} padding={6} />
    </Label>
  );
}

/** Measured line outside a wall with end ticks, as on a workshop drawing. */
function WallDimension({ wall, name, view }: { wall: Wall; name: string; view: View }) {
  const { viewport: v, colors, orient } = view;
  const out = scale(inwardNormal(wall, orient), -1);
  const shift = scale(out, wall.thicknessMm * v.scale + 30);
  const a = add(worldToScreen(wall.start, v), shift);
  const b = add(worldToScreen(wall.end, v), shift);
  const tick = scale(out, 9);
  return (
    <Group listening={false}>
      <Line points={[a.x, a.y, b.x, b.y]} stroke={colors.primary} strokeWidth={1.5} />
      {[a, b].map((p, i) => (
        <Line key={i} points={[p.x - tick.x, p.y - tick.y, p.x + tick.x, p.y + tick.y]} stroke={colors.primary} strokeWidth={1.5} />
      ))}
      <Pill at={scale(add(a, b), 0.5)} deg={wallAngleDeg(wall)} text={`${name} · ${Math.round(wallLength(wall))}`} color={colors.primary} background={colors.card} />
    </Group>
  );
}

function OpeningShape({ opening: o, wall, view, selected }: { opening: Opening; wall: Wall; view: View; selected: boolean }) {
  const { viewport: v, colors, orient } = view;
  const n = inwardNormal(wall, orient);
  const out = scale(n, -wall.thicknessMm);
  const p0 = pointAlongWall(wall, o.offsetMm);
  const p1 = pointAlongWall(wall, o.offsetMm + o.widthMm);
  const s = (p: Point) => worldToScreen(p, v);
  const mid = scale(add(s(p0), s(p1)), 0.5);
  const labelAt = add(mid, scale(n, -(wall.thicknessMm * v.scale + 28)));
  const name = OPENING_LABELS.names[o.type];
  return (
    <>
      <Line points={flat([p0, p1, add(p1, out), add(p0, out)], v)} closed fill={o.type === "window" ? colors.accent : colors.card} stroke={selected || o.type === "window" ? colors.primary : undefined} strokeWidth={selected ? 3 : 1.5} />
      {o.type === "window" && <Line points={flat([add(p0, scale(out, 0.5)), add(p1, scale(out, 0.5))], v)} stroke={colors.primary} strokeWidth={2} />}
      {o.type === "door" && o.swing !== "none" && o.swing !== "sliding" && (
        <Shape
          listening={false}
          sceneFunc={(ctx) => {
            const leaves: [Point, Point, number][] =
              o.swing === "double" ? [[p0, p1, 0.5], [p1, p0, 0.5]] : o.swing === "right" ? [[p1, p0, 1]] : [[p0, p1, 1]];
            const dir = o.opensInward ? n : scale(n, -1);
            const face = o.opensInward ? { x: 0, y: 0 } : out;
            for (const [from, to, part] of leaves) {
              const hinge = s(add(from, face));
              const closed = s(add(add(from, face), scale(sub(to, from), part)));
              const open = s(add(add(from, face), scale(dir, o.widthMm * part)));
              const turn = (closed.x - hinge.x) * (open.y - hinge.y) - (closed.y - hinge.y) * (open.x - hinge.x);
              ctx.setLineDash([]);
              ctx.strokeStyle = colors.wall;
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.moveTo(hinge.x, hinge.y);
              ctx.lineTo(open.x, open.y);
              ctx.stroke();
              ctx.setLineDash([6, 5]);
              ctx.strokeStyle = colors.muted;
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.arc(hinge.x, hinge.y, Math.hypot(open.x - hinge.x, open.y - hinge.y), Math.atan2(closed.y - hinge.y, closed.x - hinge.x), Math.atan2(open.y - hinge.y, open.x - hinge.x), turn < 0);
              ctx.stroke();
            }
          }}
        />
      )}
      <Pill at={labelAt} deg={wallAngleDeg(wall)} text={`${name} ${o.widthMm}`} color={o.type === "window" ? colors.primary : colors.ink} background={colors.card} size={14} />
    </>
  );
}

type Drag = { kind: "opening" | "obstacle"; id: string };

/** Top plan of the room. With `editable`, doors, windows and connections slide along their wall. */
export default function RoomPlanCanvas({ editable = false, dimensions = true, note }: { editable?: boolean; dimensions?: boolean; note?: string }) {
  const container = useRef<HTMLDivElement>(null);
  const stage = useRef<Konva.Stage>(null);
  const drag = useRef<Drag | null>(null);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const colors = usePlanColors();
  const doc = useRoomEditor((s) => s.doc);
  const selection = useRoomEditor((s) => s.selection);
  const canEdit = useRoomEditor((s) => s.canEdit) && editable;

  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setSize({ width: Math.floor(entry.contentRect.width), height: Math.floor(entry.contentRect.height) }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const up = () => {
      if (!drag.current) return;
      drag.current = null;
      useRoomEditor.getState().endInteraction();
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);

  const walls = doc?.walls;
  const viewport = useMemo(() => {
    const bounds = walls && roomBounds(walls);
    return bounds && size.width > 0 ? fitBounds(bounds, size, PADDING_PX) : null;
  }, [walls, size]);

  const start = (item: Drag) => () => {
    const state = useRoomEditor.getState();
    state.setSelection([item]);
    if (!canEdit) return;
    drag.current = item;
    state.beginInteraction();
  };
  const move = () => {
    const item = drag.current;
    const p = stage.current?.getPointerPosition();
    if (!item || !p || !viewport) return;
    const world = screenToWorld(p, viewport);
    useRoomEditor.getState().updateInteraction((base) => {
      if (item.kind === "opening") {
        const opening = base.openings.find((o) => o.id === item.id);
        const wall = base.walls.find((w) => w.id === opening?.wallId);
        if (!opening || !wall) return base;
        const { along } = projectOnWall(wall, world, orientation(base.walls));
        const offset = Math.round((along - opening.widthMm / 2) / SNAP_MM) * SNAP_MM;
        return slideOpening(base, item.id, offset + opening.widthMm / 2);
      }
      return moveObstacle(base, item.id, { x: Math.round(world.x / SNAP_MM) * SNAP_MM, y: Math.round(world.y / SNAP_MM) * SNAP_MM });
    });
  };

  const orient = doc ? orientation(doc.walls) : 0;
  const isSelected = (id: string) => selection.some((s) => s.id === id);
  const bounds = doc && roomBounds(doc.walls);
  const center = bounds && viewport ? worldToScreen({ x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2 }, viewport) : null;
  const cursor = (value: string) => () => {
    if (canEdit && container.current) container.current.style.cursor = value;
  };

  return (
    <div ref={container} role="img" aria-label={ROOM_LABELS.plan} className="relative h-[clamp(420px,68vh,640px)] w-full overflow-hidden rounded-[10px] touch-none select-none">
      {doc && viewport && colors && center && (
        <Stage ref={stage} width={size.width} height={size.height} onPointerMove={move}>
          <Layer listening={false}>
            <Grid size={size} color={colors.grid} />
            <Line points={flat(doc.walls.map((w) => w.start), viewport)} closed fill={colors.floor} />
            {doc.walls.map((w, i) => (
              <Line key={w.id} points={flat(wallOutline(doc.walls, i, orient), viewport)} closed fill={colors.wall} />
            ))}
            {dimensions && doc.walls.map((w) => <WallDimension key={w.id} wall={w} name={wallName(doc.walls, w.id)} view={{ doc, viewport, colors, orient }} />)}
            {dimensions ? (
              <>
                <Pill at={{ x: center.x, y: center.y - 14 }} deg={0} text={`${floorAreaM2(doc.walls).toFixed(2)} m²`} color={colors.muted} background={colors.floor} size={24} />
                <Pill at={{ x: center.x, y: center.y + 20 }} deg={0} text={ROOM_LABELS.ceiling(doc.ceilingHeightMm)} color={colors.muted} background={colors.floor} size={15} bold={false} />
              </>
            ) : (
              note && <Pill at={center} deg={0} text={note} color={colors.muted} background={colors.floor} size={16} bold={false} />
            )}
          </Layer>
          <Layer>
            {doc.openings.map((o) => {
              const wall = doc.walls.find((w) => w.id === o.wallId);
              return wall ? (
                <Group key={o.id} onPointerDown={start({ kind: "opening", id: o.id })} onMouseEnter={cursor("grab")} onMouseLeave={cursor("")}>
                  <OpeningShape opening={o} wall={wall} view={{ doc, viewport, colors, orient }} selected={isSelected(o.id)} />
                </Group>
              ) : null;
            })}
            {doc.obstacles.map((o) => {
              const fp = obstacleFootprint(o, doc.walls, orient);
              const at = worldToScreen(fp.center, viewport);
              const water = o.type === "water_connection" || o.type === "drainage";
              const name = water ? OPENING_LABELS.water : (OPENING_LABELS.names[o.type === "other" ? "custom" : o.type] ?? "");
              return (
                <Group key={o.id} onPointerDown={start({ kind: "obstacle", id: o.id })} onMouseEnter={cursor("grab")} onMouseLeave={cursor("")}>
                  {/* Large enough for a finger. */}
                  <Circle x={at.x} y={at.y} radius={22} fill={colors.floor} opacity={0.01} />
                  {water ? (
                    <Circle x={at.x} y={at.y} radius={9} fill={colors.info} stroke={isSelected(o.id) ? colors.primary : undefined} strokeWidth={3} />
                  ) : (
                    <Line points={flat(footprintCorners(fp), viewport)} closed fill={colors.grid} stroke={isSelected(o.id) ? colors.primary : colors.muted} strokeWidth={isSelected(o.id) ? 3 : 1.5} />
                  )}
                  <Text x={at.x + 14} y={at.y + 8} text={name} fontSize={14} fontFamily="Inter, sans-serif" fill={water ? colors.info : colors.ink} listening={false} />
                </Group>
              );
            })}
          </Layer>
        </Stage>
      )}
    </div>
  );
}

function Grid({ size, color }: { size: Size; color: string }) {
  const columns = Math.floor(size.width / GRID_PX);
  const rows = Math.floor(size.height / GRID_PX);
  return (
    <>
      {Array.from({ length: columns }, (_, i) => (
        <Rect key={`c${i}`} x={(i + 1) * GRID_PX} y={0} width={1} height={size.height} fill={color} />
      ))}
      {Array.from({ length: rows }, (_, i) => (
        <Rect key={`r${i}`} x={0} y={(i + 1) * GRID_PX} width={size.width} height={1} fill={color} />
      ))}
    </>
  );
}
