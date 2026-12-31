"use client";

import dynamic from "next/dynamic";
import { useRef } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import type { FloorProjector } from "@/features/furniture/components/layout-editor/layout-viewer-3d";
import type { CaptureHandle } from "@/features/furniture/components/visualization/view-helpers";
import type { CameraCommands } from "@/features/rooms/components/viewer3d/camera-rig";

import { useSketchupExport } from "./sketchup-export";

const Viewer = dynamic(() => import("@/features/furniture/components/layout-editor/layout-viewer-3d"), { ssr: false, loading: () => <Skeleton className="h-full" /> });

/** The professional editor's 3D scene, to look at only, and its download for SketchUp. */
export function Layout3d() {
  const camera = useRef<CameraCommands | null>(null);
  const projector = useRef<FloorProjector | null>(null);
  const capture = useRef<CaptureHandle | null>(null);
  const sketchup = useSketchupExport();
  return (
    <div className="space-y-2.5">
      <div className="h-[clamp(360px,60vh,560px)] overflow-hidden rounded-lg border">
        <Viewer commandsRef={camera} projectorRef={projector} captureRef={capture} onScreenshot={() => undefined}>
          {sketchup.scene}
        </Viewer>
      </div>
      {sketchup.bar}
    </div>
  );
}
