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
  { id: "select", label: "Zgjidh", hint: "Zgjidh, lëviz dhe ndrysho masat. Tërhiq hapësirën bosh për ta zhvendosur planin.", shortcut: "V" },
  { id: "outline", label: "Vizato dhomën", hint: "Kliko për të vendosur kënde. Për ta mbyllur, kliko këndin e parë ose shtyp Enter. Shift i mban vijat drejt.", shortcut: "R" },
  { id: "wall", label: "Mur", hint: "Kliko një mur për ta ndarë dhe për të shtuar një kënd. Tërhiq këndet për ta ndryshuar formën.", shortcut: "W" },
];

export const OPENING_TOOLS: ToolDefinition[] = [
  { id: "door", label: "Derë", hint: "Kliko mbi një mur për të vendosur një derë.", shortcut: "D" },
  { id: "window", label: "Dritare", hint: "Kliko mbi një mur për të vendosur një dritare.", shortcut: "N" },
];

export const ELEMENT_TOOLS: ToolDefinition[] = [
  { id: "obstacle:column", label: "Kolonë", hint: "Kliko brenda dhomës për të vendosur një kolonë." },
  { id: "obstacle:radiator", label: "Radiator", hint: "Kliko pranë një muri për të vendosur një radiator." },
  { id: "obstacle:socket", label: "Prizë", hint: "Kliko pranë një muri për të vendosur një prizë." },
  { id: "obstacle:switch", label: "Çelës drite", hint: "Kliko pranë një muri për të vendosur një çelës drite." },
  { id: "obstacle:water_connection", label: "Lidhje uji", hint: "Kliko pranë një muri për të vendosur një lidhje uji." },
  { id: "obstacle:drainage", label: "Shkarkim", hint: "Kliko pranë një muri ose në dysheme për të vendosur një shkarkim." },
  { id: "obstacle:vent", label: "Ventilim", hint: "Kliko pranë një muri për të vendosur një ventilim." },
  { id: "obstacle:pipe", label: "Gyp", hint: "Kliko pranë një muri ose në dysheme për të vendosur një gyp." },
  { id: "obstacle:other", label: "Pengesë", hint: "Kliko brenda dhomës për të vendosur një pengesë tjetër." },
];

export const ALL_TOOLS = [...ROOM_TOOLS, ...OPENING_TOOLS, ...ELEMENT_TOOLS];

export const toolById = (id: ToolId) => ALL_TOOLS.find((t) => t.id === id) ?? ROOM_TOOLS[0];

export function obstacleTypeOf(tool: ToolId): ObstacleType | null {
  return tool.startsWith("obstacle:") ? (tool.slice("obstacle:".length) as ObstacleType) : null;
}

/** Placement distance for wall-mounted objects. */
export const WALL_SNAP_DISTANCE_MM = 400;
