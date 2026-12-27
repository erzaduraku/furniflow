"use client";

import { Grid } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import {
  AlertCircle,
  BrickWall,
  Box,
  Eye,
  Hand,
  Maximize,
  Minimize,
  PanelTop,
  Rotate3d,
  RotateCcw,
  Ruler,
  Scan,
  Square,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from "lucide-react";
import { Object3D } from "three";
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

import { useRoomEditor } from "../../store/editor-store";
import { roomBox, type Box3 } from "../../three/camera";
import { roomDimensions } from "../../three/dimensions";
import { buildRoomModel } from "../../three/room-model";
import type { Vec3 } from "../../three/units";
import type { SelectionItem } from "../../types";
import { CameraRig, type CameraCommands, type NavigationMode, type Projection } from "./camera-rig";
import { DimensionLabels } from "./dimension-labels";
import { RoomScene, type SceneVisibility, type SelectHandler } from "./room-scene";
import { SceneResourcesProvider } from "./scene-resources";
import { SelectionInfo } from "./selection-info";

const ZOOM_FACTOR = 1.25;

/** Soft sky light plus one shadow-casting sun aimed at the room centre; the shadow area follows the room size. */
export function RoomLights({ box }: { box: Box3 }) {
  const center: Vec3 = [(box.min[0] + box.max[0]) / 2, 0, (box.min[2] + box.max[2]) / 2];
  const extent = Math.max(box.max[0] - box.min[0], box.max[2] - box.min[2], box.max[1]) * 0.75 + 1;
  const [target] = useState(() => new Object3D());
  return (
    <>
      <hemisphereLight args={["#ffffff", "#cbd5e1", 1.1]} />
      <primitive object={target} position={center} />
      <directionalLight
        target={target}
        position={[center[0] + extent, extent * 2, center[2] + extent * 0.8]}
        intensity={1.4}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-camera-left={-extent}
        shadow-camera-right={extent}
        shadow-camera-top={extent}
        shadow-camera-bottom={-extent}
        shadow-camera-far={extent * 6}
      />
    </>
  );
}

function ToolButton({ icon: Icon, label, onClick, pressed }: { icon: LucideIcon; label: string; onClick: () => void; pressed?: boolean }) {
  return (
    <Button type="button" size="icon-sm" variant={pressed ? "secondary" : "ghost"} aria-label={label} aria-pressed={pressed} title={label} onClick={onClick}>
      <Icon aria-hidden />
    </Button>
  );
}

/** WebGL can be unavailable (old drivers, disabled hardware acceleration): show a message instead of crashing. */
class WebGLBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error.message : "Gabim i panjohur" };
  }
  render() {
    if (this.state.error) {
      return (
        <div role="alert" className="flex h-full items-center justify-center p-6 text-center text-sm text-destructive">
          Pamja 3D nuk u hap. Kontrollo që përshpejtimi i harduerit (WebGL) të jetë i aktivizuar në shfletues.
        </div>
      );
    }
    return this.props.children;
  }
}

function RoomProblems({ title, issues }: { title: string; issues: { key: string; message: string }[] }) {
  return (
    <div role="alert" className="pointer-events-auto max-w-sm rounded-md border border-destructive/30 bg-background/95 p-3 text-xs shadow-md">
      <p className="mb-1 flex items-center gap-1.5 font-medium text-destructive">
        <AlertCircle className="size-3.5" aria-hidden /> {title}
      </p>
      <ul className="max-h-40 list-disc space-y-0.5 overflow-auto pl-4 text-muted-foreground">
        {issues.map((i) => (
          <li key={i.key}>{i.message}</li>
        ))}
      </ul>
    </div>
  );
}

/**
 * 3D view of the room being edited. It reads the same document as the 2D editor from the editor store and
 * regenerates the 3D model from it, so every 2D change appears here and nothing is stored twice.
 */
export default function RoomViewer3D() {
  const doc = useRoomEditor((s) => s.doc);
  const selection = useRoomEditor((s) => s.selection);
  const setSelection = useRoomEditor((s) => s.setSelection);

  const result = useMemo(() => buildRoomModel(doc), [doc]);
  const model = result.ok ? result.model : null;
  // Only a change of the outer box (not every edit) gives the camera new limits.
  const boxKey = model ? JSON.stringify(roomBox(model)) : "";
  const box = useMemo(() => (boxKey ? (JSON.parse(boxKey) as Box3) : null), [boxKey]);

  const [projection, setProjection] = useState<Projection>("perspective");
  const [mode, setMode] = useState<NavigationMode>("orbit");
  const [visibility, setVisibility] = useState<SceneVisibility>({ ceiling: false, walls: true, hiddenWallIds: [] });
  const [showDimensions, setShowDimensions] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const commands = useRef<CameraCommands>(null);

  const selected: SelectionItem | null = selection.length === 1 ? selection[0] : null;
  const dimensions = useMemo(
    () => (model && showDimensions ? roomDimensions(model, selected?.kind === "obstacle" ? selected.id : null) : []),
    [model, showDimensions, selected],
  );

  const onSelect = useCallback<SelectHandler>((item) => setSelection(item ? [item] : []), [setSelection]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === container.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void container.current?.requestFullscreen?.();
  };

  const hiddenCount = visibility.hiddenWallIds.length;

  return (
    <div ref={container} className="relative flex h-full min-h-0 flex-col bg-slate-100 dark:bg-slate-900">
      <div role="toolbar" aria-label="Pamja 3D" className="flex flex-wrap items-center gap-0.5 border-b bg-background px-2 py-1">
        <ToolButton icon={Rotate3d} label="Rrotullo (tërhiq me butonin e majtë)" pressed={mode === "orbit"} onClick={() => setMode("orbit")} />
        <ToolButton icon={Hand} label="Zhvendos (tërhiq me butonin e majtë)" pressed={mode === "pan"} onClick={() => setMode("pan")} />
        <Separator orientation="vertical" className="mx-1 h-5" />
        <ToolButton icon={ZoomOut} label="Zvogëlo" onClick={() => commands.current?.zoom(1 / ZOOM_FACTOR)} />
        <ToolButton icon={ZoomIn} label="Zmadho" onClick={() => commands.current?.zoom(ZOOM_FACTOR)} />
        <ToolButton icon={RotateCcw} label="Rivendos kamerën" onClick={() => commands.current?.reset()} />
        <ToolButton icon={Scan} label="Përshtat dhomën në ekran" onClick={() => commands.current?.fit()} />
        <Separator orientation="vertical" className="mx-1 h-5" />
        <ToolButton icon={Box} label="Pamje perspektive" pressed={projection === "perspective"} onClick={() => setProjection("perspective")} />
        <ToolButton icon={Square} label="Pamje ortografike" pressed={projection === "orthographic"} onClick={() => setProjection("orthographic")} />
        <Separator orientation="vertical" className="mx-1 h-5" />
        <ToolButton icon={PanelTop} label="Shfaq tavanin" pressed={visibility.ceiling} onClick={() => setVisibility((v) => ({ ...v, ceiling: !v.ceiling }))} />
        <ToolButton icon={BrickWall} label="Shfaq muret" pressed={visibility.walls} onClick={() => setVisibility((v) => ({ ...v, walls: !v.walls }))} />
        <ToolButton icon={Ruler} label="Shfaq masat" pressed={showDimensions} onClick={() => setShowDimensions((v) => !v)} />
        {hiddenCount > 0 && (
          <Button type="button" size="sm" variant="ghost" onClick={() => setVisibility((v) => ({ ...v, hiddenWallIds: [] }))}>
            <Eye aria-hidden /> Shfaq {hiddenCount} {hiddenCount === 1 ? "mur të fshehur" : "mure të fshehura"}
          </Button>
        )}
        <div className="ml-auto">
          <ToolButton icon={fullscreen ? Minimize : Maximize} label={fullscreen ? "Dil nga ekrani i plotë" : "Ekran i plotë"} onClick={toggleFullscreen} />
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        {model && box ? (
          <WebGLBoundary>
            <Canvas shadows dpr={[1, 2]} onPointerMissed={(e) => e.button === 0 && setSelection([])} className="touch-none">
              <SceneResourcesProvider>
                <color attach="background" args={["#eef2f6"]} />
                <RoomLights box={box} />
                <Grid
                  position={[0, -0.002, 0]}
                  args={[10, 10]}
                  cellSize={0.1}
                  sectionSize={1}
                  cellColor="#cbd5e1"
                  sectionColor="#94a3b8"
                  fadeDistance={60}
                  infiniteGrid
                />
                <RoomScene model={model} visibility={visibility} selected={selected} onSelect={onSelect} />
                {showDimensions && <DimensionLabels dimensions={dimensions} />}
                <CameraRig box={box} roomId={model.id} projection={projection} mode={mode} commandsRef={commands} />
              </SceneResourcesProvider>
            </Canvas>
          </WebGLBoundary>
        ) : null}

        <div className="pointer-events-none absolute top-2 right-2 z-30 flex flex-col items-end gap-2">
          {model && (
            <SelectionInfo
              model={model}
              item={selected}
              onHideWall={(id) => {
                setVisibility((v) => ({ ...v, hiddenWallIds: [...v.hiddenWallIds, id] }));
                setSelection([]);
              }}
            />
          )}
        </div>
        <div className="pointer-events-none absolute bottom-2 left-2 z-30">
          {!result.ok && <RoomProblems title="Dhoma 3D nuk u krijua" issues={result.errors} />}
          {model && model.warnings.length > 0 && <RoomProblems title="Disa elemente nuk shfaqen ose mund të jenë gabim" issues={model.warnings} />}
        </div>
      </div>
    </div>
  );
}
