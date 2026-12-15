import type { ObstacleType } from "../types";

export type ToolId =
  | "select"
  | "outline"
  | "wall"
  | "door"
  | "window"
  | `obstacle:${ObstacleType}`;

export type ToolDefinition = { id: ToolId; label: string; hint: string; shortcut?: string };

export const ROOM_TOOLS: ToolDefinition[] = [
  { id: "select", label: "Select", hint: "Select, move and resize. Drag empty space to pan.", shortcut: "V" },
  { id: "outline", label: "Draw room", hint: "Click to place corners; click the first corner or press Enter to close. Shift keeps lines straight.", shortcut: "R" },
  { id: "wall", label: "Wall", hint: "Click a wall to split it and add a corner. Drag corners to reshape.", shortcut: "W" },
];

export const OPENING_TOOLS: ToolDefinition[] = [
  { id: "door", label: "Door", hint: "Click a wall to place a door.", shortcut: "D" },
  { id: "window", label: "Window", hint: "Click a wall to place a window.", shortcut: "N" },
];

export const ELEMENT_TOOLS: ToolDefinition[] = [
  { id: "obstacle:column", label: "Column", hint: "Click inside the room to place a column." },
  { id: "obstacle:radiator", label: "Radiator", hint: "Click near a wall to place a radiator." },
  { id: "obstacle:socket", label: "Electrical outlet", hint: "Click near a wall to place an outlet." },
  { id: "obstacle:switch", label: "Light switch", hint: "Click near a wall to place a switch." },
  { id: "obstacle:water_connection", label: "Water connection", hint: "Click near a wall to place a water connection." },
  { id: "obstacle:drainage", label: "Drainage", hint: "Click near a wall or on the floor to place a drain." },
  { id: "obstacle:vent", label: "Ventilation", hint: "Click near a wall to place a vent." },
  { id: "obstacle:pipe", label: "Pipe", hint: "Click near a wall or on the floor to place a pipe." },
  { id: "obstacle:other", label: "Obstacle", hint: "Click inside the room to place a custom obstacle." },
];

export const ALL_TOOLS = [...ROOM_TOOLS, ...OPENING_TOOLS, ...ELEMENT_TOOLS];

export const toolById = (id: ToolId) => ALL_TOOLS.find((t) => t.id === id) ?? ROOM_TOOLS[0];

export function obstacleTypeOf(tool: ToolId): ObstacleType | null {
  return tool.startsWith("obstacle:") ? (tool.slice("obstacle:".length) as ObstacleType) : null;
}

/** Placement distance for wall-mounted objects. */
export const WALL_SNAP_DISTANCE_MM = 400;
