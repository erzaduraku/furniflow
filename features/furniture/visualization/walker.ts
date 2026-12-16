import type { Point } from "@/features/rooms/types";

import { moveWalker, type WalkWorld } from "./walk-collision";

/*
 * First-person walker, plan millimetres. Yaw follows Three.js (rotation about +Y, 0 = looking towards −Z = plan −y);
 * forward in plan is (−sin yaw, −cos yaw) and right is (cos yaw, −sin yaw). Velocity eases towards the input so
 * movement starts and stops smoothly.
 */

export type WalkInput = { forward: boolean; back: boolean; left: boolean; right: boolean; fast: boolean };
export type WalkerState = { position: Point; velocity: Point; yaw: number; pitch: number };
export type WalkSettings = { speedMmS: number; radiusMm: number };

export const NO_INPUT: WalkInput = { forward: false, back: false, left: false, right: false, fast: false };
export const MAX_PITCH = Math.PI / 2 - 0.05;
const ACCELERATION = 10;
const FAST_FACTOR = 1.8;
/** Long frames (tab switch) must not turn into one huge step. */
const MAX_DT = 0.1;

export const forwardOf = (yaw: number): Point => ({ x: -Math.sin(yaw), y: -Math.cos(yaw) });
export const rightOf = (yaw: number): Point => ({ x: Math.cos(yaw), y: -Math.sin(yaw) });
/** Yaw that looks along a plan direction. */
export const yawTowards = (d: Point) => Math.atan2(-d.x, -d.y);

export function look(state: WalkerState, dxPx: number, dyPx: number, sensitivity = 0.0022): WalkerState {
  return {
    ...state,
    yaw: state.yaw - dxPx * sensitivity,
    pitch: Math.min(MAX_PITCH, Math.max(-MAX_PITCH, state.pitch - dyPx * sensitivity)),
  };
}

export function stepWalker(state: WalkerState, input: WalkInput, dtSec: number, world: WalkWorld, settings: WalkSettings): WalkerState {
  const dt = Math.min(Math.max(dtSec, 0), MAX_DT);
  const f = forwardOf(state.yaw);
  const r = rightOf(state.yaw);
  const ax = (input.forward ? 1 : 0) - (input.back ? 1 : 0);
  const ay = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let wish = { x: f.x * ax + r.x * ay, y: f.y * ax + r.y * ay };
  const len = Math.hypot(wish.x, wish.y);
  const speed = settings.speedMmS * (input.fast ? FAST_FACTOR : 1);
  wish = len > 0 ? { x: (wish.x / len) * speed, y: (wish.y / len) * speed } : { x: 0, y: 0 };

  const k = Math.min(1, dt * ACCELERATION);
  let velocity = { x: state.velocity.x + (wish.x - state.velocity.x) * k, y: state.velocity.y + (wish.y - state.velocity.y) * k };
  if (Math.hypot(velocity.x, velocity.y) < 1) velocity = { x: 0, y: 0 };

  const target = { x: velocity.x * dt, y: velocity.y * dt };
  const position = moveWalker(world, state.position, target, settings.radiusMm);
  // Blocked direction: drop the velocity that went into the obstacle so it does not build up against it.
  if (dt > 0) velocity = { x: Math.abs(position.x - state.position.x - target.x) > 1 ? (position.x - state.position.x) / dt : velocity.x, y: Math.abs(position.y - state.position.y - target.y) > 1 ? (position.y - state.position.y) / dt : velocity.y };
  return { ...state, position, velocity };
}
