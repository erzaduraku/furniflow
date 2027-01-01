import { create } from "zustand";

import type { LayoutDocument } from "@/features/furniture/layout/types";
import type { Drag, Landing, Outcome, Plan } from "@/lib/kitchen/direct";

/** State of the direct tools in step "Rregullo". Nothing here is saved; the kitchen itself is in the layout store. */

export type Tool = "select" | "add" | "measure" | "paint";
/** With "Shto" open the cabinets that are there can still be picked and dragged. */
export const canPick = (tool: Tool) => tool === "select" || tool === "add";
/** What a click with the paint tool does: this front, every front of the same finish, or take the finish over. */
export type PaintMode = "one" | "same" | "pick";
export type ScreenPoint = { x: number; y: number };

export type Gesture = {
  drag: Drag;
  /** The kitchen before the gesture. */
  base: LayoutDocument;
  deltaMm: number;
  plan: Plan;
  outcome: Outcome;
  landing: Landing | null;
  pointer: ScreenPoint;
  /** Digits typed for an exact size. */
  typed: string;
  /** Let go: a typed number still replaces the result. */
  released: boolean;
  /** The kitchen this gesture left in the store; null when nothing changed. */
  applied: LayoutDocument | null;
};

/** A card of the library on its way to the wall. */
export type Carried = { name: string; pointer: ScreenPoint; /** Why it cannot go where it is now. */ refused: string | null; /** Over a wall drawing. */ over: boolean };

type ToolsState = {
  tool: Tool;
  /** Null until the user picks something: the step then opens with a cabinet of the first wall. */
  selected: string[] | null;
  /** Every click adds to the selection, for screens without a Shift key. */
  adding: boolean;
  paint: { materialId: string | null; mode: PaintMode };
  gesture: Gesture | null;
  carried: Carried | null;
  message: { text: string; tone: "refused" | "info" } | null;
};

const INITIAL: ToolsState = { tool: "select", selected: null, adding: false, paint: { materialId: null, mode: "one" }, gesture: null, carried: null, message: null };

export const useTools = create<ToolsState>()(() => INITIAL);

export const resetTools = () => useTools.setState(INITIAL);
