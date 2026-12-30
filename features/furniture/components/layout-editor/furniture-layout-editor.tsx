"use client";

import { AlertTriangle, Info, Minus, Plus, Scan, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { CameraCommands } from "@/features/rooms/components/viewer3d/camera-rig";
import { DEFAULT_VIEW_DIRECTION } from "@/features/rooms/three/camera";
import { buildRoomModel } from "@/features/rooms/three/room-model";
import type { RoomDocument } from "@/features/rooms/types";

import type { KitchenPricing } from "@/features/kitchen/price";
import { cn } from "@/lib/utils";

import { selectIsPlacing, useLayoutEditor } from "../../editor/layout-store";
import { placementHintText } from "../../editor/placement-hint";
import { useLayoutAutosave } from "../../editor/use-layout-persistence";
import { useLayoutShortcuts } from "../../editor/use-layout-shortcuts";
import { issuesOf } from "../../layout/collision";
import type { StoredLayout } from "../../layout/persistence";
import type { MaterialCatalog } from "../../materials/catalog";
import { saveRender } from "../../visualization/render-upload";
import { downloadBlob, screenshotFilename } from "../../visualization/screenshot";
import { defaultViews, type SavedView } from "../../visualization/views";
import { useViewer, type VisualizationMode } from "../../visualization/viewer-store";
import { SceneSettingsPanel } from "../visualization/scene-settings-panel";
import type { CaptureHandle } from "../visualization/view-helpers";
import { WalkOverlay } from "../visualization/walk-overlay";
import { CameraPresets } from "./camera-presets";
import { EditorTopBar, type EditorCommands } from "./editor-top-bar";
import { FurnitureLibrary } from "./furniture-library";
import { HardwareAside, HardwareHeader, HardwareSummary } from "./hardware-panel";
import { LayoutSettingsPanel } from "./layout-settings-panel";
import { MaterialSelectionBar } from "./kitchen-materials";
import { LayoutSidePanel } from "./layout-side-panel";
import type { FloorProjector } from "./layout-viewer-3d";
import { SavedLink } from "./offer-link";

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
  /** Staff only: the offer link and the Hekurishtet screen. */
  pricing?: KitchenPricing;
  offerHref?: string;
  /** The gaps of an old kitchen may become fillers. */
  upgradeFillers?: boolean;
  /** Staff only: extra top bar action (the walk-in film button). */
  filmAction?: React.ReactNode;
  /** Kitchens only: the last step of the kitchen flow. */
  doneHref?: string;
};

/** Short floating hint while a cabinet is placed or dragged ("Ngjitet te muri C · 0 mm"). */
function PlacementHint({ wallLabels }: { wallLabels: Map<string, string> }) {
  const text = useLayoutEditor((s) => {
    if (!s.room || !s.doc) return null;
    if (s.placing) {
      if (!s.placing.hasPointer) return `Kliko në dhomë për të vendosur "${s.placing.cabinet.name}" · Esc anulon`;
      return placementHintText(s.room, s.placing.cabinet, (id) => wallLabels.get(id) ?? "", s.placing.issues.length > 0);
    }
    if (s.placingObject) return `Kliko në dhomë për të vendosur "${s.placingObject.object.name}" · Esc anulon`;
    if (s.interaction) {
      const cabinet = s.doc.cabinets.find((c) => c.id === s.interaction?.id);
      if (!cabinet) return null;
      return placementHintText(s.room, cabinet, (id) => wallLabels.get(id) ?? "", issuesOf(s.liveIssues, cabinet.id).length > 0);
    }
    return null;
  });
  if (!text) return null;
  return (
    <p role="status" aria-live="polite" className="pointer-events-none absolute top-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-foreground/85 px-3 py-1.5 text-xs font-medium whitespace-nowrap text-background shadow-md">
      <Info className="size-3.5 shrink-0" aria-hidden />
      {text}
    </p>
  );
}

function Overlay({ unreadable, wallLabels }: { unreadable: number; wallLabels: Map<string, string> }) {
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
      {canEdit && design && <PlacementHint wallLabels={wallLabels} />}
      {unreadable > 0 && (
        <p role="status" className="absolute top-2 right-2 flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-xs text-amber-900 shadow-sm">
          <AlertTriangle className="size-3.5" aria-hidden /> {unreadable === 1 ? "1 kabinet i ruajtur nuk mund të lexohej dhe nuk shfaqet." : `${unreadable} kabinete të ruajtura nuk mund të lexoheshin dhe nuk shfaqen.`}
        </p>
      )}
      {notice && (
        <div role="alert" className="absolute bottom-3 left-1/2 flex max-w-[80%] -translate-x-1/2 items-center gap-2 rounded-md border border-destructive/30 bg-background px-3 py-2 text-sm text-destructive shadow-md">
          <span>{notice}</span>
          <button type="button" aria-label="Mbyll njoftimin" onClick={() => setNotice(null)} className="flex size-11 shrink-0 items-center justify-center rounded hover:bg-muted">
            <X className="size-4" aria-hidden />
          </button>
        </div>
      )}
    </>
  );
}

/** Zoom −/+ and fit, bottom-left over the 3D view. */
function ZoomControls({ onZoomOut, onZoomIn, onFit }: { onZoomOut: () => void; onZoomIn: () => void; onFit: () => void }) {
  const item = "size-11 rounded-none first:rounded-l-lg last:rounded-r-lg";
  return (
    <div role="group" aria-label="Zmadhimi" className="absolute bottom-3 left-3 z-20 flex rounded-lg border bg-background/95 shadow-md backdrop-blur">
      <Button type="button" variant="ghost" className={item} aria-label="Zvogëlo" title="Zvogëlo" onClick={onZoomOut}>
        <Minus aria-hidden />
      </Button>
      <Button type="button" variant="ghost" className={item} aria-label="Zmadho" title="Zmadho" onClick={onZoomIn}>
        <Plus aria-hidden />
      </Button>
      <Button type="button" variant="ghost" className={cn(item, "w-auto gap-1.5 px-3")} aria-label="Përshtat dhomën në ekran" onClick={onFit}>
        <Scan aria-hidden /> Përshtat
      </Button>
    </div>
  );
}

/** Furniture placement editor: library on the left, the room in 3D in the middle, properties on the right. */
export function FurnitureLayoutEditor({ room, layout, unreadable, catalog, canEdit, backHref, configuratorHref, title, pricing, offerHref, upgradeFillers, filmAction, doneHref }: Props) {
  const loaded = useLayoutEditor((s) => s.doc?.roomId === room.id);
  const camera = useRef<CameraCommands>(null);
  const projector = useRef<FloorProjector>(null);
  const capture = useRef<CaptureHandle>(null);
  const workspace = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [layoutSettings, setLayoutSettings] = useState(false);
  const [hardware, setHardware] = useState(false);
  const canQuote = pricing?.manual ? pricing.manual.canQuote : !!pricing?.offer;
  const [onlyPicked, setOnlyPicked] = useState(false);
  const [savingPhoto, setSavingPhoto] = useState(false);
  const mode = useViewer((s) => s.mode);

  useEffect(() => {
    useLayoutEditor.getState().load(room, layout, canEdit, room.projectId, catalog, { fillers: pricing?.fillers, upgradeFillers });
    useViewer.getState().load(room.id);
  }, [room, layout, canEdit, catalog, pricing?.fillers, upgradeFillers]);
  // Opening the editor always frames the room again instead of restoring an orbit view from an earlier visit.
  useEffect(() => useViewer.getState().setOrbitView(null), []);

  const model = useMemo(() => {
    const r = buildRoomModel(room);
    return r.ok ? r.model : null;
  }, [room]);
  const presets = useMemo(() => (model ? defaultViews(model) : []), [model]);
  const wallList = useMemo(() => model?.walls.map((w) => ({ id: w.id, label: `${w.label} (${(w.lengthMm / 1000).toFixed(2)} m)` })).sort((a, b) => a.label.localeCompare(b.label)) ?? [], [model]);
  const wallLabels = useMemo(() => new Map(model?.walls.map((w) => [w.id, w.label.replace(/^Muri\s+/, "")]) ?? []), [model]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === workspace.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useLayoutAutosave();
  useLayoutShortcuts();

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void workspace.current?.requestFullscreen?.();
  }, []);

  const screenshot = useCallback(async () => {
    try {
      const blob = await capture.current?.capture();
      if (blob) downloadBlob(blob, screenshotFilename(title.split(" / ").filter((p) => p !== "Mobiliet")));
    } catch (e) {
      useLayoutEditor.getState().setNotice(e instanceof Error ? e.message : "Foto e ekranit nuk mund të krijohej.");
    }
  }, [title]);

  const savePhoto = useCallback(async () => {
    setSavingPhoto(true);
    const { setNotice } = useLayoutEditor.getState();
    try {
      const blob = await capture.current?.capture();
      if (!blob) throw new Error("capture");
      const view = useViewer.getState().orthoView;
      await saveRender(blob, { projectId: room.projectId, roomId: room.id, label: `${room.name} · ${view === "front" ? "Përpara" : view === "top" ? "Nga lart" : "Nga këndi"}` });
      setNotice("Fotoja u ruajt te dokumentet e projektit.");
    } catch {
      setNotice("Fotoja nuk u ruajt. Provoni përsëri.");
    } finally {
      setSavingPhoto(false);
    }
  }, [room]);

  const setMode = useCallback((next: VisualizationMode) => {
    const v = useViewer.getState();
    if (next === v.mode) return;
    if (v.mode !== "walkthrough") v.setOrbitView(camera.current?.view?.() ?? null);
    if (next !== "design") useLayoutEditor.getState().cancelPlacing();
    if (next === "walkthrough" && v.projection === "orthographic") v.setProjection("perspective");
    v.setMode(next);
  }, []);

  const commands = useMemo<EditorCommands>(
    () => ({
      showPlan: () => {
        useViewer.getState().exitWalkthrough();
        useViewer.getState().setOrthoView("top");
      },
      show3D: () => {
        useViewer.getState().exitWalkthrough();
        useViewer.getState().setProjection("perspective");
        // The perspective camera mounts with the direction set here (from the front-right, above the room).
        camera.current?.look?.(DEFAULT_VIEW_DIRECTION);
      },
      walk: () => setMode("walkthrough"),
      setPresentation: (on) => setMode(on ? "presentation" : "design"),
      resetCamera: () => {
        useViewer.getState().setOrthoView(null);
        camera.current?.reset();
      },
      fitRoom: () => camera.current?.fit(),
      toggleFullscreen,
      screenshot: () => void screenshot(),
      saveView: () => {
        const view = camera.current?.view?.();
        if (!view) return;
        const name = window.prompt("Emri i kësaj pamjeje", `Pamja ${useViewer.getState().savedViews.length + 1}`);
        if (name) useViewer.getState().saveView(name, view);
      },
      applyView: (view: SavedView) => {
        const v = useViewer.getState();
        v.setOrthoView(null);
        v.setProjection(view.projection);
        v.requestView({ position: view.position, target: view.target, fov: view.fov });
      },
      openLayoutSettings: () => setLayoutSettings(true),
    }),
    [setMode, toggleFullscreen, screenshot],
  );

  const pointerToFloor = (e: React.DragEvent) => projector.current?.(e.clientX, e.clientY) ?? null;

  return (
    <div ref={workspace} className="-m-4 flex h-[calc(100svh-3.5rem)] flex-col bg-background md:-m-6">
      <EditorTopBar
        backHref={backHref}
        roomName={room.name}
        commands={commands}
        defaults={presets}
        walls={wallList}
        fullscreen={fullscreen}
        actions={
          <>
            {filmAction}
            {pricing && offerHref && (
              <>
                <Button type="button" variant={hardware ? "default" : "outline"} className="h-11" aria-pressed={hardware} onClick={() => setHardware((v) => !v)}>
                  Hekurishtet
                </Button>
                {canQuote && <SavedLink href={offerHref} className={cn(buttonVariants({ variant: "outline" }), "h-11")}>Hap ofertën</SavedLink>}
              </>
            )}
          </>
        }
      />
      {/* Its own row: the top bar has no room left at 1440 px. */}
      {doneHref && (
        <div className="flex justify-end border-b px-2 py-1">
          <SavedLink href={doneHref} fullLoad failed="Hapi tjetër nuk u hap" className={cn(buttonVariants(), "h-11")}>
            Vazhdo: përfundo →
          </SavedLink>
        </div>
      )}
      <div className="flex min-h-0 flex-1">
        {canEdit && mode === "design" && !hardware && <FurnitureLibrary configuratorHref={configuratorHref} />}
        <div className="flex min-w-0 flex-1 flex-col">
        {hardware && loaded && <HardwareHeader onlyPicked={onlyPicked} setOnlyPicked={setOnlyPicked} onClose={() => setHardware(false)} />}
        <div
          className="relative min-h-0 flex-1 overflow-hidden"
          onDragOver={(e) => {
            if (!selectIsPlacing(useLayoutEditor.getState())) return;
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
          {loaded && <LayoutViewer3D commandsRef={camera} projectorRef={projector} captureRef={capture} onScreenshot={commands.screenshot} />}
          <Overlay unreadable={unreadable} wallLabels={wallLabels} />
          {mode !== "walkthrough" && (
            <ZoomControls onZoomOut={() => camera.current?.zoom(1 / ZOOM_FACTOR)} onZoomIn={() => camera.current?.zoom(ZOOM_FACTOR)} onFit={commands.fitRoom} />
          )}
          {loaded && mode === "design" && !hardware && <MaterialSelectionBar />}
          {hardware && pricing && <HardwareSummary pricing={pricing} />}
          {loaded && !hardware && mode !== "walkthrough" && (
            <CameraPresets onAngle={commands.show3D} onSavePhoto={canEdit ? () => void savePhoto() : null} saving={savingPhoto} />
          )}
          {mode === "walkthrough" && <WalkOverlay onExit={() => useViewer.getState().exitWalkthrough()} onScreenshot={commands.screenshot} />}
          {layoutSettings && canEdit && mode === "design" && <LayoutSettingsPanel onClose={() => setLayoutSettings(false)} />}
          <SceneSettingsPanel />
        </div>
        </div>
        {loaded && mode === "design" && !hardware && <LayoutSidePanel />}
        {loaded && hardware && pricing && offerHref && <HardwareAside onlyPicked={onlyPicked} offerHref={canQuote ? offerHref : undefined} />}
      </div>
    </div>
  );
}
