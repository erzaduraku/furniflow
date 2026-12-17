import { create } from "zustand";

import { CABINET_DEFINITIONS, createPresetConfig, getWorkshopPreset, type CabinetConfig, type CabinetTypeId } from "@/engines/cabinet";
import type { Point, RoomDocument } from "@/features/rooms/types";

import { newLayoutIssues, roomContext, validateItem, validateLayout, type RoomContext } from "../layout/collision";
import { generateCountertops } from "../layout/countertops";
import {
  addCabinet,
  duplicateCabinet,
  findFreePlacement,
  newCabinet,
  removeItems,
  setConfig,
  setFinish,
  setMaterial,
  setPlacement,
  updateCabinet,
  updateCountertop,
  type MaterialTarget,
} from "../layout/ops";
import type { StoredLayout, UnplacedCabinet } from "../layout/persistence";
import { boxCenter, cabinetBox, rotateCabinet } from "../layout/placement";
import { DEFAULT_SNAP, snapCabinet, type Guide, type SnapSettings } from "../layout/snapping";
import type { Countertop, LayoutDocument, LayoutIssue, LayoutSelection, PlacedCabinet, Placement } from "../layout/types";
import { PREVIEW_CATALOG, type MaterialCatalog } from "../materials/catalog";
import type { SaveLayoutResult } from "../types";
import { withAutoCountertops } from "./auto-countertops";

/*
 * Placement editor state. `doc` (the room's furniture layout) is the persisted data and the only thing in the
 * undo/redo history (immutable snapshots with structural sharing). Everything else is transient UI state.
 * Three.js objects are never mutated directly: meshes are rendered from `doc`.
 */

export const HISTORY_LIMIT = 100;

export type LayoutTool = "select" | "move" | "rotate";
export type SaveStatus = "idle" | "saving" | "saved" | "error" | "conflict";
export type LayoutSettings = { showGrid: boolean; showDimensions: boolean; snap: SnapSettings };

/** Last saved version of a row; `snapshot` null = exists in the database but not in this layout yet (unplaced cabinet). */
type Baseline<T> = { updatedAt: string; snapshot: T | null };

type Interaction = { base: LayoutDocument; id: string; /** Footprint centre minus the pointer at the start. */ grab: Point };

type Placing = { cabinet: PlacedCabinet; guides: Guide[]; issues: LayoutIssue[]; hasPointer: boolean };

export type LayoutState = {
  // ---- persisted data
  room: RoomContext | null;
  catalog: MaterialCatalog;
  doc: LayoutDocument | null;
  canEdit: boolean;
  baseline: { cabinets: Record<string, Baseline<PlacedCabinet>>; countertops: Record<string, Baseline<Countertop>> };
  unplaced: UnplacedCabinet[];
  // ---- history
  past: LayoutDocument[];
  future: LayoutDocument[];
  revision: number;
  savedRevision: number;
  // ---- transient
  interaction: Interaction | null;
  guides: Guide[];
  liveIssues: LayoutIssue[];
  placing: Placing | null;
  selection: LayoutSelection;
  tool: LayoutTool;
  settings: LayoutSettings;
  save: { status: SaveStatus; message: string | null };
  notice: string | null;
  inspect: { hidden: string[]; partKey: string | null; explode: number };
  /** Proposed layout shown in 3D instead of `doc` (not part of history or saving). */
  preview: LayoutDocument | null;

  load: (room: RoomDocument, stored: StoredLayout, canEdit: boolean, projectId: string, catalog: MaterialCatalog) => void;
  /** One undoable step. Rejected (with a message) when it adds problems: invalid configuration, collision, wall, opening. */
  apply: (edit: (doc: LayoutDocument) => LayoutDocument) => boolean;
  undo: () => void;
  redo: () => void;
  select: (selection: LayoutSelection) => void;
  setTool: (tool: LayoutTool) => void;
  updateSettings: (patch: Partial<Omit<LayoutSettings, "snap">> & { snap?: Partial<SnapSettings> }) => void;
  setNotice: (notice: string | null) => void;

  beginDrag: (id: string, pointer: Point) => void;
  dragTo: (pointer: Point) => void;
  endDrag: () => void;
  cancelDrag: () => void;

  startPlacing: (source: LibrarySource) => void;
  movePlacing: (pointer: Point | null) => void;
  commitPlacing: () => boolean;
  cancelPlacing: () => void;
  /** Adds a cabinet at the first free spot along the walls. */
  addAuto: (source: LibrarySource) => boolean;

  rotateSelected: (deltaDeg: number) => void;
  duplicateSelected: () => void;
  deleteSelected: () => void;
  nudgeSelected: (dx: number, dy: number) => void;
  editConfig: (id: string, edit: (draft: CabinetConfig) => void) => void;
  setCabinetMaterial: (id: string, target: MaterialTarget, materialId: string | null) => void;
  /** Material and/or colour for several slots as one undoable step. */
  setCabinetFinish: (id: string, targets: MaterialTarget[], patch: { materialId?: string | null; color?: string | null }) => boolean;
  setCabinetPlacement: (id: string, patch: Partial<Placement>) => void;
  renameCabinet: (id: string, name: string) => void;
  setAllowOverlap: (id: string, allow: boolean) => void;
  editCountertop: (id: string, edit: (t: Countertop) => Countertop) => void;
  regenerateCountertops: () => void;
  /** Moves a cabinet to the first free spot along the walls (one-click fix for placement problems). */
  moveToFreeSpot: (id: string) => boolean;

  setInspect: (patch: Partial<LayoutState["inspect"]>) => void;
  setPreview: (preview: LayoutDocument | null) => void;

  markSaving: () => void;
  markSaved: (revision: number, sent: LayoutDocument, result: Extract<SaveLayoutResult, { cabinets: unknown }>, deleted: { cabinets: string[]; countertops: string[] }) => void;
  markSaveError: (message: string, conflict?: boolean) => void;
};

const DEFAULT_SETTINGS: LayoutSettings = { showGrid: true, showDimensions: true, snap: DEFAULT_SNAP };
const NO_INSPECT = { hidden: [], partKey: null, explode: 0 };

const initialState = {
  room: null,
  catalog: PREVIEW_CATALOG,
  doc: null,
  canEdit: false,
  baseline: { cabinets: {}, countertops: {} },
  unplaced: [],
  past: [],
  future: [],
  revision: 0,
  savedRevision: 0,
  interaction: null,
  guides: [],
  liveIssues: [],
  placing: null,
  selection: null,
  tool: "select" as LayoutTool,
  settings: DEFAULT_SETTINGS,
  save: { status: "idle" as SaveStatus, message: null },
  notice: null,
  inspect: NO_INSPECT,
  preview: null as LayoutDocument | null,
};

const pushPast = (past: LayoutDocument[], doc: LayoutDocument) => [...past, doc].slice(-HISTORY_LIMIT);
const newId = () => crypto.randomUUID();

function pruneSelection(doc: LayoutDocument, selection: LayoutSelection): LayoutSelection {
  if (!selection) return null;
  const exists = selection.kind === "cabinet" ? doc.cabinets.some((c) => c.id === selection.id) : doc.countertops.some((t) => t.id === selection.id);
  return exists ? selection : null;
}

/** A library entry: a cabinet type's defaults, a workshop preset, or a configured cabinet not placed yet. */
export type LibrarySource = { type: CabinetTypeId } | { presetId: string } | { unplacedId: string };

function nextName(doc: LayoutDocument, type: CabinetTypeId, label: string = CABINET_DEFINITIONS[type].label) {
  const n = doc.cabinets.filter((c) => c.name.startsWith(`${label} `)).length + 1;
  return `${label} ${n}`.slice(0, 120);
}

/** Problems an edit adds; the first one is shown when the edit is rejected. */
export function introducedIssues(room: RoomContext, before: LayoutDocument, after: LayoutDocument): LayoutIssue[] {
  return newLayoutIssues(validateLayout(room, before), validateLayout(room, after));
}

export const useLayoutEditor = create<LayoutState>()((set, get) => {
  /** Cabinet for a library entry (new from the type defaults, or an existing unplaced one). */
  const cabinetFor = (source: LibrarySource): PlacedCabinet | null => {
    const { doc, unplaced } = get();
    if (!doc) return null;
    if ("type" in source) return newCabinet(source.type, newId(), nextName(doc, source.type));
    if ("presetId" in source) {
      const preset = getWorkshopPreset(source.presetId);
      const id = newId();
      const config = createPresetConfig(source.presetId, id);
      if (!preset || !config) return null;
      const base = newCabinet(preset.type, id, nextName(doc, preset.type, preset.name));
      return { ...base, config };
    }
    const u = unplaced.find((x) => x.id === source.unplacedId);
    if (!u || doc.cabinets.some((c) => c.id === u.id)) return null;
    const base = newCabinet(u.config.type, u.id, u.name);
    return { ...base, config: u.config };
  };

  return {
    ...initialState,

    load: (room, stored, canEdit, projectId, catalog) => {
      const doc: LayoutDocument = {
        projectId,
        roomId: room.id,
        cabinets: stored.cabinets.map((c) => c.cabinet),
        countertops: stored.countertops.map((t) => t.countertop),
      };
      const cabinets: Record<string, Baseline<PlacedCabinet>> = {};
      for (const c of stored.cabinets) cabinets[c.cabinet.id] = { updatedAt: c.updatedAt, snapshot: c.cabinet };
      for (const u of stored.unplaced) cabinets[u.id] = { updatedAt: u.updatedAt, snapshot: null };
      const countertops: Record<string, Baseline<Countertop>> = {};
      for (const t of stored.countertops) countertops[t.countertop.id] = { updatedAt: t.updatedAt, snapshot: t.countertop };
      set({ ...initialState, settings: get().settings, room: roomContext(room), catalog, doc, canEdit, baseline: { cabinets, countertops }, unplaced: stored.unplaced });
    },

    apply: (edit) => {
      const { doc, room, canEdit, interaction, settings } = get();
      if (!doc || !room || !canEdit || interaction) return false;
      let next = edit(doc);
      if (next === doc) return false;
      // Countertops follow the base cabinets in the same undo step, unless that would add a problem.
      const withTops = withAutoCountertops(doc, next, newId, settings.snap.spacingMm);
      if (withTops !== next && introducedIssues(room, doc, withTops).length === 0) next = withTops;
      const introduced = introducedIssues(room, doc, next);
      if (introduced.length > 0) {
        set({ notice: introduced[0].message });
        return false;
      }
      set((s) => ({ doc: next, past: pushPast(s.past, doc), future: [], revision: s.revision + 1, selection: pruneSelection(next, s.selection), notice: null, preview: null }));
      return true;
    },

    undo: () => {
      const { past, doc, interaction } = get();
      if (!doc || past.length === 0 || interaction) return;
      const previous = past[past.length - 1];
      set((s) => ({ doc: previous, past: s.past.slice(0, -1), future: [doc, ...s.future], revision: s.revision + 1, selection: pruneSelection(previous, s.selection), preview: null }));
    },

    redo: () => {
      const { future, doc, interaction } = get();
      if (!doc || future.length === 0 || interaction) return;
      const next = future[0];
      set((s) => ({ doc: next, past: pushPast(s.past, doc), future: s.future.slice(1), revision: s.revision + 1, selection: pruneSelection(next, s.selection), preview: null }));
    },

    select: (selection) => {
      const current = get().selection;
      if (current?.kind === selection?.kind && current?.id === selection?.id) return;
      set({ selection, inspect: NO_INSPECT });
    },
    setTool: (tool) => set({ tool, placing: null }),
    updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch, snap: { ...s.settings.snap, ...patch.snap } } })),
    setNotice: (notice) => set({ notice }),

    // ------------------------------------------------------------------------ dragging
    beginDrag: (id, pointer) => {
      const { doc, canEdit, interaction } = get();
      const cabinet = doc?.cabinets.find((c) => c.id === id);
      if (!doc || !canEdit || interaction || !cabinet) return;
      const center = boxCenter(cabinetBox(cabinet));
      set({ interaction: { base: doc, id, grab: { x: center.x - pointer.x, y: center.y - pointer.y } }, guides: [], liveIssues: [] });
    },

    dragTo: (pointer) => {
      const { interaction, room, settings } = get();
      if (!interaction || !room) return;
      const cabinet = interaction.base.cabinets.find((c) => c.id === interaction.id);
      if (!cabinet) return;
      const desired = { x: pointer.x + interaction.grab.x, y: pointer.y + interaction.grab.y };
      const { placement, guides } = snapCabinet(room, interaction.base, cabinet, desired, settings.snap);
      const next = setPlacement(interaction.base, cabinet.id, placement);
      set((s) => ({ doc: next, guides, liveIssues: validateItem(room, next, cabinet.id), revision: next === s.doc ? s.revision : s.revision + 1 }));
    },

    /** Commits the move as one step, or puts the cabinet back when the new position adds problems. */
    endDrag: () => {
      const { interaction, doc, room, settings } = get();
      if (!interaction || !doc || !room) return;
      if (doc === interaction.base) {
        set({ interaction: null, guides: [], liveIssues: [] });
        return;
      }
      const introduced = introducedIssues(room, interaction.base, doc);
      if (introduced.length > 0) {
        set((s) => ({ doc: interaction.base, interaction: null, guides: [], liveIssues: [], revision: s.revision + 1, notice: `Move cancelled: ${introduced[0].message}` }));
        return;
      }
      const withTops = withAutoCountertops(interaction.base, doc, newId, settings.snap.spacingMm);
      const final = withTops !== doc && introducedIssues(room, interaction.base, withTops).length === 0 ? withTops : doc;
      set((s) => ({
        doc: final,
        revision: final === doc ? s.revision : s.revision + 1,
        interaction: null,
        guides: [],
        liveIssues: [],
        past: pushPast(s.past, interaction.base),
        future: [],
        notice: null,
      }));
    },

    cancelDrag: () => {
      const { interaction } = get();
      if (interaction) set((s) => ({ doc: interaction.base, interaction: null, guides: [], liveIssues: [], revision: s.revision + 1 }));
    },

    // ------------------------------------------------------------------------ adding from the library
    startPlacing: (source) => {
      if (!get().canEdit) return;
      const cabinet = cabinetFor(source);
      if (cabinet) set({ placing: { cabinet, guides: [], issues: [], hasPointer: false }, selection: null, notice: null });
    },

    movePlacing: (pointer) => {
      const { placing, room, doc, settings } = get();
      if (!placing || !room || !doc) return;
      if (!pointer) {
        set({ placing: { ...placing, hasPointer: false, guides: [] } });
        return;
      }
      const { placement, guides } = snapCabinet(room, doc, placing.cabinet, pointer, settings.snap);
      const cabinet = { ...placing.cabinet, placement };
      set({ placing: { cabinet, guides, issues: validateItem(room, addCabinet(doc, cabinet), cabinet.id), hasPointer: true } });
    },

    commitPlacing: () => {
      const { placing } = get();
      if (!placing?.hasPointer) return false;
      if (placing.issues.length > 0) {
        set({ notice: `Cannot place here: ${placing.issues[0].message}` });
        return false;
      }
      const ok = get().apply((d) => addCabinet(d, placing.cabinet));
      if (ok) set({ placing: null, selection: { kind: "cabinet", id: placing.cabinet.id }, inspect: NO_INSPECT });
      return ok;
    },

    cancelPlacing: () => set({ placing: null }),

    addAuto: (source) => {
      const { room, doc, settings } = get();
      const cabinet = cabinetFor(source);
      if (!room || !doc || !cabinet) return false;
      const placement = findFreePlacement(room, doc, cabinet, settings.snap);
      if (!placement) {
        set({ notice: `There is no free space along the walls for "${cabinet.name}". Drag it into the room or make space.` });
        return false;
      }
      const placed = { ...cabinet, placement };
      const ok = get().apply((d) => addCabinet(d, placed));
      if (ok) set({ selection: { kind: "cabinet", id: placed.id }, inspect: NO_INSPECT, placing: null });
      return ok;
    },

    // ------------------------------------------------------------------------ edits of the selection
    rotateSelected: (deltaDeg) => {
      const { selection, apply } = get();
      if (selection?.kind !== "cabinet") return;
      apply((d) => updateCabinet(d, selection.id, (c) => ({ ...c, placement: rotateCabinet(c, deltaDeg) })));
    },

    duplicateSelected: () => {
      const { selection, apply, settings } = get();
      if (selection?.kind !== "cabinet") return;
      const id = newId();
      const ok = apply((d) => duplicateCabinet(d, selection.id, id, settings.snap.spacingMm)?.layout ?? d);
      if (ok) set({ selection: { kind: "cabinet", id }, inspect: NO_INSPECT });
    },

    deleteSelected: () => {
      const { selection, apply } = get();
      if (selection) apply((d) => removeItems(d, [selection.id]));
    },

    nudgeSelected: (dx, dy) => {
      const { selection, doc, apply } = get();
      if (!doc || !selection) return;
      if (selection.kind === "cabinet") {
        const c = doc.cabinets.find((x) => x.id === selection.id);
        if (c) apply((d) => setPlacement(d, c.id, { ...c.placement, xMm: c.placement.xMm + dx, yMm: c.placement.yMm + dy }));
      } else {
        apply((d) => updateCountertop(d, selection.id, (t) => ({ ...t, placement: { ...t.placement, xMm: t.placement.xMm + dx, yMm: t.placement.yMm + dy } })));
      }
    },

    editConfig: (id, edit) => {
      const cabinet = get().doc?.cabinets.find((c) => c.id === id);
      if (!cabinet) return;
      const draft = structuredClone(cabinet.config);
      edit(draft);
      get().apply((d) => setConfig(d, id, draft));
    },

    setCabinetMaterial: (id, target, materialId) => void get().apply((d) => setMaterial(d, id, target, materialId)),
    setCabinetFinish: (id, targets, patch) => get().apply((d) => setFinish(d, id, targets, patch)),

    setCabinetPlacement: (id, patch) => {
      const c = get().doc?.cabinets.find((x) => x.id === id);
      if (!c) return;
      if (patch.rotationDeg !== undefined && patch.xMm === undefined && patch.yMm === undefined) {
        // Typed rotation turns about the footprint centre, like the rotate tool.
        const delta = patch.rotationDeg - c.placement.rotationDeg;
        get().apply((d) => updateCabinet(d, id, (x) => ({ ...x, placement: { ...rotateCabinet(x, delta), elevationMm: patch.elevationMm ?? x.placement.elevationMm } })));
        return;
      }
      get().apply((d) => setPlacement(d, id, { ...c.placement, ...patch }));
    },

    renameCabinet: (id, name) => {
      const trimmed = name.trim().slice(0, 120);
      if (!trimmed) return;
      get().apply((d) => updateCabinet(d, id, (c) => (c.name === trimmed ? c : { ...c, name: trimmed })));
    },

    setAllowOverlap: (id, allow) => void get().apply((d) => updateCabinet(d, id, (c) => (c.allowOverlap === allow ? c : { ...c, allowOverlap: allow }))),

    editCountertop: (id, edit) => void get().apply((d) => updateCountertop(d, id, edit)),

    regenerateCountertops: () => {
      const { settings } = get();
      const ok = get().apply((d) => {
        const countertops = generateCountertops(d, newId, settings.snap.spacingMm);
        return JSON.stringify(countertops) === JSON.stringify(d.countertops) ? d : { ...d, countertops };
      });
      if (!ok && !get().notice) set({ notice: "Countertops already match the base cabinets." });
    },

    moveToFreeSpot: (id) => {
      const { room, doc, settings } = get();
      const cabinet = doc?.cabinets.find((c) => c.id === id);
      if (!room || !doc || !cabinet) return false;
      const placement = findFreePlacement(room, removeItems(doc, [id]), cabinet, settings.snap);
      if (!placement) {
        set({ notice: `Nuk ka vend të lirë përgjatë mureve për "${cabinet.name}".` });
        return false;
      }
      return get().apply((d) => setPlacement(d, id, placement));
    },

    setInspect: (patch) => set((s) => ({ inspect: { ...s.inspect, ...patch } })),
    setPreview: (preview) => set({ preview }),

    // ------------------------------------------------------------------------ saving
    markSaving: () => set({ save: { status: "saving", message: null } }),

    markSaved: (revision, sent, result, deleted) =>
      set((s) => {
        const cabinets = { ...s.baseline.cabinets };
        const countertops = { ...s.baseline.countertops };
        for (const c of sent.cabinets) if (result.cabinets[c.id]) cabinets[c.id] = { updatedAt: result.cabinets[c.id], snapshot: c };
        for (const t of sent.countertops) if (result.countertops[t.id]) countertops[t.id] = { updatedAt: result.countertops[t.id], snapshot: t };
        for (const id of deleted.cabinets) delete cabinets[id];
        for (const id of deleted.countertops) delete countertops[id];
        const gone = new Set(deleted.cabinets);
        return {
          baseline: { cabinets, countertops },
          unplaced: s.unplaced.filter((u) => !gone.has(u.id)),
          savedRevision: Math.max(s.savedRevision, revision),
          save: { status: "saved", message: null },
        };
      }),

    markSaveError: (message, conflict = false) => set({ save: { status: conflict ? "conflict" : "error", message } }),
  };
});

export const selectIsDirty = (s: LayoutState) => s.revision !== s.savedRevision;

/** What `saveFurnitureLayout` needs: the full layout plus which rows changed or were removed since the last save. */
export function buildSavePayload(s: Pick<LayoutState, "doc" | "baseline">) {
  const doc = s.doc;
  if (!doc) return null;
  const cabinetIds = new Set(doc.cabinets.map((c) => c.id));
  const countertopIds = new Set(doc.countertops.map((t) => t.id));
  return {
    projectId: doc.projectId,
    roomId: doc.roomId,
    cabinets: doc.cabinets.map((c) => {
      const b = s.baseline.cabinets[c.id];
      return { id: c.id, name: c.name, config: c.config, placement: c.placement, allowOverlap: c.allowOverlap, expectedUpdatedAt: b?.updatedAt ?? null, changed: !b || b.snapshot !== c };
    }),
    countertops: doc.countertops.map((t) => {
      const b = s.baseline.countertops[t.id];
      const { id, name, placement, lengthMm, depthMm, thicknessMm, overhang, materialId, cabinetIds: ids } = t;
      return { id, name, placement, lengthMm, depthMm, thicknessMm, overhang, materialId, cabinetIds: ids, expectedUpdatedAt: b?.updatedAt ?? null, changed: !b || b.snapshot !== t };
    }),
    deletedCabinetIds: Object.entries(s.baseline.cabinets).filter(([id, b]) => b.snapshot && !cabinetIds.has(id)).map(([id]) => id),
    deletedCountertopIds: Object.entries(s.baseline.countertops).filter(([id, b]) => b.snapshot && !countertopIds.has(id)).map(([id]) => id),
  };
}
