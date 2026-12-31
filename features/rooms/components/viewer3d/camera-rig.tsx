"use client";

import { OrbitControls, OrthographicCamera, PerspectiveCamera } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useCallback, useEffect, useImperativeHandle, useRef, type ComponentRef, type Ref } from "react";
import { MOUSE, OrthographicCamera as ThreeOrthographicCamera, Vector3 } from "three";

import { DEFAULT_VIEW_DIRECTION, frameBox, type Box3 } from "../../three/camera";
import type { Vec3 } from "../../three/units";

export type Projection = "perspective" | "orthographic";
export type NavigationMode = "orbit" | "pan";
export type CameraView = { position: Vec3; target: Vec3 };
export type CameraCommands = {
  zoom: (factor: number) => void;
  reset: () => void;
  fit: () => void;
  /** Frames the room from a direction (e.g. front, side or top). */
  look?: (direction: Vec3) => void;
  view?: () => CameraView | null;
  setView?: (view: CameraView) => void;
};

const FOV = 45;
const MIN_ORTHO_FACTOR = 0.2;
const MAX_ORTHO_FACTOR = 30;

const currentDirectionOf = (v: CameraView): Vec3 => {
  const d: Vec3 = [v.position[0] - v.target[0], v.position[1] - v.target[1], v.position[2] - v.target[2]];
  return Math.hypot(...d) > 1e-9 ? d : DEFAULT_VIEW_DIRECTION;
};

export function CameraRig({
  box,
  roomId,
  mode,
  commandsRef,
  projection,
  fov = FOV,
  initialView = null,
}: {
  box: Box3;
  roomId: string;
  projection: Projection;
  mode: NavigationMode;
  commandsRef: Ref<CameraCommands>;
  fov?: number;
  /** Camera to restore instead of framing the room when the rig mounts (e.g. after a walkthrough). */
  initialView?: CameraView | null;
}) {
  // The camera is read through `get()` inside handlers: Three.js objects are mutated imperatively.
  const get = useThree((s) => s.get);
  const cameraId = useThree((s) => s.camera.uuid);
  const size = useThree((s) => s.size);
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const direction = useRef<Vec3>(DEFAULT_VIEW_DIRECTION);
  const frame = frameBox(box, fov, size.width, size.height);

  const applyFrame = useCallback(
    (dir: Vec3) => {
      const c = controls.current;
      if (!c) return;
      const { camera, size: viewport, invalidate } = get();
      const f = frameBox(box, fov, viewport.width, viewport.height, dir);
      camera.position.set(...f.position);
      camera.near = camera instanceof ThreeOrthographicCamera ? 0.01 : f.near;
      camera.far = f.far;
      if (camera instanceof ThreeOrthographicCamera) camera.zoom = f.orthoZoom;
      camera.updateProjectionMatrix();
      c.target.set(...f.target);
      c.update();
      invalidate();
    },
    [box, get, fov],
  );

  const setView = useCallback(
    (v: CameraView) => {
      const c = controls.current;
      if (!c) return;
      const { camera, invalidate } = get();
      camera.position.set(...v.position);
      c.target.set(...v.target);
      c.update();
      direction.current = currentDirectionOf(v);
      invalidate();
    },
    [get],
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
      look: (dir) => {
        direction.current = dir;
        applyFrame(dir);
      },
      view: () => {
        const c = controls.current;
        if (!c) return null;
        const p = get().camera.position;
        return { position: [p.x, p.y, p.z], target: [c.target.x, c.target.y, c.target.z] };
      },
      setView,
    }),
    [applyFrame, currentDirection, setView, get, frame.maxDistance, frame.minDistance, frame.orthoZoom],
  );

  // The browser would start its own scrolling with the middle button.
  useEffect(() => {
    const canvas = get().gl.domElement;
    const onDown = (e: MouseEvent) => e.button === 1 && e.preventDefault();
    canvas.addEventListener("mousedown", onDown);
    return () => canvas.removeEventListener("mousedown", onDown);
  }, [get]);

  // Frame the room when it loads and when the camera changes (projection switch), keeping the viewing
  // direction. Later edits do not move the camera; use "Fit" for that.
  const framedFor = useRef<string | null>(null);
  useEffect(() => {
    const key = `${roomId}:${cameraId}`;
    if (framedFor.current === key) return;
    const first = framedFor.current === null;
    framedFor.current = key;
    if (first && initialView) setView(initialView);
    else applyFrame(direction.current);
  }, [roomId, cameraId, applyFrame, setView, initialView]);

  return (
    <>
      {projection === "perspective" ? (
        <PerspectiveCamera makeDefault fov={fov} near={frame.near} far={frame.far} />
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
        zoomToCursor
        // The middle button orbits, and pans with Shift (built into the controls); the wheel zooms.
        mouseButtons={{ LEFT: mode === "orbit" ? MOUSE.ROTATE : MOUSE.PAN, MIDDLE: MOUSE.ROTATE, RIGHT: mode === "orbit" ? MOUSE.PAN : MOUSE.ROTATE }}
        onEnd={() => {
          direction.current = currentDirection();
        }}
      />
    </>
  );
}
