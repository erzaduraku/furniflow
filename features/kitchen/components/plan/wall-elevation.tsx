"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";

import { resolveFinishColor } from "@/engines/cabinet";
import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import type { RoomContext } from "@/features/furniture/layout/collision";
import { categoryOf } from "@/features/furniture/layout/placement";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";
import { findMaterial } from "@/features/furniture/materials/catalog";
import { pullableEdges, type Drag } from "@/lib/kitchen/direct";
import { frontSlot } from "@/lib/kitchen/filler-config";
import { frontMaterial, hasFront } from "@/lib/kitchen/paint";
import { wallName } from "@/lib/kitchen/room-shapes";
import { sameDirection, type RunFrame } from "@/lib/kitchen/run-frame";
import { isFillerItem, kitchenRuns, type KitchenRun } from "@/lib/kitchen/units";
import { worktopTop } from "@/lib/kitchen/upper-row";
import { unitRect, unitsIn, wallSnapLines, wallView, type MeasurePoint } from "@/lib/kitchen/wall-view";
import { cn } from "@/lib/utils";

import { clickUnit, select } from "../../editor/actions";
import { pointerDrag, wasDragged } from "../../editor/pointer-drag";
import { canPick, useTools } from "../../editor/tools-store";
import { ADJUST_LABELS as L } from "../../labels";
import { Dimension, ElevationUnit } from "./elevation-unit";
import { MeasureLayer } from "./measure-layer";
import { svgPoint, svgSpace, useMmPerPx } from "./svg-space";
import { EdgeHandle, GestureMarks, HeightDimension, HeightHandle } from "./wall-handles";

const PAD = 150;
const DIMENSION_ROOM = 320;
/** Fillers get their own line of dimensions: the number is wider than the strip. */
const FILLER_LINE = 110;
const BOX_TOLERANCE_PX = 4;

type Props = {
  ctx: RoomContext;
  /** What is drawn: during a drag the kitchen as it would become. */
  layout: LayoutDocument;
  runs: KitchenRun[];
  frame: RunFrame;
  selected: readonly string[];
  allSizes: boolean;
};

/** One wall seen from the front, and the main place to work: cabinets are dragged and pulled here. Lengths in millimetres. */
export function WallElevation({ ctx, layout, runs, frame, selected, allSizes }: Props) {
  const canEdit = useLayoutEditor((s) => s.canEdit);
  const catalog = useLayoutEditor((s) => s.catalog);
  const tool = useTools((s) => s.tool);
  const gesture = useTools((s) => s.gesture);
  const svg = useRef<SVGSVGElement>(null);
  const px = useMmPerPx(svg);
  const [box, setBox] = useState<[MeasurePoint, MeasurePoint] | null>(null);
  const view = useMemo(() => wallView(ctx, layout, runs, frame), [ctx, layout, runs, frame]);
  const wall = ctx.doc.walls.find((w) => w.id === frame.wallId);
  const { ceilingMm: ceiling, lengthMm: length, units } = view;
  const y = (heightMm: number) => ceiling - heightMm;
  const base = units.filter((u) => u.run.level === "base");
  const extra = allSizes ? FILLER_LINE : 0;
  const area = { x: -PAD, y: -PAD, width: length + PAD * 2, height: ceiling + PAD + DIMENSION_ROOM + extra };
  const lines = useMemo(() => {
    const { xs, ys } = wallSnapLines(layout, view);
    return { xs, ys: ys.map((h) => view.ceilingMm - h) };
  }, [layout, view]);

  // Not every browser reads `touch-action` inside a drawing, and React listens to touches passively.
  useEffect(() => {
    const drawing = svg.current;
    const onTouch = (e: TouchEvent) => (e.target as Element).closest("[data-handle]") && e.preventDefault();
    drawing?.addEventListener("touchstart", onTouch, { passive: false });
    return () => drawing?.removeEventListener("touchstart", onTouch);
  }, []);

  const pull = (drag: Drag, e: PointerEvent) => {
    e.stopPropagation();
    const space = svgSpace(svg.current);
    pointerDrag(e, { toMm: (x, yy) => (drag.kind === "height" ? -space(x, yy).y : space(x, yy).x), drag: () => drag });
  };
  const grab = (id: string, e: PointerEvent) => {
    e.stopPropagation();
    if (!canPick(tool) || e.shiftKey || units.find((u) => u.unit.id === id)?.unit.kind === "filler") return;
    const ids = selected.includes(id) ? selected : [id];
    const space = svgSpace(svg.current);
    pointerDrag(e, { toMm: (x, yy) => space(x, yy).x, drag: (copy) => ({ kind: copy ? "copy" : "move", id, ids }) });
  };
  const colorOf = (c: PlacedCabinet | undefined) => (c && (hasFront(c) || isFillerItem(c)) ? (resolveFinishColor(c.config, frontSlot(c.config)) ?? findMaterial(catalog, frontMaterial(layout, c))?.color ?? null) : null);
  const click = (id: string, e: { shiftKey: boolean; altKey: boolean }) => wasDragged() || clickUnit(id, { shift: e.shiftKey, alt: e.altKey }, selected);

  /** Press on an empty place: a click takes the selection away, a drag draws a box. A finger scrolls the page instead. */
  const startBox = (e: PointerEvent<SVGSVGElement>) => {
    if (e.target !== e.currentTarget || e.button !== 0 || !canPick(tool) || !canEdit) return;
    const at = (p: { clientX: number; clientY: number }): MeasurePoint => {
      const point = svgPoint(svg.current, p.clientX, p.clientY);
      return { x: point.x, y: ceiling - point.y };
    };
    const [from, start, more] = [at(e), { x: e.clientX, y: e.clientY }, e.shiftKey];
    const far = (p: globalThis.PointerEvent) => Math.hypot(p.clientX - start.x, p.clientY - start.y) > BOX_TOLERANCE_PX;
    const onMove = (p: globalThis.PointerEvent) => e.pointerType !== "touch" && far(p) && setBox([from, at(p)]);
    const stop = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", stop);
      setBox(null);
    };
    const onUp = (p: globalThis.PointerEvent) => {
      stop();
      if (e.pointerType === "touch" && far(p)) return;
      const found = far(p) ? unitsIn(view, from, at(p)) : [];
      if (!more) select(found);
      else if (found.length) select([...new Set([...selected, ...found])]);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", stop);
  };

  const only = selected.length === 1 ? units.find((u) => u.unit.id === selected[0]) : undefined;
  const pulled = canEdit && canPick(tool) && only && only.unit.kind !== "filler" ? { rect: unitRect(only), run: only.run, unit: only.run.units.find((u) => u.id === only.unit.id)! } : null;
  const isUpper = only?.run.level === "upper";
  const start = gesture?.base;
  const before = useMemo(() => (start ? wallView(ctx, start, kitchenRuns(ctx, start).filter((r) => r.frame.wallId === frame.wallId && sameDirection(r.frame.rotationDeg, frame.rotationDeg)), frame) : null), [ctx, start, frame]);
  const dragged = gesture ? (gesture.drag.kind === "move" || gesture.drag.kind === "copy" ? [gesture.drag.id, ...gesture.drag.ids] : [gesture.drag.id]) : [];

  return (
    <svg
      ref={svg}
      data-drop-key={frame.wallId ? `${frame.wallId}:base` : runs.find((r) => r.level === "base")?.key}
      viewBox={`${area.x} ${area.y} ${area.width} ${area.height}`}
      className={cn("max-h-[52vh] w-full touch-pan-y select-none", tool === "paint" && "[&_[role=button]]:cursor-copy")}
      role="group"
      aria-label={wall ? wallName(ctx.doc.walls, wall.id) : L.island}
      onPointerDown={startBox}
    >
      <g className="pointer-events-none">
        <line x1={-PAD / 2} x2={length + PAD / 2} y1={y(ceiling)} y2={y(ceiling)} strokeDasharray="60 45" strokeWidth={8} className="stroke-muted-2" />
        <text x={length + PAD / 2} y={y(ceiling) - 30} textAnchor="end" fontSize={90} className="fill-muted-2">
          {L.ceiling}
        </text>
        <line x1={-PAD / 2} x2={length + PAD / 2} y1={y(0)} y2={y(0)} strokeWidth={14} className="stroke-foreground" />
        {view.openings.map((o) => (
          <rect key={o.id} x={o.s} y={y(o.sillHeightMm + o.heightMm)} width={o.widthMm} height={o.heightMm} className={o.type === "window" ? "fill-info-soft/60 stroke-info" : "fill-surface-2 stroke-muted-2"} strokeWidth={10} />
        ))}
      </g>

      {units.map(({ unit, cabinet, heightMm }) => (
        <ElevationUnit key={unit.id} unit={unit} cabinet={cabinet} heightMm={heightMm} y={y} selected={selected.includes(unit.id)} color={colorOf(cabinet)} named={only?.unit.id === unit.id} onSelect={canEdit ? click : undefined} onGrab={canEdit ? grab : undefined} />
      ))}
      <g className="pointer-events-none">
        {base.map(({ unit, cabinet, heightMm }) =>
          cabinet && categoryOf(cabinet.config) === "tall" ? null : (
            <rect key={`top-${unit.id}`} x={unit.s} y={y(heightMm + 38)} width={unit.widthMm} height={38} className="fill-wood" />
          ),
        )}
        {view.things.map(({ id, name, s, box: thing }) => (
          <g key={id}>
            <rect x={s} y={y(thing.topMm)} width={thing.widthMm} height={thing.topMm - thing.bottomMm} className="fill-surface-2 stroke-ink-2" strokeWidth={10} />
            <text x={s + thing.widthMm / 2} y={y((thing.topMm + thing.bottomMm) / 2)} textAnchor="middle" fontSize={80} className="fill-ink-2">
              {name}
            </text>
          </g>
        ))}
        {view.hoods.map(({ id, s, box: hood }) => (
          <g key={id} className="fill-card stroke-ink-2" strokeWidth={10}>
            <rect x={s + hood.widthMm / 2 - 90} y={y(hood.topMm)} width={180} height={hood.topMm - hood.bottomMm - 140} />
            <path d={`M${s},${y(hood.bottomMm)}h${hood.widthMm}l-40,-140h${80 - hood.widthMm}Z`} />
          </g>
        ))}
      </g>

      <Dimension from={0} to={length} at={y(0) + (allSizes ? 230 : 130) + extra} />
      {allSizes && base.map(({ unit }) => <Dimension key={`d-${unit.id}`} from={unit.s} to={unit.s + unit.widthMm} at={y(0) + 90 + (unit.kind === "filler" ? FILLER_LINE : 0)} />)}
      {allSizes &&
        units
          .filter((u) => u.run.level === "upper")
          .map(({ unit, cabinet }) => <Dimension key={`u-${unit.id}`} from={unit.s} to={unit.s + unit.widthMm} at={y((cabinet?.placement.elevationMm ?? 0) + (cabinet?.config.height ?? 0)) - 70 - (unit.kind === "filler" ? FILLER_LINE : 0)} />)}

      {pulled && isUpper && <HeightDimension x={pulled.rect.left + Math.min(150, (pulled.rect.right - pulled.rect.left) / 4)} from={worktopTop(layout)} to={pulled.rect.bottom} y={y} mmPerPx={px} />}
      {gesture && before && <GestureMarks gesture={gesture} rects={before.units.filter((u) => dragged.includes(u.unit.id)).map(unitRect)} y={y} mmPerPx={px} top={ceiling} />}
      {pulled && pullableEdges(pulled.run, pulled.unit, layout).map((edge) => <EdgeHandle key={edge} edge={edge} rect={pulled.rect} y={y} mmPerPx={px} onGrab={(e) => pull({ kind: "width", id: pulled.unit.id, edge }, e)} />)}
      {pulled && isUpper && <HeightHandle rect={pulled.rect} y={y} mmPerPx={px} onGrab={(e) => pull({ kind: "height", id: pulled.unit.id }, e)} />}
      {box && <rect x={Math.min(box[0].x, box[1].x)} y={y(Math.max(box[0].y, box[1].y))} width={Math.abs(box[1].x - box[0].x)} height={Math.abs(box[1].y - box[0].y)} strokeWidth={px} className="pointer-events-none fill-primary/10 stroke-primary" />}
      {tool === "measure" && <MeasureLayer svgRef={svg} lines={lines} mmPerPx={px} area={area} />}
    </svg>
  );
}
