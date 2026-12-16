"use client";

import { PerspectiveCamera } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ComponentRef } from "react";

import type { RoomModel } from "@/features/rooms/three/room-model";
import { mmToWorld } from "@/features/rooms/three/units";

import { boxCenter, cabinetBox } from "../../layout/placement";
import type { LayoutDocument } from "../../layout/types";
import { DEFAULT_BODY, buildWalkWorld, findSpawn, isAllowed } from "../../visualization/walk-collision";
import { NO_INPUT, look, stepWalker, yawTowards, type WalkInput, type WalkerState } from "../../visualization/walker";
import { centroid } from "../../visualization/views";
import { useViewer } from "../../visualization/viewer-store";

/** Movement keys held right now; on-screen (touch) buttons write here too. */
export const walkInput: WalkInput = { ...NO_INPUT };

const KEYS: Record<string, keyof WalkInput> = {
  KeyW: "forward",
  ArrowUp: "forward",
  KeyS: "back",
  ArrowDown: "back",
  KeyA: "left",
  ArrowLeft: "left",
  KeyD: "right",
  ArrowRight: "right",
  ShiftLeft: "fast",
  ShiftRight: "fast",
};

export const WALK_FOV = 70;

/** Last walker per room, so leaving and re-entering the walkthrough continues where the user stood. */
const lastWalker = new Map<string, WalkerState>();

function resetInput() {
  Object.assign(walkInput, NO_INPUT);
}

/**
 * First-person camera: pointer-lock mouse look (drag to look on touch), WASD / arrow keys, smooth movement and
 * collision with walls, door frames, obstacles and furniture. The collision world is rebuilt from the same room model
 * and layout the scene renders. Losing the pointer lock (Esc) ends the walkthrough.
 */
export function WalkthroughController({ model, layout, onScreenshot }: { model: RoomModel; layout: LayoutDocument | null; onScreenshot: () => void }) {
  const eyeHeightMm = useViewer((s) => s.walk.eyeHeightMm);
  const speedMmS = useViewer((s) => s.walk.speedMmS);
  const camera = useRef<ComponentRef<typeof PerspectiveCamera>>(null);
  const gl = useThree((s) => s.gl);
  const body = useMemo(() => ({ ...DEFAULT_BODY, eyeHeightMm }), [eyeHeightMm]);
  const world = useMemo(() => buildWalkWorld(model, layout, body), [model, layout, body]);
  const state = useRef<WalkerState | null>(null);
  const screenshot = useRef(onScreenshot);
  useEffect(() => {
    screenshot.current = onScreenshot;
  }, [onScreenshot]);

  // Start position: where the user last stood (if still free), else a free spot facing the furniture.
  useEffect(() => {
    const previous = lastWalker.get(model.id);
    if (previous && isAllowed(world, previous.position)) {
      state.current = { ...previous, velocity: { x: 0, y: 0 } };
      return;
    }
    const spawn = findSpawn(world, body.radiusMm);
    if (!spawn) {
      useViewer.getState().exitWalkthrough();
      return;
    }
    const cabinets = layout?.cabinets ?? [];
    const focus = cabinets.length ? centroid(cabinets.map((c) => boxCenter(cabinetBox(c)))) : centroid(model.polygon);
    const dir = { x: focus.x - spawn.x, y: focus.y - spawn.y };
    state.current = { position: spawn, velocity: { x: 0, y: 0 }, yaw: Math.hypot(dir.x, dir.y) > 1 ? yawTowards(dir) : 0, pitch: -0.08 };
    // Only on entering (and when the room changes), not when furniture or settings change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model.id]);

  useEffect(() => {
    const canvas = gl.domElement;
    let wasLocked = false;
    let touch: { id: number; x: number; y: number } | null = null;

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.("input, select, textarea")) return;
      const k = KEYS[e.code];
      if (k) {
        walkInput[k] = true;
        e.preventDefault();
      } else if (e.code === "Escape" && !document.pointerLockElement) {
        useViewer.getState().exitWalkthrough();
      } else if (e.code === "KeyP") {
        screenshot.current();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = KEYS[e.code];
      if (k) walkInput[k] = false;
    };
    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement === canvas && state.current) state.current = look(state.current, e.movementX, e.movementY);
    };
    const onClick = () => {
      if (document.pointerLockElement !== canvas) {
        // Older browsers return undefined; newer ones a promise that rejects when the request is refused.
        void Promise.resolve(canvas.requestPointerLock?.()).catch(() => undefined);
      }
    };
    const onLockChange = () => {
      const locked = document.pointerLockElement === canvas;
      useViewer.getState().setPointerLocked(locked);
      if (locked) wasLocked = true;
      else if (wasLocked) {
        resetInput();
        useViewer.getState().exitWalkthrough();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") touch = { id: e.pointerId, x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!touch || e.pointerId !== touch.id || !state.current) return;
      state.current = look(state.current, (e.clientX - touch.x) * 1.5, (e.clientY - touch.y) * 1.5);
      touch = { ...touch, x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (touch?.id === e.pointerId) touch = null;
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", resetInput);
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("pointerlockchange", onLockChange);
    canvas.addEventListener("click", onClick);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", resetInput);
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("pointerlockchange", onLockChange);
      canvas.removeEventListener("click", onClick);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      resetInput();
      useViewer.getState().setPointerLocked(false);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    };
  }, [gl]);

  useFrame((_, dt) => {
    const cam = camera.current;
    const s = state.current;
    if (!cam || !s) return;
    const next = stepWalker(s, walkInput, dt, world, { speedMmS, radiusMm: body.radiusMm });
    state.current = next;
    lastWalker.set(model.id, next);
    cam.position.set(mmToWorld(next.position.x), mmToWorld(eyeHeightMm), mmToWorld(next.position.y));
    cam.rotation.set(next.pitch, next.yaw, 0, "YXZ");
  });

  return <PerspectiveCamera ref={camera} makeDefault fov={WALK_FOV} near={0.05} far={200} />;
}
