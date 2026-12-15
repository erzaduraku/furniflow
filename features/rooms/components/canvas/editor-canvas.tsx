"use client";

import type Konva from "konva";
import { useEffect, useMemo, useRef } from "react";
import { Layer, Stage } from "react-konva";

import { snapPoint } from "../../calculations/coordinates";
import { orientation } from "../../calculations/geometry";
import { validateRoom } from "../../calculations/validation";
import { useCanvasPointer } from "../../hooks/use-canvas-pointer";
import { useRoomEditor } from "../../store/editor-store";
import { Corners, CursorMarker, DraftOutline, Floor, Grid, Measurements, ObstacleHandles, Obstacles, Openings, Walls } from "./room-shapes";

/** Interactive 2D canvas. Loaded on the client only (Konva needs the DOM). */
export default function EditorCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const fitted = useRef(false);

  const doc = useRoomEditor((s) => s.doc);
  const viewport = useRoomEditor((s) => s.viewport);
  const stageSize = useRoomEditor((s) => s.stageSize);
  const settings = useRoomEditor((s) => s.settings);
  const selection = useRoomEditor((s) => s.selection);
  const tool = useRoomEditor((s) => s.tool);
  const draft = useRoomEditor((s) => s.draft);
  const canEdit = useRoomEditor((s) => s.canEdit);
  const pointer = useCanvasPointer();
  const { onPointerUp } = pointer;

  // Track the container size; fit the room once the first size is known.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      const state = useRoomEditor.getState();
      state.setStageSize({ width: Math.floor(width), height: Math.floor(height) });
      if (!fitted.current && width > 0 && state.doc && state.doc.walls.length >= 3) {
        fitted.current = true;
        state.fitToScreen();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Finish drags released outside the canvas.
  useEffect(() => {
    const up = () => onPointerUp();
    window.addEventListener("pointerup", up);
    return () => window.removeEventListener("pointerup", up);
  }, [onPointerUp]);

  const orient = doc ? orientation(doc.walls) : 0;
  const invalidIds = useMemo(() => new Set(doc ? validateRoom(doc).flatMap((i) => (i.target ? [i.target.id] : [])) : []), [doc]);
  const selectedIds = useMemo(() => new Set(selection.map((s) => s.id)), [selection]);
  const selectedCorners = useMemo(() => new Set(selection.filter((s) => s.kind === "corner").map((s) => s.id)), [selection]);
  const selectedWalls = useMemo(() => new Set(selection.filter((s) => s.kind === "wall").map((s) => s.id)), [selection]);

  const position = () => stageRef.current?.getPointerPosition() ?? null;
  const placing = tool !== "select" && tool !== "wall";
  const cursor =
    pointer.panning ? "grabbing" : !canEdit ? "grab" : tool === "select" ? "default" : "crosshair";
  const singleObstacle = selection.length === 1 && selection[0].kind === "obstacle" ? selection[0].id : null;
  const snappedCursor = pointer.cursorWorld && snapPoint(pointer.cursorWorld, settings.gridMm, settings.snap);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 touch-none select-none"
      style={{ cursor, background: "#f8fafc" }}
      onContextMenu={(e) => e.preventDefault()}
      role="application"
      aria-label="Room plan canvas"
    >
      {doc && stageSize.width > 0 && (
        <Stage
          ref={stageRef}
          width={stageSize.width}
          height={stageSize.height}
          onPointerDown={(e) => {
            const p = position();
            if (p) pointer.onPointerDown({ screen: p, button: e.evt.button, shiftKey: e.evt.shiftKey });
          }}
          onPointerMove={() => {
            const p = position();
            if (p) pointer.onPointerMove(p);
          }}
          onWheel={(e) => {
            e.evt.preventDefault();
            const p = position();
            if (p) pointer.onWheel(p, e.evt.deltaY);
          }}
          onDblClick={pointer.onDoubleClick}
        >
          <Layer listening={false}>
            {settings.showGrid && <Grid viewport={viewport} size={stageSize} gridMm={settings.gridMm} />}
          </Layer>
          <Layer listening={false}>
            <Floor doc={doc} viewport={viewport} />
            <Obstacles doc={doc} viewport={viewport} orient={orient} selectedIds={selectedIds} invalidIds={invalidIds} />
            <Walls doc={doc} viewport={viewport} orient={orient} selectedIds={selectedWalls} invalidIds={invalidIds} />
            <Openings doc={doc} viewport={viewport} orient={orient} selectedIds={selectedIds} invalidIds={invalidIds} />
            {settings.showMeasurements && <Measurements doc={doc} viewport={viewport} orient={orient} selectedIds={selectedIds} />}
            {canEdit && (tool === "select" || tool === "wall") && <Corners doc={doc} viewport={viewport} selectedIds={selectedCorners} />}
            {canEdit && singleObstacle && tool === "select" && <ObstacleHandles doc={doc} viewport={viewport} id={singleObstacle} />}
            {tool === "outline" && <DraftOutline points={draft} cursor={snappedCursor} viewport={viewport} />}
            {placing && tool !== "outline" && snappedCursor && <CursorMarker point={snappedCursor} viewport={viewport} />}
          </Layer>
        </Stage>
      )}
    </div>
  );
}
