"use client";

import dynamic from "next/dynamic";
import { useRef } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import type { FloorProjector } from "@/features/furniture/components/layout-editor/layout-viewer-3d";
import type { CaptureHandle } from "@/features/furniture/components/visualization/view-helpers";
import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import type { CameraCommands } from "@/features/rooms/components/viewer3d/camera-rig";
import { wallLetter, wallsByName } from "@/lib/kitchen/room-shapes";

import { ADJUST_LABELS, TOOL_LABELS as L } from "../labels";
import { useSketchupExport } from "./sketchup-export";

const Viewer = dynamic(() => import("@/features/furniture/components/layout-editor/layout-viewer-3d"), { ssr: false, loading: () => <Skeleton className="h-full" /> });
const Direct3d = dynamic(() => import("./direct-3d").then((m) => m.Direct3d), { ssr: false });

/** Slightly from above, so the worktop can be seen. */
const LOOK_DOWN = 0.18;

/** The professional editor's 3D scene: to look at only, or with `selected` also to work in; and its download for SketchUp. */
export function Layout3d({ selected }: { selected?: readonly string[] }) {
  const camera = useRef<CameraCommands | null>(null);
  const projector = useRef<FloorProjector | null>(null);
  const capture = useRef<CaptureHandle | null>(null);
  const room = useLayoutEditor((s) => s.room);
  const sketchup = useSketchupExport();
  // The camera stands in front of the wall; the walls between it and the kitchen are hidden by the viewer.
  const turnTo = (wallId: string) => {
    const n = room?.frames.find((f) => f.wall.id === wallId)?.n;
    if (n) camera.current?.look?.([n.x, LOOK_DOWN, n.y]);
  };
  return (
    <div className="space-y-2.5">
      <div className="relative h-[clamp(360px,60vh,560px)] overflow-hidden rounded-lg border">
        <Viewer commandsRef={camera} projectorRef={projector} captureRef={capture} onScreenshot={() => undefined} highlightIds={selected}>
          {selected && <Direct3d selected={selected} />}
          {sketchup.scene}
        </Viewer>
        {selected && room && (
          <div className="absolute top-2 left-2 flex flex-wrap gap-1.5">
            {wallsByName(room.doc.walls).map((w) => {
              const letter = wallLetter(room.doc.walls, w.id);
              return (
                <button key={w.id} type="button" title={L.turnTo(letter)} onClick={() => turnTo(w.id)} className="min-h-11 rounded-lg border border-line-strong bg-card/90 px-3 text-sm font-medium hover:border-primary">
                  {ADJUST_LABELS.wall(letter)}
                </button>
              );
            })}
          </div>
        )}
      </div>
      {sketchup.bar}
    </div>
  );
}
