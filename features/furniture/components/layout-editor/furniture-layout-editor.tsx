"use client";

import { AlertTriangle, Info, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import type { CameraCommands } from "@/features/rooms/components/viewer3d/camera-rig";
import { buildRoomModel } from "@/features/rooms/three/room-model";
import type { RoomDocument } from "@/features/rooms/types";

import { useLayoutEditor } from "../../editor/layout-store";
import { useLayoutAutosave } from "../../editor/use-layout-persistence";
import { useLayoutShortcuts } from "../../editor/use-layout-shortcuts";
import type { StoredLayout } from "../../layout/persistence";
import type { MaterialCatalog } from "../../materials/catalog";
import { downloadBlob, screenshotFilename } from "../../visualization/screenshot";
import { defaultViews, type SavedView } from "../../visualization/views";
import { useViewer, type VisualizationMode } from "../../visualization/viewer-store";
import { SceneSettingsPanel } from "../visualization/scene-settings-panel";
import type { CaptureHandle } from "../visualization/view-helpers";
import { VisualizationToolbar, type VisualizationCommands } from "../visualization/visualization-toolbar";
import { WalkOverlay } from "../visualization/walk-overlay";
import { FurnitureLibrary } from "./furniture-library";
import { LayoutProperties } from "./layout-properties";
import { LayoutToolbar, type ViewCommands } from "./layout-toolbar";
import type { FloorProjector } from "./layout-viewer-3d";

// Three.js and the editor scene are downloaded only when the editor opens.
const LayoutViewer3D = dynamic(() => import("./layout-viewer-3d"), { ssr: false, loading: () => <Skeleton className="h-full rounded-none" /> });

const ZOOM_FACTOR = 1.25;

type Props = {
  room: RoomDocument;
  layout: StoredLayout;
  unreadable: number;
  catalog: MaterialCatalog;
  canEdit: boolean;
  backHref: string;
  configuratorHref: string;
  title: string;
};

const HINTS = {
  select: "Click a cabinet to select it; drag a selected cabinet to move it. Drag empty space to orbit.",
  move: "Drag cabinets to move them. Near a wall they turn and snap to it.",
  rotate: "Click a selected cabinet to turn it 90° (Q / E also rotate).",
} as const;

function Overlay({ unreadable }: { unreadable: number }) {
  const tool = useLayoutEditor((s) => s.tool);
  const placing = useLayoutEditor((s) => s.placing?.cabinet.name ?? null);
  const notice = useLayoutEditor((s) => s.notice);
  const setNotice = useLayoutEditor((s) => s.setNotice);
  const canEdit = useLayoutEditor((s) => s.canEdit);
  const design = useViewer((s) => s.mode === "design");

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(timer);
  }, [notice, setNotice]);

  return (
    <>
      {canEdit && design && (
        <p className="pointer-events-none absolute top-2 left-2 flex max-w-[70%] items-center gap-1.5 rounded-md bg-background/90 px-2 py-1 text-xs text-muted-foreground shadow-sm">
          <Info className="size-3.5 shrink-0" aria-hidden />
          {placing ? `Placing "${placing}": click in the room to drop it, Esc to cancel.` : HINTS[tool]}
        </p>
      )}
      {unreadable > 0 && (
        <p role="status" className="absolute top-2 right-2 flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-xs text-amber-900 shadow-sm">
          <AlertTriangle className="size-3.5" aria-hidden /> {unreadable} stored cabinet{unreadable === 1 ? "" : "s"} could not be read and {unreadable === 1 ? "is" : "are"} not shown.
        </p>
      )}
      {notice && (
        <div role="alert" className="absolute bottom-3 left-1/2 flex max-w-[80%] -translate-x-1/2 items-center gap-2 rounded-md border border-destructive/30 bg-background px-3 py-2 text-sm text-destructive shadow-md">
          <span>{notice}</span>
          <button type="button" aria-label="Dismiss" onClick={() => setNotice(null)} className="rounded p-0.5 hover:bg-muted">
            <X className="size-3.5" aria-hidden />
          </button>
        </div>
      )}
    </>
  );
}

/** Furniture placement editor: library on the left, the room in 3D in the middle, properties on the right. */
export function FurnitureLayoutEditor({ room, layout, unreadable, catalog, canEdit, backHref, configuratorHref, title }: Props) {
  const loaded = useLayoutEditor((s) => s.doc?.roomId === room.id);
  const camera = useRef<CameraCommands>(null);
  const projector = useRef<FloorProjector>(null);
  const capture = useRef<CaptureHandle>(null);
  const workspace = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const mode = useViewer((s) => s.mode);

  useEffect(() => {
    useLayoutEditor.getState().load(room, layout, canEdit, room.projectId, catalog);
    useViewer.getState().load(room.id);
  }, [room, layout, canEdit, catalog]);

  const model = useMemo(() => {
    const r = buildRoomModel(room);
    return r.ok ? r.model : null;
  }, [room]);
  const presets = useMemo(() => (model ? defaultViews(model) : []), [model]);
  const wallList = useMemo(() => model?.walls.map((w) => ({ id: w.id, label: `Wall ${w.label} (${(w.lengthMm / 1000).toFixed(2)} m)` })) ?? [], [model]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === workspace.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useLayoutAutosave();
  useLayoutShortcuts();

  const commands = useMemo<ViewCommands>(
    () => ({
      zoomIn: () => camera.current?.zoom(ZOOM_FACTOR),
      zoomOut: () => camera.current?.zoom(1 / ZOOM_FACTOR),
      resetCamera: () => camera.current?.reset(),
      toggleFullscreen: () => {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void workspace.current?.requestFullscreen?.();
      },
    }),
    [],
  );

  const screenshot = useCallback(async () => {
    try {
      const blob = await capture.current?.capture();
      if (blob) downloadBlob(blob, screenshotFilename(title.split(" / ").filter((p) => p !== "Furniture")));
    } catch (e) {
      useLayoutEditor.getState().setNotice(e instanceof Error ? e.message : "The screenshot could not be created.");
    }
  }, [title]);

  const visualization = useMemo<VisualizationCommands>(
    () => ({
      setMode: (next: VisualizationMode) => {
        const v = useViewer.getState();
        if (next === v.mode) return;
        if (v.mode !== "walkthrough") v.setOrbitView(camera.current?.view?.() ?? null);
        if (next !== "design") useLayoutEditor.getState().cancelPlacing();
        if (next === "walkthrough" && v.projection === "orthographic") v.setProjection("perspective");
        v.setMode(next);
      },
      resetCamera: () => {
        useViewer.getState().setOrthoView(null);
        camera.current?.reset();
      },
      fitRoom: () => camera.current?.fit(),
      toggleFullscreen: commands.toggleFullscreen,
      screenshot: () => void screenshot(),
      saveView: () => {
        const view = camera.current?.view?.();
        if (!view) return;
        const name = window.prompt("Name of this view", `View ${useViewer.getState().savedViews.length + 1}`);
        if (name) useViewer.getState().saveView(name, view);
      },
      applyView: (view: SavedView) => {
        const v = useViewer.getState();
        v.setOrthoView(null);
        v.setProjection(view.projection);
        v.requestView({ position: view.position, target: view.target, fov: view.fov });
      },
    }),
    [commands.toggleFullscreen, screenshot],
  );

  const pointerToFloor = (e: React.DragEvent) => projector.current?.(e.clientX, e.clientY) ?? null;

  return (
    <div ref={workspace} className="-m-4 flex h-[calc(100svh-3.5rem)] flex-col bg-background md:-m-6">
      <LayoutToolbar backHref={backHref} title={title} commands={commands} onModeChange={visualization.setMode} />
      {mode !== "walkthrough" && <VisualizationToolbar commands={visualization} defaults={presets} walls={wallList} fullscreen={fullscreen} />}
      <div className="flex min-h-0 flex-1">
        {canEdit && mode === "design" && <FurnitureLibrary configuratorHref={configuratorHref} />}
        <div
          className="relative min-w-0 flex-1 overflow-hidden"
          onDragOver={(e) => {
            if (!useLayoutEditor.getState().placing) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
            useLayoutEditor.getState().movePlacing(pointerToFloor(e));
          }}
          onDragLeave={() => useLayoutEditor.getState().movePlacing(null)}
          onDrop={(e) => {
            e.preventDefault();
            const s = useLayoutEditor.getState();
            s.movePlacing(pointerToFloor(e));
            if (!useLayoutEditor.getState().commitPlacing()) useLayoutEditor.getState().cancelPlacing();
          }}
        >
          {loaded && <LayoutViewer3D commandsRef={camera} projectorRef={projector} captureRef={capture} onScreenshot={visualization.screenshot} />}
          <Overlay unreadable={unreadable} />
          {mode === "walkthrough" && <WalkOverlay onExit={() => useViewer.getState().exitWalkthrough()} onScreenshot={visualization.screenshot} />}
          <SceneSettingsPanel />
        </div>
        {loaded && mode === "design" && <LayoutProperties />}
      </div>
    </div>
  );
}
