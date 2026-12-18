import { create } from "zustand";

import type { Vec3 } from "@/features/rooms/three/units";

import { DEFAULT_FOV, type OrthoView, type Projection, type SavedView } from "./views";

/*
 * 3D visualization state of the furniture editor: viewing mode, camera, visibility, lighting and walkthrough settings.
 * Kept apart from the layout store, so switching modes never touches the layout, its undo history or its save state.
 * Nothing here is persisted to the database; saved camera views are kept per room in the browser (localStorage).
 */

export type VisualizationMode = "design" | "presentation" | "walkthrough";
export type WallVisibility = "all" | "auto" | "none";
export type LampKind = "off" | "point" | "spot";
export type FloorFinish = "wood" | "tile" | "plain";

export type LightingSettings = {
  /** Tone-mapping exposure. */
  exposure: number;
  ambient: number;
  sun: number;
  environment: boolean;
  lamps: LampKind;
  lampIntensity: number;
  daylight: boolean;
  shadows: boolean;
  /** Soft contact shadows under furniture (ambient-occlusion approximation). */
  contactShadows: boolean;
};

export type CameraView = { position: Vec3; target: Vec3 };

export type ViewerState = {
  mode: VisualizationMode;
  /** Mode to return to when the walkthrough ends. */
  returnMode: Exclude<VisualizationMode, "walkthrough">;
  projection: Projection;
  orthoView: OrthoView | null;
  fov: number;
  /** Camera of the orbit view, kept while walking so leaving the walkthrough returns to it. */
  orbitView: CameraView | null;
  /** View the orbit camera should move to (consumed by the camera rig). */
  pendingView: (CameraView & { fov?: number }) | null;
  walls: WallVisibility;
  hiddenWallIds: string[];
  ceiling: boolean;
  labels: boolean;
  /** Room dimensions in presentation mode (design mode uses the editor's dimension toggle). */
  roomDimensions: boolean;
  floor: FloorFinish;
  lighting: LightingSettings;
  walk: { speedMmS: number; eyeHeightMm: number };
  showSettings: boolean;
  /** Walkthrough: the mouse is captured (pointer lock). */
  pointerLocked: boolean;
  savedViews: SavedView[];
  roomId: string | null;

  load: (roomId: string) => void;
  setMode: (mode: VisualizationMode) => void;
  exitWalkthrough: () => void;
  setProjection: (projection: Projection) => void;
  setOrthoView: (view: OrthoView | null) => void;
  setFov: (fov: number) => void;
  setOrbitView: (view: CameraView | null) => void;
  requestView: (view: (CameraView & { fov?: number }) | null) => void;
  setWalls: (walls: WallVisibility) => void;
  toggleWall: (id: string) => void;
  toggle: (key: "ceiling" | "labels" | "roomDimensions" | "showSettings") => void;
  setFloor: (floor: FloorFinish) => void;
  updateLighting: (patch: Partial<LightingSettings>) => void;
  updateWalk: (patch: Partial<ViewerState["walk"]>) => void;
  setPointerLocked: (locked: boolean) => void;
  saveView: (name: string, view: CameraView) => SavedView | null;
  deleteView: (id: string) => void;
};

export const DEFAULT_LIGHTING: LightingSettings = {
  exposure: 1,
  ambient: 0.6,
  sun: 1.6,
  environment: true,
  lamps: "off",
  lampIntensity: 1,
  daylight: true,
  shadows: true,
  contactShadows: false,
};

export const DEFAULT_WALK = { speedMmS: 1400, eyeHeightMm: 1650 };
export const WALK_LIMITS = { speedMmS: [400, 4000], eyeHeightMm: [1000, 2000] } as const;
export const FOV_LIMITS = [25, 90] as const;
const MAX_SAVED_VIEWS = 20;

const storageKey = (roomId: string) => `furniflow:views:${roomId}`;

function readViews(roomId: string): SavedView[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(window.localStorage.getItem(storageKey(roomId)) ?? "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (v): v is SavedView =>
        typeof v === "object" && v !== null && typeof v.id === "string" && typeof v.name === "string" && Array.isArray(v.position) && Array.isArray(v.target),
    );
  } catch {
    return [];
  }
}

function writeViews(roomId: string | null, views: SavedView[]) {
  if (!roomId || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey(roomId), JSON.stringify(views));
  } catch {
    // Storage full or blocked: views stay for this session only.
  }
}

const clamp = (v: number, [min, max]: readonly [number, number]) => Math.min(max, Math.max(min, v));

const INITIAL = {
  mode: "design" as VisualizationMode,
  returnMode: "design" as const,
  // The editor opens in the plan (top) view.
  projection: "orthographic" as Projection,
  orthoView: "top" as OrthoView | null,
  fov: DEFAULT_FOV,
  orbitView: null,
  pendingView: null,
  walls: "all" as WallVisibility,
  hiddenWallIds: [],
  ceiling: false,
  labels: false,
  roomDimensions: false,
  floor: "wood" as FloorFinish,
  lighting: DEFAULT_LIGHTING,
  walk: DEFAULT_WALK,
  showSettings: false,
  pointerLocked: false,
  savedViews: [],
  roomId: null,
};

export const useViewer = create<ViewerState>()((set, get) => ({
  ...INITIAL,

  load: (roomId) => {
    if (get().roomId === roomId) return;
    set({ ...INITIAL, roomId, savedViews: readViews(roomId) });
  },

  setMode: (mode) => {
    const s = get();
    if (mode === s.mode) return;
    if (mode === "walkthrough") {
      set({ mode, returnMode: s.mode === "walkthrough" ? s.returnMode : s.mode });
      return;
    }
    // Presentation favours the automatic "dollhouse" walls; design keeps what the user chose.
    set({ mode, returnMode: mode, ...(mode === "presentation" && s.walls === "all" ? { walls: "auto" as const } : {}) });
  },

  exitWalkthrough: () => {
    if (get().mode === "walkthrough") set({ mode: get().returnMode, pointerLocked: false });
  },

  setProjection: (projection) => set({ projection, ...(projection === "perspective" ? { orthoView: null } : {}) }),
  setOrthoView: (orthoView) => set(orthoView ? { orthoView, projection: "orthographic" } : { orthoView: null }),
  setFov: (fov) => set({ fov: clamp(Math.round(fov), FOV_LIMITS) }),
  setOrbitView: (orbitView) => set({ orbitView }),
  requestView: (pendingView) => set({ pendingView }),
  setWalls: (walls) => set({ walls }),
  toggleWall: (id) => {
    const ids = get().hiddenWallIds;
    set({ hiddenWallIds: ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id] });
  },
  toggle: (key) => set({ [key]: !get()[key] } as Partial<ViewerState>),
  setFloor: (floor) => set({ floor }),
  updateLighting: (patch) => {
    const l = { ...get().lighting, ...patch };
    set({ lighting: { ...l, exposure: clamp(l.exposure, [0.2, 3]), ambient: clamp(l.ambient, [0, 3]), sun: clamp(l.sun, [0, 5]), lampIntensity: clamp(l.lampIntensity, [0, 5]) } });
  },
  updateWalk: (patch) => {
    const w = { ...get().walk, ...patch };
    set({ walk: { speedMmS: clamp(w.speedMmS, WALK_LIMITS.speedMmS), eyeHeightMm: clamp(w.eyeHeightMm, WALK_LIMITS.eyeHeightMm) } });
  },

  setPointerLocked: (pointerLocked) => set({ pointerLocked }),

  saveView: (name, view) => {
    const s = get();
    const trimmed = name.trim().slice(0, 60);
    if (!trimmed) return null;
    const saved: SavedView = {
      id: `view:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      position: view.position,
      target: view.target,
      fov: s.fov,
      projection: s.projection,
      builtIn: false,
    };
    const savedViews = [...s.savedViews, saved].slice(-MAX_SAVED_VIEWS);
    set({ savedViews });
    writeViews(s.roomId, savedViews);
    return saved;
  },

  deleteView: (id) => {
    const savedViews = get().savedViews.filter((v) => v.id !== id);
    set({ savedViews });
    writeViews(get().roomId, savedViews);
  },
}));
