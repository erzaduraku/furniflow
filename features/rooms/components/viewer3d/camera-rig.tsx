"use client";

import { OrbitControls, OrthographicCamera, PerspectiveCamera } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useCallback, useEffect, useImperativeHandle, useRef, type ComponentRef, type Ref } from "react";
import { MOUSE, OrthographicCamera as ThreeOrthographicCamera, Vector3 } from "three";

import { DEFAULT_VIEW_DIRECTION, frameBox, type Box3 } from "../../three/camera";
import type { Vec3 } from "../../three/units";

export type Projection = "perspective" | "orthographic";
export type NavigationMode = "orbit" | "pan";
export type CameraCommands = { zoom: (factor: number) => void; reset: () => void; fit: () => void };

const FOV = 45;
const MIN_ORTHO_FACTOR = 0.2;
const MAX_ORTHO_FACTOR = 30;

export function CameraRig({
  box,
  roomId,
  mode,
  commandsRef,
  projection,
}: {
  box: Box3;
  roomId: string;
  projection: Projection;
  mode: NavigationMode;
  commandsRef: Ref<CameraCommands>;
}) {
  // The camera is read through `get()` inside handlers: Three.js objects are mutated imperatively.
  const get = useThree((s) => s.get);
  const cameraId = useThree((s) => s.camera.uuid);
  const size = useThree((s) => s.size);
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const direction = useRef<Vec3>(DEFAULT_VIEW_DIRECTION);
  const frame = frameBox(box, FOV, size.width, size.height);

  const applyFrame = useCallback(
    (dir: Vec3) => {
      const c = controls.current;
      if (!c) return;
      const { camera, size: viewport, invalidate } = get();
      const f = frameBox(box, FOV, viewport.width, viewport.height, dir);
      camera.position.set(...f.position);
      camera.near = camera instanceof ThreeOrthographicCamera ? 0.01 : f.near;
      camera.far = f.far;
      if (camera instanceof ThreeOrthographicCamera) camera.zoom = f.orthoZoom;
      camera.updateProjectionMatrix();
      c.target.set(...f.target);
      c.update();
      invalidate();
    },
    [box, get],
  );

  const currentDirection = useCallback((): Vec3 => {
    const c = controls.current;
    if (!c) return direction.current;
    const d = new Vector3().subVectors(get().camera.position, c.target);
    return d.lengthSq() > 1e-9 ? [d.x, d.y, d.z] : direction.current;
  }, [get]);

  useImperativeHandle(
    commandsRef,
    () => ({
      zoom: (factor) => {
        const c = controls.current;
        if (!c) return;
        const { camera, invalidate } = get();
        if (camera instanceof ThreeOrthographicCamera) {
          camera.zoom = Math.min(Math.max(camera.zoom * factor, frame.orthoZoom * MIN_ORTHO_FACTOR), frame.orthoZoom * MAX_ORTHO_FACTOR);
          camera.updateProjectionMatrix();
        } else {
          const offset = new Vector3().subVectors(camera.position, c.target);
          const distance = Math.min(Math.max(offset.length() / factor, frame.minDistance), frame.maxDistance);
          camera.position.copy(c.target).add(offset.setLength(distance));
        }
        c.update();
        invalidate();
      },
      reset: () => applyFrame(DEFAULT_VIEW_DIRECTION),
      fit: () => applyFrame(currentDirection()),
    }),
    [applyFrame, currentDirection, get, frame.maxDistance, frame.minDistance, frame.orthoZoom],
  );

  // Frame the room when it loads and when the camera changes (projection switch), keeping the viewing
  // direction. Later edits do not move the camera; use "Fit" for that.
  const framedFor = useRef<string | null>(null);
  useEffect(() => {
    const key = `${roomId}:${cameraId}`;
    if (framedFor.current === key) return;
    framedFor.current = key;
    applyFrame(direction.current);
  }, [roomId, cameraId, applyFrame]);

  return (
    <>
      {projection === "perspective" ? (
        <PerspectiveCamera makeDefault fov={FOV} near={frame.near} far={frame.far} />
      ) : (
        <OrthographicCamera makeDefault near={0.01} far={frame.far} />
      )}
      <OrbitControls
        ref={controls}
        makeDefault
        enableDamping
        dampingFactor={0.12}
        minDistance={frame.minDistance}
        maxDistance={frame.maxDistance}
        minZoom={frame.orthoZoom * MIN_ORTHO_FACTOR}
        maxZoom={frame.orthoZoom * MAX_ORTHO_FACTOR}
        maxPolarAngle={Math.PI / 2 - 0.02}
        screenSpacePanning
        mouseButtons={{ LEFT: mode === "orbit" ? MOUSE.ROTATE : MOUSE.PAN, MIDDLE: MOUSE.DOLLY, RIGHT: mode === "orbit" ? MOUSE.PAN : MOUSE.ROTATE }}
        onEnd={() => {
          direction.current = currentDirection();
        }}
      />
    </>
  );
}
