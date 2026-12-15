import type { ObstacleType } from "../../types";

// Canvas colors (Konva draws on a 2D context, so plain CSS colors rather than theme variables).
export const COLORS = {
  background: "#f8fafc",
  gridMinor: "#e5e7eb",
  gridMajor: "#cbd5e1",
  floor: "#ffffff",
  wall: "#475569",
  wallSelected: "#2563eb",
  invalid: "#dc2626",
  selection: "#2563eb",
  door: "#0f172a",
  window: "#0284c7",
  dimension: "#64748b",
  text: "#1e293b",
  draft: "#2563eb",
};

export const OBSTACLE_COLORS: Record<ObstacleType, string> = {
  column: "#64748b",
  beam: "#78716c",
  pipe: "#475569",
  radiator: "#ea580c",
  socket: "#ca8a04",
  switch: "#a16207",
  vent: "#16a34a",
  window_sill: "#94a3b8",
  water_connection: "#0284c7",
  drainage: "#1e40af",
  other: "#9333ea",
};

export const OBSTACLE_SHORT: Record<ObstacleType, string> = {
  column: "COL",
  beam: "BEAM",
  pipe: "P",
  radiator: "RAD",
  socket: "S",
  switch: "SW",
  vent: "V",
  window_sill: "SILL",
  water_connection: "W",
  drainage: "D",
  other: "OBJ",
};

export const FONT = "ui-sans-serif, system-ui, sans-serif";
