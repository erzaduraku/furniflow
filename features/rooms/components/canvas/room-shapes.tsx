"use client";

import { Circle, Group, Line, Rect, Shape, Text } from "react-konva";

import { visibleGridStep, worldToScreen, type Size, type Viewport } from "../../calculations/coordinates";
import { add, inwardNormal, pointAlongWall, scale, sub, wallAngleDeg, wallLength, wallOutline } from "../../calculations/geometry";
import { footprintCorners, obstacleFootprint } from "../../calculations/obstacles";
import { ROTATE_HANDLE_PX, obstacleHandles } from "../../hooks/use-canvas-pointer";
import type { Obstacle, Opening, Point, RoomDocument, Wall } from "../../types";
import { COLORS, FONT, OBSTACLE_COLORS, OBSTACLE_SHORT } from "./palette";

// Presentational Konva shapes. Every coordinate is converted from millimeters with `worldToScreen`;
// no node is draggable or mutated directly.

type View = { viewport: Viewport };

const flat = (points: Point[], viewport: Viewport) => points.flatMap((p) => {
  const s = worldToScreen(p, viewport);
  return [s.x, s.y];
});

/** Readable text angle: keeps labels upright. */
const uprightDeg = (deg: number) => (deg > 90 && deg <= 270 ? deg - 180 : deg);

export function Grid({ viewport, size, gridMm }: View & { size: Size; gridMm: number }) {
  const step = visibleGridStep(gridMm, viewport.scale);
  const major = step * 10;
  return (
    <Shape
      listening={false}
      sceneFunc={(ctx) => {
        const minX = -viewport.x / viewport.scale;
        const minY = -viewport.y / viewport.scale;
        const maxX = (size.width - viewport.x) / viewport.scale;
        const maxY = (size.height - viewport.y) / viewport.scale;
        for (const [spacing, color] of [[step, COLORS.gridMinor], [major, COLORS.gridMajor]] as const) {
          ctx.beginPath();
          for (let x = Math.ceil(minX / spacing) * spacing; x <= maxX; x += spacing) {
            const sx = Math.round(x * viewport.scale + viewport.x) + 0.5;
            ctx.moveTo(sx, 0);
            ctx.lineTo(sx, size.height);
          }
          for (let y = Math.ceil(minY / spacing) * spacing; y <= maxY; y += spacing) {
            const sy = Math.round(y * viewport.scale + viewport.y) + 0.5;
            ctx.moveTo(0, sy);
            ctx.lineTo(size.width, sy);
          }
          ctx.strokeStyle = color;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }}
    />
  );
}

export function Floor({ doc, viewport }: View & { doc: RoomDocument }) {
  if (doc.walls.length < 3) return null;
  return <Line points={flat(doc.walls.map((w) => w.start), viewport)} closed fill={COLORS.floor} listening={false} />;
}

export function Walls({
  doc,
  viewport,
  orient,
  selectedIds,
  invalidIds,
}: View & { doc: RoomDocument; orient: number; selectedIds: Set<string>; invalidIds: Set<string> }) {
  return (
    <>
      {doc.walls.map((wall, i) => {
        const color = invalidIds.has(wall.id) ? COLORS.invalid : selectedIds.has(wall.id) ? COLORS.wallSelected : COLORS.wall;
        return <Line key={wall.id} points={flat(wallOutline(doc.walls, i, orient), viewport)} closed fill={color} listening={false} />;
      })}
    </>
  );
}

export function Corners({ doc, viewport, selectedIds }: View & { doc: RoomDocument; selectedIds: Set<string> }) {
  return (
    <>
      {doc.walls.map((wall) => {
        const p = worldToScreen(wall.start, viewport);
        const selected = selectedIds.has(wall.id);
        return (
          <Circle
            key={wall.id}
            x={p.x}
            y={p.y}
            radius={selected ? 6 : 4}
            fill={selected ? COLORS.selection : "#ffffff"}
            stroke={COLORS.selection}
            strokeWidth={1.5}
            listening={false}
          />
        );
      })}
    </>
  );
}

export function Openings({
  doc,
  viewport,
  orient,
  selectedIds,
  invalidIds,
}: View & { doc: RoomDocument; orient: number; selectedIds: Set<string>; invalidIds: Set<string> }) {
  return (
    <>
      {doc.openings.map((o) => {
        const wall = doc.walls.find((w) => w.id === o.wallId);
        if (!wall) return null;
        const highlight = invalidIds.has(o.id) ? COLORS.invalid : selectedIds.has(o.id) ? COLORS.selection : null;
        return <OpeningShape key={o.id} opening={o} wall={wall} orient={orient} viewport={viewport} highlight={highlight} />;
      })}
    </>
  );
}

function OpeningShape({ opening: o, wall, orient, viewport, highlight }: View & { opening: Opening; wall: Wall; orient: number; highlight: string | null }) {
  const n = inwardNormal(wall, orient);
  const out = scale(n, -wall.thicknessMm);
  const p0 = pointAlongWall(wall, o.offsetMm);
  const p1 = pointAlongWall(wall, o.offsetMm + o.widthMm);
  const gap = [p0, p1, add(p1, out), add(p0, out)];
  const s = (p: Point) => worldToScreen(p, viewport);
  const mid = (a: Point, b: Point) => scale(add(a, b), 0.5);

  return (
    <Group listening={false}>
      <Line points={flat(gap, viewport)} closed fill={COLORS.floor} stroke={highlight ?? COLORS.dimension} strokeWidth={highlight ? 2 : 1} />
      {o.type === "window" && (
        <>
          {[0, 0.5, 1].map((t) => {
            const shift = scale(out, t);
            return <Line key={t} points={flat([add(p0, shift), add(p1, shift)], viewport)} stroke={COLORS.window} strokeWidth={t === 0.5 ? 2 : 1} />;
          })}
        </>
      )}
      {o.type === "door" && (o.swing === "left" || o.swing === "right" || o.swing === "double") && (
        <Shape
          stroke={highlight ?? COLORS.door}
          strokeWidth={1.5}
          sceneFunc={(ctx, shape) => {
            const leaves: [Point, Point, number][] =
              o.swing === "double"
                ? [[p0, p1, o.widthMm / 2], [p1, p0, o.widthMm / 2]]
                : o.swing === "left"
                  ? [[p0, p1, o.widthMm]]
                  : [[p1, p0, o.widthMm]];
            const dir = o.opensInward ? n : scale(n, -1);
            const face = o.opensInward ? { x: 0, y: 0 } : out;
            ctx.beginPath();
            for (const [hingeWorld, otherWorld, width] of leaves) {
              const hinge = s(add(hingeWorld, face));
              const closed = s(add(add(hingeWorld, face), scale(sub(otherWorld, hingeWorld), width / o.widthMm)));
              const open = s(add(add(hingeWorld, face), scale(dir, width)));
              const r = Math.hypot(open.x - hinge.x, open.y - hinge.y);
              const a1 = Math.atan2(closed.y - hinge.y, closed.x - hinge.x);
              const a2 = Math.atan2(open.y - hinge.y, open.x - hinge.x);
              const crossZ = (closed.x - hinge.x) * (open.y - hinge.y) - (closed.y - hinge.y) * (open.x - hinge.x);
              ctx.moveTo(hinge.x, hinge.y);
              ctx.lineTo(open.x, open.y);
              ctx.moveTo(closed.x, closed.y);
              ctx.arc(hinge.x, hinge.y, r, a1, a2, crossZ < 0);
            }
            ctx.strokeShape(shape);
          }}
        />
      )}
      {o.type === "door" && o.swing === "sliding" && (
        <>
          <Line points={flat([add(p0, scale(out, 0.35)), add(mid(p0, p1), scale(out, 0.35))], viewport)} stroke={COLORS.door} strokeWidth={2} />
          <Line points={flat([add(mid(p0, p1), scale(out, 0.65)), add(p1, scale(out, 0.65))], viewport)} stroke={COLORS.door} strokeWidth={2} />
        </>
      )}
      {(o.type === "passage" || o.type === "other" || (o.type === "door" && o.swing === "none")) && (
        <Line points={flat([add(p0, scale(out, 0.5)), add(p1, scale(out, 0.5))], viewport)} stroke={COLORS.dimension} dash={[4, 4]} />
      )}
    </Group>
  );
}

export function Obstacles({
  doc,
  viewport,
  orient,
  selectedIds,
  invalidIds,
}: View & { doc: RoomDocument; orient: number; selectedIds: Set<string>; invalidIds: Set<string> }) {
  return (
    <>
      {doc.obstacles.map((ob) => (
        <ObstacleShape
          key={ob.id}
          obstacle={ob}
          doc={doc}
          orient={orient}
          viewport={viewport}
          selected={selectedIds.has(ob.id)}
          invalid={invalidIds.has(ob.id)}
        />
      ))}
    </>
  );
}

function ObstacleShape({
  obstacle,
  doc,
  orient,
  viewport,
  selected,
  invalid,
}: View & { obstacle: Obstacle; doc: RoomDocument; orient: number; selected: boolean; invalid: boolean }) {
  const fp = obstacleFootprint(obstacle, doc.walls, orient);
  const c = worldToScreen(fp.center, viewport);
  const w = fp.widthMm * viewport.scale;
  const h = fp.depthMm * viewport.scale;
  const color = OBSTACLE_COLORS[obstacle.type];
  const stroke = invalid ? COLORS.invalid : selected ? COLORS.selection : color;
  const round = obstacle.type === "pipe" || obstacle.type === "drainage";
  const label = OBSTACLE_SHORT[obstacle.type];
  const fontSize = Math.min(11, Math.max(8, Math.min(w, h) / 2.5));

  return (
    <Group listening={false}>
      {round ? (
        <Circle x={c.x} y={c.y} radius={Math.max(Math.min(w, h) / 2, 2)} fill={`${color}55`} stroke={stroke} strokeWidth={selected || invalid ? 2 : 1} />
      ) : (
        <Rect
          x={c.x}
          y={c.y}
          width={Math.max(w, 2)}
          height={Math.max(h, 2)}
          offsetX={Math.max(w, 2) / 2}
          offsetY={Math.max(h, 2) / 2}
          rotation={fp.rotationDeg}
          fill={`${color}40`}
          stroke={stroke}
          strokeWidth={selected || invalid ? 2 : 1}
        />
      )}
      {Math.min(w, h) >= 14 && (
        <Text
          x={c.x}
          y={c.y}
          width={60}
          offsetX={30}
          offsetY={fontSize / 2}
          align="center"
          text={label}
          fontSize={fontSize}
          fontFamily={FONT}
          fontStyle="bold"
          fill={color}
          rotation={uprightDeg(fp.rotationDeg)}
        />
      )}
    </Group>
  );
}

export function ObstacleHandles({ doc, viewport, id }: View & { doc: RoomDocument; id: string }) {
  const handles = obstacleHandles(doc, id, viewport);
  if (!handles) return null;
  const r = worldToScreen(handles.resize, viewport);
  const rot = handles.rotate && worldToScreen(handles.rotate, viewport);
  const corners = footprintCorners(handles.footprint).map((p) => worldToScreen(p, viewport));
  const topMid = { x: (corners[0].x + corners[1].x) / 2, y: (corners[0].y + corners[1].y) / 2 };
  return (
    <Group listening={false}>
      <Rect x={r.x - 5} y={r.y - 5} width={10} height={10} fill="#ffffff" stroke={COLORS.selection} strokeWidth={1.5} />
      {rot && (
        <>
          <Line points={[topMid.x, topMid.y, rot.x, rot.y]} stroke={COLORS.selection} strokeWidth={1} dash={[3, 3]} />
          <Circle x={rot.x} y={rot.y} radius={ROTATE_HANDLE_PX / 5} fill="#ffffff" stroke={COLORS.selection} strokeWidth={1.5} />
        </>
      )}
    </Group>
  );
}

// ---------------------------------------------------------------------------- measurements

function Label({ at, text, angleDeg, color = COLORS.text, bold = false }: { at: Point; text: string; angleDeg: number; color?: string; bold?: boolean }) {
  return (
    <Text
      x={at.x}
      y={at.y}
      width={120}
      offsetX={60}
      offsetY={6}
      align="center"
      text={text}
      fontSize={11}
      fontFamily={FONT}
      fontStyle={bold ? "bold" : "normal"}
      fill={color}
      rotation={uprightDeg(angleDeg)}
      listening={false}
    />
  );
}

/** Label `px` pixels outside (negative: inside) the wall at `alongMm`. */
function wallLabelPoint(wall: Wall, orient: number, alongMm: number, outsideMm: number, px: number, viewport: Viewport): Point {
  const n = inwardNormal(wall, orient);
  const base = add(pointAlongWall(wall, alongMm), scale(n, -outsideMm));
  const s = worldToScreen(base, viewport);
  return { x: s.x - n.x * px, y: s.y - n.y * px };
}

export function Measurements({
  doc,
  viewport,
  orient,
  selectedIds,
}: View & { doc: RoomDocument; orient: number; selectedIds: Set<string> }) {
  return (
    <Group listening={false}>
      {doc.walls.map((wall) => {
        const len = Math.round(wallLength(wall));
        if (len * viewport.scale < 30) return null;
        const at = wallLabelPoint(wall, orient, len / 2, wall.thicknessMm, 12, viewport);
        return <Label key={wall.id} at={at} text={`${len}`} angleDeg={wallAngleDeg(wall)} bold={selectedIds.has(wall.id)} />;
      })}
      {doc.openings.map((o) => {
        const wall = doc.walls.find((w) => w.id === o.wallId);
        if (!wall || o.widthMm * viewport.scale < 24) return null;
        const at = wallLabelPoint(wall, orient, o.offsetMm + o.widthMm / 2, 0, -10, viewport);
        const selected = selectedIds.has(o.id);
        const len = Math.round(wallLength(wall));
        return (
          <Group key={o.id}>
            <Label at={at} text={`${o.widthMm}`} angleDeg={wallAngleDeg(wall)} color={o.type === "window" ? COLORS.window : COLORS.door} />
            {selected && (
              <>
                <Label at={wallLabelPoint(wall, orient, o.offsetMm / 2, 0, -24, viewport)} text={`← ${o.offsetMm}`} angleDeg={wallAngleDeg(wall)} color={COLORS.selection} />
                <Label
                  at={wallLabelPoint(wall, orient, (o.offsetMm + o.widthMm + len) / 2, 0, -24, viewport)}
                  text={`${len - o.offsetMm - o.widthMm} →`}
                  angleDeg={wallAngleDeg(wall)}
                  color={COLORS.selection}
                />
              </>
            )}
          </Group>
        );
      })}
      {doc.obstacles
        .filter((ob) => selectedIds.has(ob.id))
        .map((ob) => {
          const fp = obstacleFootprint(ob, doc.walls, orient);
          const corners = footprintCorners(fp).map((p) => worldToScreen(p, viewport));
          const bottom = Math.max(...corners.map((p) => p.y));
          const center = worldToScreen(fp.center, viewport);
          return <Label key={ob.id} at={{ x: center.x, y: bottom + 12 }} text={`${ob.widthMm} × ${ob.depthMm} × ${ob.heightMm}`} angleDeg={0} color={COLORS.selection} />;
        })}
    </Group>
  );
}

export function DraftOutline({ points, cursor, viewport }: View & { points: Point[]; cursor: Point | null }) {
  if (points.length === 0 && !cursor) return null;
  const path = cursor ? [...points, cursor] : points;
  const last = points[points.length - 1];
  const segment = last && cursor ? Math.round(Math.hypot(cursor.x - last.x, cursor.y - last.y)) : null;
  const labelAt = last && cursor ? worldToScreen({ x: (last.x + cursor.x) / 2, y: (last.y + cursor.y) / 2 }, viewport) : null;
  return (
    <Group listening={false}>
      <Line points={flat(path, viewport)} stroke={COLORS.draft} strokeWidth={2} dash={[6, 4]} />
      {points.map((p, i) => {
        const s = worldToScreen(p, viewport);
        return <Circle key={i} x={s.x} y={s.y} radius={i === 0 ? 7 : 4} fill={i === 0 ? "#ffffff" : COLORS.draft} stroke={COLORS.draft} strokeWidth={2} />;
      })}
      {segment !== null && labelAt && <Label at={{ x: labelAt.x, y: labelAt.y - 12 }} text={`${segment} mm`} angleDeg={0} color={COLORS.draft} bold />}
    </Group>
  );
}

/** Small crosshair showing the snapped cursor position for placement tools. */
export function CursorMarker({ point, viewport }: View & { point: Point }) {
  const s = worldToScreen(point, viewport);
  return (
    <Group listening={false}>
      <Line points={[s.x - 6, s.y, s.x + 6, s.y]} stroke={COLORS.draft} strokeWidth={1} />
      <Line points={[s.x, s.y - 6, s.x, s.y + 6]} stroke={COLORS.draft} strokeWidth={1} />
    </Group>
  );
}
