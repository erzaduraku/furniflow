"use client";

import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import { Object3D } from "three";

import type { Box3 } from "@/features/rooms/three/camera";
import type { RoomModel } from "@/features/rooms/three/room-model";
import type { Vec3 } from "@/features/rooms/three/units";

import { lampPositions, windowLights } from "../../visualization/views";
import { useViewer } from "../../visualization/viewer-store";

function Spot({ position, target, intensity, angle, distance, color }: { position: Vec3; target: Vec3; intensity: number; angle: number; distance: number; color: string }) {
  const [t] = useState(() => new Object3D());
  return (
    <>
      <primitive object={t} position={target} />
      <spotLight target={t} position={position} intensity={intensity} angle={angle} penumbra={0.8} distance={distance} decay={1.5} color={color} />
    </>
  );
}

/**
 * Configurable lighting: sky/ambient fill, one shadow-casting sun, a locally generated studio environment for
 * reflections (no downloads), optional ceiling lamps (point or spot), daylight through windows and contact shadows.
 * Only the sun casts shadows, to keep the frame cost low.
 */
export function SceneLights({ model, box }: { model: RoomModel; box: Box3 }) {
  const l = useViewer((s) => s.lighting);
  // The renderer is changed imperatively, read through `get()` (as the camera rig does).
  const get = useThree((s) => s.get);
  const [sunTarget] = useState(() => new Object3D());

  useEffect(() => {
    const { gl, invalidate } = get();
    gl.toneMappingExposure = l.exposure;
    invalidate();
  }, [get, l.exposure]);

  const center: Vec3 = [(box.min[0] + box.max[0]) / 2, 0, (box.min[2] + box.max[2]) / 2];
  const extent = Math.max(box.max[0] - box.min[0], box.max[2] - box.min[2], box.max[1]) * 0.75 + 1;
  const lamps = useMemo(() => lampPositions(model), [model]);
  const windows = useMemo(() => windowLights(model), [model]);
  const ceiling = model.ceilingHeightMm / 1000;

  return (
    <>
      <hemisphereLight args={["#ffffff", "#d6cfc4", l.ambient]} />
      <primitive object={sunTarget} position={center} />
      <directionalLight
        target={sunTarget}
        position={[center[0] + extent, extent * 2, center[2] + extent * 0.8]}
        intensity={l.sun}
        color="#fff6e8"
        castShadow={l.shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-extent}
        shadow-camera-right={extent}
        shadow-camera-top={extent}
        shadow-camera-bottom={-extent}
        shadow-camera-far={extent * 6}
      />
      {l.environment && (
        <Environment resolution={128} frames={1} environmentIntensity={0.6}>
          <Lightformer form="rect" intensity={2} position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} />
          <Lightformer form="rect" intensity={1} position={[-5, 2, 0]} rotation-y={Math.PI / 2} scale={[10, 4, 1]} />
          <Lightformer form="rect" intensity={1} position={[5, 2, 0]} rotation-y={-Math.PI / 2} scale={[10, 4, 1]} />
          <Lightformer form="rect" intensity={0.5} color="#d6cfc4" position={[0, -3, 0]} rotation-x={-Math.PI / 2} scale={[10, 10, 1]} />
        </Environment>
      )}
      {l.lamps === "point" &&
        lamps.map((p, i) => <pointLight key={i} position={p} intensity={l.lampIntensity * 3} distance={ceiling * 3} decay={1.5} color="#ffe9c7" />)}
      {l.lamps === "spot" &&
        lamps.map((p, i) => (
          <Spot key={i} position={p} target={[p[0], 0, p[2]]} intensity={l.lampIntensity * 8} angle={0.9} distance={ceiling * 2.5} color="#ffe9c7" />
        ))}
      {l.daylight &&
        windows.map((w, i) => <Spot key={i} position={w.position} target={w.target} intensity={4} angle={0.7} distance={8} color="#eef6ff" />)}
      {l.contactShadows && (
        <ContactShadows position={[center[0], 0.002, center[2]]} scale={extent * 2.2} resolution={512} blur={2.2} opacity={0.45} far={1.2} frames={Infinity} />
      )}
    </>
  );
}
