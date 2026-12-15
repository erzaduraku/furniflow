"use client";

import { useEffect, useRef, useState } from "react";

import { pixelsToMm, screenToWorld, snapPoint, snapValue, zoomAt, type Viewport } from "../calculations/coordinates";
import { add, distance, normalizeDegrees, orientation, projectOnWall, rectangleCorners, sub } from "../calculations/geometry";
import { hitTest, nearestWall } from "../calculations/hit-test";
import { obstacleFootprint } from "../calculations/obstacles";
import { closeOutline } from "../editor/commands";
import { moveObstaclesBy, moveRoomCorner, slideOpening, splitRoomWall, updateObstacle, updateWall } from "../editor/document-ops";
import { placeObstacle, placeOpening } from "../editor/placement";
import { useRoomEditor } from "../store/editor-store";
import { obstacleTypeOf } from "../tools/tool-config";
import type { Point, RoomDocument, SelectionItem } from "../types";

const HIT_PX = 8;
export const ROTATE_HANDLE_PX = 28;
const MIN_SIZE_MM = 10;

type Drag =
  | { kind: "pan"; start: Point; viewport: Viewport }
  | { kind: "corner"; wallId: string }
  | { kind: "wall"; wallId: string; start: Point }
  | { kind: "obstacles"; ids: string[]; start: Point }
  | { kind: "opening"; id: string; grab: number }
  | { kind: "resize"; id: string }
  | { kind: "rotate"; id: string };

export type PointerInput = { screen: Point; button: number; shiftKey: boolean };

/** Screen positions (px) of the resize and rotate handles of a single selected obstacle. */
export function obstacleHandles(doc: RoomDocument, id: string, viewport: Viewport) {
  const ob = doc.obstacles.find((o) => o.id === id);
  if (!ob) return null;
  const fp = obstacleFootprint(ob, doc.walls, orientation(doc.walls));
  const corners = rectangleCorners(fp.center, fp.widthMm, fp.depthMm, fp.rotationDeg);
  const rad = (fp.rotationDeg * Math.PI) / 180;
  const up = { x: Math.sin(rad), y: -Math.cos(rad) };
  const topMid = { x: (corners[0].x + corners[1].x) / 2, y: (corners[0].y + corners[1].y) / 2 };
  const rotateWorld = add(topMid, { x: up.x * pixelsToMm(ROTATE_HANDLE_PX, viewport.scale), y: up.y * pixelsToMm(ROTATE_HANDLE_PX, viewport.scale) });
  return { resize: corners[2], rotate: ob.wallId ? null : rotateWorld, footprint: fp };
}

/** Pointer handling for the canvas. All math happens in millimeters; the store is the only state that changes. */
export function useCanvasPointer() {
  const drag = useRef<Drag | null>(null);
  const spaceHeld = useRef(false);
  const [cursorWorld, setCursorWorld] = useState<Point | null>(null);
  const [panning, setPanning] = useState(false);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space" && !(e.target instanceof HTMLInputElement)) spaceHeld.current = true;
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") spaceHeld.current = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  const snapped = (world: Point) => {
    const { settings } = useRoomEditor.getState();
    return snapPoint(world, settings.gridMm, settings.snap);
  };

  function startPan(screen: Point) {
    drag.current = { kind: "pan", start: screen, viewport: useRoomEditor.getState().viewport };
    setPanning(true);
  }

  function onPointerDown({ screen, button, shiftKey }: PointerInput) {
    const s = useRoomEditor.getState();
    const { doc, viewport, tool, settings } = s;
    if (!doc) return;
    if (button === 1 || spaceHeld.current) return startPan(screen);
    if (button !== 0) return;

    const world = screenToWorld(screen, viewport);
    const tol = pixelsToMm(HIT_PX, viewport.scale);
    const snapMm = settings.snap ? settings.gridMm : 0;
    const placeOptions = { snapMm, wallToleranceMm: tol + Math.max(...doc.walls.map((w) => w.thicknessMm), 0) };

    if (!s.canEdit) {
      const hit = hitTest(doc, world, tol);
      s.setSelection(hit ? [hit] : []);
      if (!hit) startPan(screen);
      return;
    }

    if (tool === "outline") {
      let point = snapped(world);
      const last = s.draft[s.draft.length - 1];
      if (last && shiftKey) point = Math.abs(point.x - last.x) > Math.abs(point.y - last.y) ? { x: point.x, y: last.y } : { x: last.x, y: point.y };
      if (s.draft.length >= 3 && distance(point, s.draft[0]) <= tol * 1.5) {
        closeOutline();
        return;
      }
      if (last && last.x === point.x && last.y === point.y) return;
      s.setDraft([...s.draft, point]);
      return;
    }

    if (tool === "door" || tool === "window") {
      const result = placeOpening(doc, tool, world, placeOptions);
      return finishPlacement(result, "opening");
    }

    const obstacleType = obstacleTypeOf(tool);
    if (obstacleType) {
      const result = placeObstacle(doc, obstacleType, world, placeOptions);
      return finishPlacement(result, "obstacle");
    }

    // Handles of a single selected obstacle come first.
    if (s.selection.length === 1 && s.selection[0].kind === "obstacle") {
      const handles = obstacleHandles(doc, s.selection[0].id, viewport);
      if (handles && distance(world, handles.resize) <= tol) return begin({ kind: "resize", id: s.selection[0].id });
      if (handles?.rotate && distance(world, handles.rotate) <= tol) return begin({ kind: "rotate", id: s.selection[0].id });
    }

    const hit = hitTest(doc, world, tol);

    if (tool === "wall") {
      if (hit?.kind === "corner") {
        s.setSelection([hit]);
        return begin({ kind: "corner", wallId: hit.id });
      }
      const wallHit = nearestWall(doc.walls, world, placeOptions.wallToleranceMm);
      if (!wallHit) {
        s.setNotice("Click on a wall to split it.");
        return;
      }
      const offset = snapMm > 0 ? snapValue(wallHit.along, snapMm) : Math.round(wallHit.along);
      const before = doc.walls.length;
      if (s.apply((d) => splitRoomWall(d, wallHit.wall.id, offset), { reject: "new-issues" })) {
        const next = useRoomEditor.getState().doc;
        const created = next && next.walls.length > before ? next.walls[wallHit.index + 1] : null;
        if (created) s.setSelection([{ kind: "corner", id: created.id }]);
      } else {
        s.setNotice("The wall cannot be split this close to a corner.");
      }
      return;
    }

    // Select tool
    if (!hit) {
      if (!shiftKey) s.setSelection([]);
      return startPan(screen);
    }
    const already = s.selection.some((x) => x.kind === hit.kind && x.id === hit.id);
    if (shiftKey) {
      s.toggleSelection(hit);
      return;
    }
    if (!already) s.setSelection([hit]);
    const selection = already ? s.selection : [hit];

    if (hit.kind === "corner") return begin({ kind: "corner", wallId: hit.id });
    if (hit.kind === "wall") return begin({ kind: "wall", wallId: hit.id, start: snapped(world) });
    if (hit.kind === "obstacle") {
      const ids = selection.filter((x) => x.kind === "obstacle").map((x) => x.id);
      return begin({ kind: "obstacles", ids, start: snapped(world) });
    }
    const opening = doc.openings.find((o) => o.id === hit.id);
    const wall = opening && doc.walls.find((w) => w.id === opening.wallId);
    if (opening && wall) {
      const along = projectOnWall(wall, world, orientation(doc.walls) || 1).along;
      begin({ kind: "opening", id: opening.id, grab: along - (opening.offsetMm + opening.widthMm / 2) });
    }
  }

  function finishPlacement(result: ReturnType<typeof placeOpening>, kind: SelectionItem["kind"]) {
    const s = useRoomEditor.getState();
    if ("error" in result) {
      s.setNotice(result.error);
      return;
    }
    if (s.apply(() => result.doc, { reject: "new-issues" })) {
      s.setSelection([{ kind, id: result.id }]);
      s.setTool("select");
    }
  }

  function begin(next: Drag) {
    drag.current = next;
    useRoomEditor.getState().beginInteraction();
  }

  function onPointerMove(screen: Point) {
    const s = useRoomEditor.getState();
    const world = screenToWorld(screen, s.viewport);
    if (s.tool !== "select" || drag.current) setCursorWorld(world);
    const d = drag.current;
    if (!d) return;
    const snapMm = s.settings.snap ? s.settings.gridMm : 0;

    switch (d.kind) {
      case "pan":
        s.setViewport({ ...d.viewport, x: d.viewport.x + screen.x - d.start.x, y: d.viewport.y + screen.y - d.start.y });
        return;
      case "corner":
        s.updateInteraction((base) => moveRoomCorner(base, d.wallId, snapped(world)));
        return;
      case "wall": {
        const delta = sub(snapped(world), d.start);
        s.updateInteraction((base) => {
          const wall = base.walls.find((w) => w.id === d.wallId);
          return wall ? updateWall(base, d.wallId, { start: add(wall.start, delta), end: add(wall.end, delta) }) : base;
        });
        return;
      }
      case "obstacles": {
        const delta = sub(snapped(world), d.start);
        s.updateInteraction((base) => moveObstaclesBy(base, d.ids, delta));
        return;
      }
      case "opening":
        s.updateInteraction((base) => {
          const opening = base.openings.find((o) => o.id === d.id);
          const wall = opening && base.walls.find((w) => w.id === opening.wallId);
          if (!opening || !wall) return base;
          const along = projectOnWall(wall, world, orientation(base.walls) || 1).along - d.grab;
          const start = snapMm > 0 ? snapValue(along - opening.widthMm / 2, snapMm) : along - opening.widthMm / 2;
          return slideOpening(base, d.id, start + opening.widthMm / 2);
        });
        return;
      case "resize":
        s.updateInteraction((base) => resizeObstacle(base, d.id, world, snapMm));
        return;
      case "rotate":
        s.updateInteraction((base) => {
          const ob = base.obstacles.find((o) => o.id === d.id);
          if (!ob || ob.wallId) return base;
          const raw = (Math.atan2(world.y - ob.yMm, world.x - ob.xMm) * 180) / Math.PI + 90;
          const step = s.settings.snap ? 15 : 1;
          return updateObstacle(base, d.id, { rotationDeg: normalizeDegrees(Math.round(raw / step) * step) });
        });
        return;
    }
  }

  function onPointerUp() {
    const d = drag.current;
    drag.current = null;
    setPanning(false);
    if (d && d.kind !== "pan") useRoomEditor.getState().endInteraction();
  }

  function onWheel(screen: Point, deltaY: number) {
    const s = useRoomEditor.getState();
    s.setViewport(zoomAt(s.viewport, screen, deltaY < 0 ? 1.1 : 1 / 1.1));
  }

  function onDoubleClick() {
    if (useRoomEditor.getState().tool === "outline") closeOutline();
  }

  return { onPointerDown, onPointerMove, onPointerUp, onWheel, onDoubleClick, cursorWorld, panning };
}

/** Resize from the far corner: the near corner (wall side / top-left) stays fixed. */
function resizeObstacle(base: RoomDocument, id: string, world: Point, snapMm: number): RoomDocument {
  const ob = base.obstacles.find((o) => o.id === id);
  if (!ob) return base;
  const round = (v: number) => Math.max(MIN_SIZE_MM, snapMm > 0 ? snapValue(v, snapMm) : Math.round(v));
  const wall = ob.wallId ? base.walls.find((w) => w.id === ob.wallId) : undefined;
  if (wall) {
    const { along, inward } = projectOnWall(wall, world, orientation(base.walls) || 1);
    return updateObstacle(base, id, { widthMm: round(along - ob.xMm), depthMm: round(inward - ob.yMm) });
  }
  const corners = rectangleCorners({ x: ob.xMm, y: ob.yMm }, ob.widthMm, ob.depthMm, ob.rotationDeg);
  const anchor = corners[0];
  const rad = (ob.rotationDeg * Math.PI) / 180;
  const u = { x: Math.cos(rad), y: Math.sin(rad) };
  const v = { x: -u.y, y: u.x };
  const rel = sub(world, anchor);
  const widthMm = round(rel.x * u.x + rel.y * u.y);
  const depthMm = round(rel.x * v.x + rel.y * v.y);
  const center = add(anchor, add({ x: (u.x * widthMm) / 2, y: (u.y * widthMm) / 2 }, { x: (v.x * depthMm) / 2, y: (v.y * depthMm) / 2 }));
  return updateObstacle(base, id, { widthMm, depthMm, xMm: Math.round(center.x), yMm: Math.round(center.y) });
}
