"use client";

import { Grid, Line } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { Component, useCallback, useEffect, useImperativeHandle, useMemo, type ReactNode, type Ref } from "react";
import { Plane, Raycaster, Vector2, Vector3 } from "three";

import { CameraRig, type CameraCommands } from "@/features/rooms/components/viewer3d/camera-rig";
import { DimensionLabels } from "@/features/rooms/components/viewer3d/dimension-labels";
import { RoomScene } from "@/features/rooms/components/viewer3d/room-scene";
import { RoomLights } from "@/features/rooms/components/viewer3d/room-viewer-3d";
import { SceneResourcesProvider } from "@/features/rooms/components/viewer3d/scene-resources";
import { roomBox, type Box3 } from "@/features/rooms/three/camera";
import { buildRoomModel } from "@/features/rooms/three/room-model";
import { planToWorld, worldToPlan } from "@/features/rooms/three/units";
import type { Point } from "@/features/rooms/types";

import { useLayoutEditor } from "../../editor/layout-store";
import { issuesOf, validateLayout } from "../../layout/collision";
import { cabinetDimensions } from "../../layout/scene";
import { measureClearances, type Guide } from "../../layout/snapping";
import { CabinetResourcesProvider } from "./cabinet-resources";
import { CountertopMesh, GhostCabinet, PlacedCabinetMesh, type ItemClickHandler, type ItemPointerHandler } from "./layout-meshes";

/** Projects a screen point onto the floor (plan mm). Available to the HTML around the canvas (drag and drop). */
export type FloorProjector = (clientX: number, clientY: number) => Point | null;

const GUIDE_COLORS: Record<Guide["kind"], string> = { wall: "#16a34a", corner: "#16a34a", edge: "#2563eb", back: "#2563eb", height: "#9333ea" };
const FLOOR = new Plane(new Vector3(0, 1, 0), 0);
const CLICK_TOLERANCE_PX = 4;

/** The click that drops a new cabinet also reaches the floor's click handler; it must not clear the new selection. */
let keepSelectionUntil = 0;

class WebGLBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error.message : "Unknown error" };
  }
  render() {
    if (this.state.error) {
      return (
        <div role="alert" className="flex h-full items-center justify-center p-6 text-center text-sm text-destructive">
          The 3D view could not start ({this.state.error}). Check that hardware acceleration / WebGL is enabled in the browser.
        </div>
      );
    }
    return this.props.children;
  }
}

/** Pointer handling on the canvas element: dragging cabinets, the placement ghost, and floor projection. */
function PointerController({ projectorRef }: { projectorRef: Ref<FloorProjector | null> }) {
  const get = useThree((s) => s.get);

  const toFloor = useCallback<FloorProjector>(
    (clientX, clientY) => {
      const { camera, gl } = get();
      const rect = gl.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      const ndc = new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      const raycaster = new Raycaster();
      raycaster.setFromCamera(ndc, camera);
      const hit = raycaster.ray.intersectPlane(FLOOR, new Vector3());
      return hit ? worldToPlan([hit.x, hit.y, hit.z]).point : null;
    },
    [get],
  );
  useImperativeHandle(projectorRef, () => toFloor, [toFloor]);

  useEffect(() => {
    const canvas = get().gl.domElement;
    let down: { x: number; y: number } | null = null;

    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY };
    };
    const onMove = (e: PointerEvent) => {
      const s = useLayoutEditor.getState();
      if (s.interaction) {
        const p = toFloor(e.clientX, e.clientY);
        if (p) s.dragTo(p);
      } else if (s.placing && e.target === canvas) {
        s.movePlacing(toFloor(e.clientX, e.clientY));
      }
    };
    const onUp = (e: PointerEvent) => {
      const s = useLayoutEditor.getState();
      const click = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) <= CLICK_TOLERANCE_PX;
      down = null;
      if (s.interaction) s.endDrag();
      else if (s.placing && click && e.button === 0 && e.target === canvas && s.commitPlacing()) keepSelectionUntil = performance.now() + 300;
    };
    const onLeave = () => {
      if (useLayoutEditor.getState().placing) useLayoutEditor.getState().movePlacing(null);
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointerleave", onLeave);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [get, toFloor]);

  // Orbit controls must not turn the camera while a cabinet is dragged.
  const dragging = useLayoutEditor((s) => s.interaction !== null);
  const hasControls = useThree((s) => s.controls !== null);
  useEffect(() => {
    // Three.js objects are changed imperatively, read through `get()` (as the camera rig does).
    const controls = get().controls as { enabled: boolean } | null;
    if (controls) controls.enabled = !dragging;
  }, [get, hasControls, dragging]);

  return null;
}

function Guides({ guides }: { guides: Guide[] }) {
  return (
    <group name="guides">
      {guides.map((g, i) => (
        <Line key={i} points={[planToWorld(g.from, g.heightMm + 3), planToWorld(g.to, g.heightMm + 3)]} color={GUIDE_COLORS[g.kind]} lineWidth={2.5} dashed={g.kind !== "wall"} dashSize={0.04} gapSize={0.025} />
      ))}
    </group>
  );
}

const ROOM_VISIBILITY = { ceiling: false, walls: true, hiddenWallIds: [] };

function Furniture() {
  const doc = useLayoutEditor((s) => s.doc);
  const room = useLayoutEditor((s) => s.room);
  const catalog = useLayoutEditor((s) => s.catalog);
  const selection = useLayoutEditor((s) => s.selection);
  const inspect = useLayoutEditor((s) => s.inspect);
  const liveIssues = useLayoutEditor((s) => s.liveIssues);
  const dragId = useLayoutEditor((s) => s.interaction?.id ?? null);
  const placing = useLayoutEditor((s) => s.placing);
  const guides = useLayoutEditor((s) => s.guides);
  const showDimensions = useLayoutEditor((s) => s.settings.showDimensions);

  // Full validation only when the layout changes, not on every drag frame (the dragged cabinet uses `liveIssues`).
  const committedDoc = useLayoutEditor((s) => s.interaction?.base ?? s.doc);
  const invalidIds = useMemo(() => {
    if (!room || !committedDoc) return new Set<string>();
    const issues = validateLayout(room, committedDoc);
    const ids = new Set<string>();
    for (const i of issues) {
      ids.add(i.itemId);
      for (const part of i.key.split(":").slice(1)) ids.add(part);
    }
    return ids;
  }, [room, committedDoc]);

  const onPointerDown = useCallback<ItemPointerHandler>((id, e) => {
    if (e.button !== 0) return;
    const s = useLayoutEditor.getState();
    if (s.placing) return;
    e.stopPropagation();
    const kind = s.doc?.cabinets.some((c) => c.id === id) ? "cabinet" : "countertop";
    const wasSelected = s.selection?.id === id;
    s.select({ kind, id });
    if (kind === "cabinet" && s.canEdit && (s.tool === "move" || (s.tool === "select" && wasSelected))) {
      const hit = e.ray.intersectPlane(FLOOR, new Vector3());
      if (hit) s.beginDrag(id, worldToPlan([hit.x, hit.y, hit.z]).point);
    }
  }, []);

  const onClick = useCallback<ItemClickHandler>((id, e) => {
    if (e.delta > CLICK_TOLERANCE_PX) return;
    e.stopPropagation();
    const s = useLayoutEditor.getState();
    if (s.tool === "rotate" && s.selection?.id === id) s.rotateSelected(90);
  }, []);

  const selectedCabinet = selection?.kind === "cabinet" ? doc?.cabinets.find((c) => c.id === selection.id) : undefined;
  const dimensions = useMemo(
    () => (showDimensions && selectedCabinet && room && doc ? cabinetDimensions(selectedCabinet, measureClearances(room, doc, selectedCabinet.id)) : []),
    [showDimensions, selectedCabinet, room, doc],
  );

  if (!doc) return null;
  const dragInvalid = dragId ? issuesOf(liveIssues, dragId).length > 0 : false;

  return (
    <CabinetResourcesProvider>
      {doc.cabinets.map((c) => (
        <PlacedCabinetMesh
          key={c.id}
          cabinet={c}
          catalog={catalog}
          selected={selection?.id === c.id}
          invalid={c.id === dragId ? dragInvalid : invalidIds.has(c.id)}
          inspect={selection?.id === c.id ? inspect : undefined}
          onPointerDown={onPointerDown}
          onClick={onClick}
        />
      ))}
      {doc.countertops.map((t) => (
        <CountertopMesh key={t.id} top={t} catalog={catalog} selected={selection?.id === t.id} invalid={invalidIds.has(t.id)} onPointerDown={onPointerDown} />
      ))}
      {placing?.hasPointer && <GhostCabinet cabinet={placing.cabinet} valid={placing.issues.length === 0} />}
      <Guides guides={placing?.hasPointer ? placing.guides : guides} />
      {dimensions.length > 0 && <DimensionLabels dimensions={dimensions} />}
    </CabinetResourcesProvider>
  );
}

/** The room (generated from the room document, read-only here) with the furniture layout placed in it. */
export default function LayoutViewer3D({ commandsRef, projectorRef }: { commandsRef: Ref<CameraCommands | null>; projectorRef: Ref<FloorProjector | null> }) {
  const room = useLayoutEditor((s) => s.room);
  const showGrid = useLayoutEditor((s) => s.settings.showGrid);
  const placing = useLayoutEditor((s) => s.placing !== null);
  const result = useMemo(() => buildRoomModel(room?.doc), [room]);
  const model = result.ok ? result.model : null;
  const boxKey = model ? JSON.stringify(roomBox(model)) : "";
  const box = useMemo(() => (boxKey ? (JSON.parse(boxKey) as Box3) : null), [boxKey]);
  const clearSelection = useCallback(() => {
    if (!useLayoutEditor.getState().placing && performance.now() > keepSelectionUntil) useLayoutEditor.getState().select(null);
  }, []);

  if (!result.ok) {
    return (
      <div role="alert" className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-destructive">
        <p className="font-medium">The room cannot be shown in 3D, so furniture cannot be placed.</p>
        <ul className="list-disc text-left text-muted-foreground">
          {result.errors.map((e) => (
            <li key={e.key}>{e.message}</li>
          ))}
        </ul>
      </div>
    );
  }
  if (!model || !box) return null;

  return (
    <WebGLBoundary>
      <Canvas
        shadows
        dpr={[1, 2]}
        onPointerMissed={(e) => e.button === 0 && clearSelection()}
        className={placing ? "touch-none cursor-copy" : "touch-none"}
      >
        <SceneResourcesProvider>
          <color attach="background" args={["#eef2f6"]} />
          <RoomLights box={box} />
          {showGrid && (
            <Grid position={[0, 0.001, 0]} args={[10, 10]} cellSize={0.1} sectionSize={1} cellColor="#cbd5e1" sectionColor="#94a3b8" fadeDistance={60} infiniteGrid />
          )}
          <RoomScene model={model} visibility={ROOM_VISIBILITY} selected={null} onSelect={clearSelection} />
          <Furniture />
          <CameraRig box={box} roomId={model.id} projection="perspective" mode="orbit" commandsRef={commandsRef} />
          <PointerController projectorRef={projectorRef} />
        </SceneResourcesProvider>
      </Canvas>
    </WebGLBoundary>
  );
}

