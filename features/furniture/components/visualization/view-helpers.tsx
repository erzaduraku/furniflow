"use client";

import { Html } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { memo, useEffect, useImperativeHandle, useRef, type Ref, type RefObject } from "react";
import { OrthographicCamera } from "three";

import type { CameraCommands } from "@/features/rooms/components/viewer3d/camera-rig";
import type { RoomModel } from "@/features/rooms/three/room-model";
import { worldToMm } from "@/features/rooms/three/units";

import { cabinetExtents } from "../../layout/placement";
import { cabinetWorldPoint } from "../../layout/scene";
import type { PlacedCabinet } from "../../layout/types";
import { captureCanvas } from "../../visualization/screenshot";
import { ORTHO_DIRECTIONS, wallsFacingCamera } from "../../visualization/views";
import { useViewer } from "../../visualization/viewer-store";

/** Applies orthographic presets and requested (saved) views to the orbit camera. */
export function ViewSync({ commandsRef }: { commandsRef: RefObject<CameraCommands | null> }) {
  const orthoView = useViewer((s) => s.orthoView);
  const pending = useViewer((s) => s.pendingView);
  const cameraId = useThree((s) => s.camera.uuid);
  const get = useThree((s) => s.get);

  useEffect(() => {
    if (orthoView) commandsRef.current?.look?.(ORTHO_DIRECTIONS[orthoView]);
  }, [orthoView, cameraId, commandsRef]);

  useEffect(() => {
    if (!pending) return;
    // A view saved with the other projection waits until the camera has switched.
    const ortho = get().camera instanceof OrthographicCamera;
    const wanted = useViewer.getState().projection === "orthographic";
    if (ortho !== wanted) return;
    commandsRef.current?.setView?.(pending);
    if (pending.fov) useViewer.getState().setFov(pending.fov);
    useViewer.getState().requestView(null);
  }, [pending, cameraId, commandsRef, get]);

  return null;
}

/**
 * Watches the camera (a few times per second) for the automatic "dollhouse" walls and for hiding the ceiling when the
 * camera is above it. Reports only changes, so React re-renders only when the visible set changes.
 */
export function CameraAwareVisibility({ model, onChange }: { model: RoomModel; onChange: (v: { autoHidden: string[]; aboveCeiling: boolean }) => void }) {
  const last = useRef("");
  const frame = useRef(0);
  useFrame(({ camera }) => {
    if (frame.current++ % 8 !== 0) return;
    const p = camera.position;
    const autoHidden = wallsFacingCamera(model, { x: worldToMm(p.x), y: worldToMm(p.z) });
    const aboveCeiling = worldToMm(p.y) > model.ceilingHeightMm - 10;
    const key = `${autoHidden.join(",")}|${aboveCeiling}`;
    if (key === last.current) return;
    last.current = key;
    onChange({ autoHidden, aboveCeiling });
  });
  return null;
}

/** Name tags above the cabinets (HTML, so they stay readable at any distance). */
export const FurnitureLabels = memo(function FurnitureLabels({ cabinets }: { cabinets: PlacedCabinet[] }) {
  return (
    <group name="labels">
      {cabinets.map((c) => {
        const e = cabinetExtents(c.config);
        return (
          <Html key={c.id} position={cabinetWorldPoint(c, e.width / 2, e.height + 60, e.depth / 2)} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
            <span className="rounded bg-background/90 px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-foreground shadow-sm">{c.name}</span>
          </Html>
        );
      })}
    </group>
  );
});

export type CaptureHandle = { capture: () => Promise<Blob> };

/** Exposes a high-resolution capture of the current scene and camera to the HTML around the canvas. */
export function ScreenshotBridge({ captureRef }: { captureRef: Ref<CaptureHandle | null> }) {
  const get = useThree((s) => s.get);
  useImperativeHandle(
    captureRef,
    () => ({
      capture: () => {
        const { gl, scene, camera, size } = get();
        return captureCanvas({
          canvas: gl.domElement,
          size,
          getPixelRatio: () => gl.getPixelRatio(),
          setPixelRatio: (r) => gl.setPixelRatio(r),
          setSize: (w, h, style) => gl.setSize(w, h, style),
          render: () => gl.render(scene, camera),
        });
      },
    }),
    [get],
  );
  return null;
}
