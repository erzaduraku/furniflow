"use client";

import { Grid, Line } from "@react-three/drei";
import { Canvas, useThree, type ThreeEvent } from "@react-three/fiber";
import { Component, lazy, Suspense, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref, type RefObject } from "react";
import { MeshStandardMaterial, Plane, Raycaster, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector2, Vector3, type Object3D } from "three";

import type { RoomMaterialDefaults } from "@/engines/cabinet";
import { CameraRig, type CameraCommands } from "@/features/rooms/components/viewer3d/camera-rig";
import { DimensionLabels } from "@/features/rooms/components/viewer3d/dimension-labels";
import { RoomScene } from "@/features/rooms/components/viewer3d/room-scene";
import { SceneResourcesProvider } from "@/features/rooms/components/viewer3d/scene-resources";
import { roomBox, type Box3 } from "@/features/rooms/three/camera";
import { roomDimensions } from "@/features/rooms/three/dimensions";
import { buildRoomModel, type RoomModel } from "@/features/rooms/three/room-model";
import { planToWorld, worldToPlan } from "@/features/rooms/three/units";
import type { Point } from "@/features/rooms/types";
import { itemBehind } from "@/lib/kitchen/panels";

import { itemKind, selectIsPlacing, useLayoutEditor } from "../../editor/layout-store";
import { EDITOR_LABELS } from "../../labels";
import { issuesOf, validateLayout } from "../../layout/collision";
import { partRoleOfSlot } from "../../layout/material-picks";
import { generateCached } from "../../layout/placement";
import { cabinetDimensions } from "../../layout/scene";
import { measureClearances, type Guide } from "../../layout/snapping";
import type { LayoutDocument, LayoutItemKind, MaterialPick } from "../../layout/types";
import { findMaterial, type CatalogMaterial, type MaterialCatalog } from "../../materials/catalog";
import { contentBox, shouldAutoFit } from "../../visualization/auto-fit";
import { createProceduralTexture } from "../../visualization/textures";
import { ORTHO_DIRECTIONS } from "../../visualization/views";
import { useViewer, type FloorFinish } from "../../visualization/viewer-store";
import { SceneLights } from "../visualization/scene-lights";
import { CameraAwareVisibility, FurnitureLabels, ScreenshotBridge, ViewSync, type CaptureHandle } from "../visualization/view-helpers";
import { WalkthroughController } from "../visualization/walkthrough";
import { CabinetResourcesProvider } from "./cabinet-resources";
import { CountertopMesh, GhostCabinet, PlacedCabinetMesh, type ItemClickHandler, type ItemPointerHandler } from "./layout-meshes";

// Models and their loader are fetched only for rooms with fixed objects.
const RoomObjectsLayer = lazy(() => import("./room-objects-layer"));

/** Projects a screen point onto the floor (plan mm). Available to the HTML around the canvas (drag and drop). */
export type FloorProjector = (clientX: number, clientY: number) => Point | null;

const GUIDE_COLORS: Record<Guide["kind"], string> = { wall: "#16a34a", corner: "#16a34a", edge: "#2563eb", back: "#2563eb", height: "#9333ea" };
const FLOOR = new Plane(new Vector3(0, 1, 0), 0);
const CLICK_TOLERANCE_PX = 4;

const noop = () => undefined;

/** Material pick for a modified click: Shift = whole cabinet, Ctrl/Cmd = the clicked part (front/body) or countertop. */
function pickFromEvent(doc: LayoutDocument, kind: LayoutItemKind, id: string, e: ThreeEvent<PointerEvent>): MaterialPick | null {
  if (kind === "countertop") return { kind: "countertop", id };
  if (kind !== "cabinet") return null;
  if (e.shiftKey && !(e.ctrlKey || e.metaKey)) return { kind: "cabinet", id };
  // Parts are groups named "part:<key>" inside the cabinet group (see PlacedCabinetMesh).
  let node: Object3D | null = e.object;
  while (node && !node.name.startsWith("part:")) node = node.parent;
  const cabinet = doc.cabinets.find((c) => c.id === id);
  const result = cabinet && node ? generateCached(cabinet.config, doc.materialDefaults) : null;
  const part = result?.ok ? result.cabinet.parts.find((p) => p.key === node!.name.slice(5)) : undefined;
  const role = partRoleOfSlot(part?.materialSlot ?? null);
  return role ? { kind: "part", id, part: role } : { kind: "cabinet", id };
}

function RoomDimensions({ model }: { model: RoomModel }) {
  const dims = useMemo(() => roomDimensions(model, null), [model]);
  return <DimensionLabels dimensions={dims} />;
}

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
          {EDITOR_LABELS.webglFailed}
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
      if (useViewer.getState().mode !== "design") return;
      const s = useLayoutEditor.getState();
      if (s.interaction) {
        const p = toFloor(e.clientX, e.clientY);
        if (p) s.dragTo(p);
      } else if (selectIsPlacing(s) && e.target === canvas) {
        s.movePlacing(toFloor(e.clientX, e.clientY));
      }
    };
    const onUp = (e: PointerEvent) => {
      if (useViewer.getState().mode !== "design") return;
      const s = useLayoutEditor.getState();
      const click = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) <= CLICK_TOLERANCE_PX;
      down = null;
      if (s.interaction) s.endDrag();
      else if (selectIsPlacing(s) && click && e.button === 0 && e.target === canvas && s.commitPlacing()) keepSelectionUntil = performance.now() + 300;
    };
    const onLeave = () => {
      if (selectIsPlacing(useLayoutEditor.getState())) useLayoutEditor.getState().movePlacing(null);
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

/**
 * Frames the room and the cabinets automatically: on load (again whenever the canvas size or the camera changes, until
 * the user moves the camera) and when the first cabinet is added to an empty room.
 *
 * Without this the camera was framed exactly once per room and camera, in the first effect after mount. That first
 * pass runs before the new default camera's OrbitControls exist (they are still bound to the canvas' initial camera),
 * and it used the canvas size of that moment; a later resize of the panels, or the plan view's ortho camera, never
 * re-framed it, which could leave the view pointing past the room (an empty grey background).
 */
function AutoFit({ commandsRef, restoring }: { commandsRef: RefObject<CameraCommands | null>; /** A saved orbit view is restored (after a walkthrough): keep it. */ restoring: boolean }) {
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);
  const cameraId = useThree((s) => s.camera.uuid);
  const controls = useThree((s) => s.controls) as { addEventListener: (t: string, f: () => void) => void; removeEventListener: (t: string, f: () => void) => void } | null;
  const count = useLayoutEditor((s) => s.doc?.cabinets.length ?? 0);
  const touched = useRef(restoring);
  const lastCount = useRef<number | null>(restoring ? count : null);

  const fit = useCallback(() => {
    const c = commandsRef.current;
    if (!c) return;
    const ortho = useViewer.getState().orthoView;
    if (ortho && c.look) c.look(ORTHO_DIRECTIONS[ortho]);
    else c.fit();
  }, [commandsRef]);

  useEffect(() => {
    if (!controls) return;
    const onStart = () => {
      touched.current = true;
    };
    controls.addEventListener("start", onStart);
    return () => controls.removeEventListener("start", onStart);
  }, [controls]);

  useEffect(() => {
    if (!touched.current && width > 0 && height > 0) fit();
  }, [width, height, cameraId, controls, fit]);

  useEffect(() => {
    if (shouldAutoFit(lastCount.current, count)) fit();
    lastCount.current = count;
  }, [count, fit]);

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

/** Floor finish for the visualization (appearance only, not stored with the room). One texture repeat = `tileMm`. */
/** Scene material for a catalog material (texture image when it has one), tiled like the procedural floor. */
function catalogSurface(material: CatalogMaterial, tileMm: number): MeshStandardMaterial {
  const map = material.textureUrl ? new TextureLoader().load(material.textureUrl) : null;
  if (map) {
    map.wrapS = map.wrapT = RepeatWrapping;
    map.colorSpace = SRGBColorSpace;
    map.repeat.set(1000 / tileMm, 1000 / tileMm);
  }
  return new MeshStandardMaterial({ color: map ? "#ffffff" : material.color, roughness: material.roughness, map });
}

/** Floor and wall materials: the room defaults ("Dyshemeja", "Muri") win over the viewer's floor finish. */
export function useSurfaceOverrides(finish: FloorFinish, defaults: RoomMaterialDefaults | undefined, catalog: MaterialCatalog) {
  const floorMaterial = findMaterial(catalog, defaults?.floor ?? null);
  const wallMaterial = findMaterial(catalog, defaults?.wall ?? null);
  const floor = useMemo(() => {
    if (floorMaterial) return catalogSurface(floorMaterial, 600);
    if (finish === "plain") return null;
    const map = createProceduralTexture(finish === "wood" ? "planks" : "tile");
    const tileMm = finish === "wood" ? 800 : 1200;
    map?.repeat.set(1000 / tileMm, 1000 / tileMm);
    return new MeshStandardMaterial({ color: finish === "wood" ? "#c9a77c" : "#e8e4dc", roughness: finish === "wood" ? 0.6 : 0.3, map });
  }, [finish, floorMaterial]);
  const wall = useMemo(() => (wallMaterial ? catalogSurface(wallMaterial, 600) : null), [wallMaterial]);
  useEffect(
    () => () => {
      for (const material of [floor, wall]) {
        material?.map?.dispose();
        material?.dispose();
      }
    },
    [floor, wall],
  );
  return useMemo(() => (floor || wall ? { ...(floor ? { floor } : {}), ...(wall ? { wall } : {}) } : undefined), [floor, wall]);
}

function Furniture({ highlightIds }: { highlightIds?: readonly string[] }) {
  const doc = useLayoutEditor((s) => s.preview ?? s.doc);
  const room = useLayoutEditor((s) => s.room);
  const catalog = useLayoutEditor((s) => s.catalog);
  const selection = useLayoutEditor((s) => s.selection);
  const materialSelection = useLayoutEditor((s) => s.materialSelection);
  const inspect = useLayoutEditor((s) => s.inspect);
  const liveIssues = useLayoutEditor((s) => s.liveIssues);
  const dragId = useLayoutEditor((s) => s.interaction?.id ?? null);
  const placing = useLayoutEditor((s) => s.placing);
  const placingObject = useLayoutEditor((s) => s.placingObject);
  const guides = useLayoutEditor((s) => s.guides);
  const showDimensions = useLayoutEditor((s) => s.settings.showDimensions);
  const design = useViewer((s) => s.mode === "design");
  const labels = useViewer((s) => s.labels);

  // Full validation only when the layout changes, not on every drag frame (the dragged cabinet uses `liveIssues`).
  const committedDoc = useLayoutEditor((s) => s.interaction?.base ?? s.preview ?? s.doc);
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

  const onPointerDown = useCallback<ItemPointerHandler>((hitId, e) => {
    if (e.button !== 0) return;
    const s = useLayoutEditor.getState();
    if (selectIsPlacing(s) || !s.doc) return;
    e.stopPropagation();
    const id = itemBehind(s.doc, hitId);
    const kind = itemKind(s.doc, id);
    if (!kind) return;
    // Ctrl/Cmd + click adds or removes one part (front, body) or a countertop; Shift + click a whole cabinet.
    if (e.ctrlKey || e.metaKey || e.shiftKey) {
      const pick = pickFromEvent(s.doc, kind, id, e);
      if (pick) s.pickForMaterial(pick, true);
      return;
    }
    const wasSelected = s.selection?.id === id;
    s.select({ kind, id });
    if ((kind === "cabinet" || kind === "object") && s.canEdit && (s.tool === "move" || (s.tool === "select" && wasSelected))) {
      const hit = e.ray.intersectPlane(FLOOR, new Vector3());
      if (hit) s.beginDrag(id, worldToPlan([hit.x, hit.y, hit.z]).point);
    }
  }, []);

  const onClick = useCallback<ItemClickHandler>((id, e) => {
    if (e.delta > CLICK_TOLERANCE_PX) return;
    e.stopPropagation();
    const s = useLayoutEditor.getState();
    if (s.tool === "rotate" && s.doc && s.selection?.id === itemBehind(s.doc, id)) s.rotateSelected(90);
  }, []);

  const selectedCabinet = selection?.kind === "cabinet" ? doc?.cabinets.find((c) => c.id === selection.id) : undefined;
  const dimensions = useMemo(
    () => (design && showDimensions && selectedCabinet && room && doc ? cabinetDimensions(selectedCabinet, measureClearances(room, doc, selectedCabinet.id)) : []),
    [design, showDimensions, selectedCabinet, room, doc],
  );

  if (!doc) return null;
  const pickedCabinets = new Set(materialSelection.filter((p) => p.kind === "cabinet").map((p) => p.id));
  const pickedCountertops = new Set(materialSelection.filter((p) => p.kind === "countertop").map((p) => p.id));
  const pickedParts = new Map<string, string>();
  for (const p of materialSelection) if (p.kind === "part") pickedParts.set(p.id, [pickedParts.get(p.id), p.part].filter(Boolean).join(","));
  const dragInvalid = dragId ? issuesOf(liveIssues, dragId).length > 0 : false;

  return (
    <CabinetResourcesProvider>
      {doc.cabinets.map((c) => (
        <PlacedCabinetMesh
          key={c.id}
          cabinet={c}
          catalog={catalog}
          selected={selection?.id === c.id || pickedCabinets.has(c.id) || (highlightIds?.includes(c.id) ?? false)}
          room={doc.materialDefaults}
          pickedParts={pickedParts.get(c.id)}
          invalid={c.id === dragId ? dragInvalid : invalidIds.has(c.id)}
          inspect={design && selection?.id === c.id ? inspect : undefined}
          clean={!design && !highlightIds?.includes(c.id)}
          onPointerDown={design ? onPointerDown : undefined}
          onClick={design ? onClick : undefined}
        />
      ))}
      {doc.countertops.map((t) => (
        <CountertopMesh
          key={t.id}
          top={t}
          catalog={catalog}
          selected={selection?.id === t.id || pickedCountertops.has(t.id)}
          room={doc.materialDefaults}
          invalid={invalidIds.has(t.id)}
          clean={!design}
          onPointerDown={design ? onPointerDown : undefined}
        />
      ))}
      {((doc.objects?.length ?? 0) > 0 || (design && placingObject?.hasPointer)) && (
        <Suspense fallback={null}>
          <RoomObjectsLayer
            objects={doc.objects ?? []}
            selectedId={selection?.kind === "object" ? selection.id : null}
            invalidIds={invalidIds}
            dragId={dragId}
            dragInvalid={dragInvalid}
            clean={!design}
            ghost={design && placingObject?.hasPointer ? { object: placingObject.object, valid: placingObject.issues.length === 0 } : null}
            onPointerDown={design ? onPointerDown : undefined}
            onClick={design ? onClick : undefined}
          />
        </Suspense>
      )}
      {design && placing?.hasPointer && <GhostCabinet cabinet={placing.cabinet} valid={placing.issues.length === 0} room={doc.materialDefaults} />}
      {design && <Guides guides={placing?.hasPointer ? placing.guides : placingObject?.hasPointer ? placingObject.guides : guides} />}
      {dimensions.length > 0 && <DimensionLabels dimensions={dimensions} />}
      {labels && <FurnitureLabels cabinets={doc.cabinets} />}
    </CabinetResourcesProvider>
  );
}

/**
 * The room (generated from the room document, read-only here) with the furniture layout placed in it, in one of three
 * modes: design (editing), presentation (clean rendering, orbit/orthographic cameras) and walkthrough (first person).
 * All modes render the same store data, so switching never changes the layout.
 */
export default function LayoutViewer3D({
  commandsRef,
  projectorRef,
  captureRef,
  onScreenshot,
  highlightIds,
  children,
}: {
  commandsRef: RefObject<CameraCommands | null>;
  projectorRef: Ref<FloorProjector | null>;
  captureRef: Ref<CaptureHandle | null>;
  onScreenshot: () => void;
  /** Cabinets outlined as selected although the scene is only looked at (kitchen wizard). */
  highlightIds?: readonly string[];
  /** Rendered inside the scene. */
  children?: ReactNode;
}) {
  const room = useLayoutEditor((s) => s.room);
  const doc = useLayoutEditor((s) => s.doc);
  const showGrid = useLayoutEditor((s) => s.settings.showGrid);
  const placing = useLayoutEditor(selectIsPlacing);
  const mode = useViewer((s) => s.mode);
  const projection = useViewer((s) => s.projection);
  const fov = useViewer((s) => s.fov);
  const orbitView = useViewer((s) => s.orbitView);
  const walls = useViewer((s) => s.walls);
  const hiddenWallIds = useViewer((s) => s.hiddenWallIds);
  const ceiling = useViewer((s) => s.ceiling);
  const showRoomDimensions = useViewer((s) => s.roomDimensions);
  const floor = useViewer((s) => s.floor);
  const catalog = useLayoutEditor((s) => s.catalog);
  const floorOverride = useSurfaceOverrides(floor, doc?.materialDefaults, catalog);
  const [cameraState, setCameraState] = useState<{ autoHidden: string[]; aboveCeiling: boolean }>({ autoHidden: [], aboveCeiling: true });
  const walking = mode === "walkthrough";
  const result = useMemo(() => buildRoomModel(room?.doc), [room]);
  const model = result.ok ? result.model : null;
  const boxKey = model ? JSON.stringify(roomBox(model)) : "";
  const box = useMemo(() => (boxKey ? (JSON.parse(boxKey) as Box3) : null), [boxKey]);
  // The camera frames the room plus every cabinet (some may stand outside the walls).
  const fitKey = box ? JSON.stringify(contentBox(box, doc)) : "";
  const fitBox = useMemo(() => (fitKey ? (JSON.parse(fitKey) as Box3) : null), [fitKey]);
  const clearSelection = useCallback(() => {
    if (!selectIsPlacing(useLayoutEditor.getState()) && performance.now() > keepSelectionUntil) useLayoutEditor.getState().clearMaterialSelection();
  }, []);

  if (!result.ok) {
    return (
      <div role="alert" className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-destructive">
        <p className="font-medium">Dhoma nuk mund të shfaqet në 3D, prandaj mobiliet nuk mund të vendosen.</p>
        <ul className="list-disc text-left text-muted-foreground">
          {result.errors.map((e) => (
            <li key={e.key}>{e.message}</li>
          ))}
        </ul>
      </div>
    );
  }
  if (!model || !box || !fitBox) return null;

  const visibility = walking
    ? { ceiling: true, walls: true, hiddenWallIds: [] }
    : {
        ceiling: ceiling && !cameraState.aboveCeiling,
        walls: walls !== "none",
        hiddenWallIds: walls === "auto" ? [...hiddenWallIds, ...cameraState.autoHidden] : hiddenWallIds,
      };

  return (
    <WebGLBoundary>
      <Canvas
        shadows
        dpr={[1, 2]}
        onPointerMissed={(e) => e.button === 0 && mode === "design" && clearSelection()}
        className={placing && mode === "design" ? "touch-none cursor-copy" : walking ? "touch-none cursor-crosshair" : "touch-none"}
      >
        <SceneResourcesProvider overrides={floorOverride}>
          <color attach="background" args={[mode === "design" ? "#eef2f6" : "#e7e9ec"]} />
          <SceneLights model={model} box={box} />
          {showGrid && mode === "design" && (
            <Grid position={[0, 0.001, 0]} args={[10, 10]} cellSize={0.1} sectionSize={1} cellColor="#cbd5e1" sectionColor="#94a3b8" fadeDistance={60} infiniteGrid />
          )}
          <RoomScene model={model} visibility={visibility} selected={null} onSelect={mode === "design" ? clearSelection : noop} />
          <Furniture highlightIds={highlightIds} />
          {showRoomDimensions && mode === "presentation" && <RoomDimensions model={model} />}
          {walking ? (
            <WalkthroughController model={model} layout={doc} onScreenshot={onScreenshot} />
          ) : (
            <>
              <CameraRig box={fitBox} roomId={model.id} projection={projection} mode="orbit" fov={fov} initialView={orbitView} commandsRef={commandsRef} />
              <ViewSync commandsRef={commandsRef} />
              <AutoFit commandsRef={commandsRef} restoring={orbitView !== null} />
              <CameraAwareVisibility model={model} onChange={setCameraState} />
            </>
          )}
          <PointerController projectorRef={projectorRef} />
          {children}
          <ScreenshotBridge captureRef={captureRef} />
        </SceneResourcesProvider>
      </Canvas>
    </WebGLBoundary>
  );
}

