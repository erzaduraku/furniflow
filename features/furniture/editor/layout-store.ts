import { create } from "zustand";

import {
  createPresetConfig,
  getWorkshopPreset,
  type CabinetConfig,
  type CabinetTypeId,
  type RoomMaterialDefaults,
  type RoomMaterialKey,
} from "@/engines/cabinet";
import type { Point, RoomDocument } from "@/features/rooms/types";
import { editKitchen, type KitchenEdit } from "@/lib/kitchen/edit";
import { DEFAULT_FILLER_RULES, type FillerRules } from "@/lib/kitchen/filler-rules";
import { withNewCabinetDefaults } from "@/lib/kitchen/new-cabinets";
import { followFillers, upgradeFillers, withoutFillers } from "@/lib/kitchen/fillers";
import { FILLER_LABELS } from "@/lib/kitchen/labels";
import { settleDecor } from "@/lib/kitchen/on-worktop";
import { isFillerItem } from "@/lib/kitchen/units";

import { newLayoutIssues, roomContext, validateItem, validateLayout, type RoomContext } from "../layout/collision";
import { generateCountertops } from "../layout/countertops";
import { applyMaterialToPicks, prunePicks, samePick, setRoomDefault, togglePick } from "../layout/material-picks";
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
import { addObject, duplicateObject, newRoomObject, nextObjectName, objectBox, objectsOf, rotateObject, setObjectPlacement, snapObject, updateObject } from "../layout/objects";
import type { StoredLayout, UnplacedCabinet } from "../layout/persistence";
import { boxCenter, cabinetBox, rotateCabinet } from "../layout/placement";
import { DEFAULT_SNAP, snapCabinet, type Guide, type SnapSettings } from "../layout/snapping";
import type { Countertop, LayoutDocument, LayoutIssue, LayoutItemKind, LayoutSelection, MaterialPick, PlacedCabinet, Placement, RoomObject } from "../layout/types";
import { CABINET_TYPE_LABELS } from "../labels";
import { PREVIEW_CATALOG, findMaterial, type MaterialCatalog } from "../materials/catalog";
import { getCatalogObject } from "../objects/catalog";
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

type Interaction = { base: LayoutDocument; id: string; kind: "cabinet" | "object"; /** Footprint centre minus the pointer at the start. */ grab: Point };

type Placing = { cabinet: PlacedCabinet; guides: Guide[]; issues: LayoutIssue[]; hasPointer: boolean };
type PlacingObject = { object: RoomObject; guides: Guide[]; issues: LayoutIssue[]; hasPointer: boolean };

export type LoadOptions = {
  fillers?: FillerRules;
  /** Turn the gaps of a kitchen from before fillers were parts into fillers; never for a published design. */
  upgradeFillers?: boolean;
};

export type LayoutState = {
  // ---- persisted data
  room: RoomContext | null;
  catalog: MaterialCatalog;
  doc: LayoutDocument | null;
  canEdit: boolean;
  /** Workshop rules for fillers. */
  fillers: FillerRules;
  baseline: {
    cabinets: Record<string, Baseline<PlacedCabinet>>;
    countertops: Record<string, Baseline<Countertop>>;
    objects: Record<string, Baseline<RoomObject>>;
    /** Room defaults as last saved (compared by reference: edits replace the object). */
    materialDefaults?: RoomMaterialDefaults;
  };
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
  /** A fixed object from the library being placed (like `placing` for cabinets). */
  placingObject: PlacingObject | null;
  selection: LayoutSelection;
  /** Cabinets, parts and countertops picked for a material (click, Ctrl/Cmd + click); kept valid like `selection`. */
  materialSelection: MaterialPick[];
  tool: LayoutTool;
  settings: LayoutSettings;
  save: { status: SaveStatus; message: string | null };
  notice: string | null;
  inspect: { hidden: string[]; partKey: string | null; explode: number };
  /** Proposed layout shown in 3D instead of `doc` (not part of history or saving). */
  preview: LayoutDocument | null;

  load: (room: RoomDocument, stored: StoredLayout, canEdit: boolean, projectId: string, catalog: MaterialCatalog, options?: LoadOptions) => void;
  /** One undoable step. Rejected (with a message) when it adds problems: invalid configuration, collision, wall, opening. */
  apply: (edit: (doc: LayoutDocument) => LayoutDocument) => boolean;
  /** The walls changed under the furniture: the fillers are cut to the new gaps. */
  setRoom: (room: RoomContext) => void;
  /** One kitchen edit as an undoable step: a filler added, resized or removed, or a cabinet put in a gap. */
  editRow: (edit: KitchenEdit) => boolean;
  undo: () => void;
  redo: () => void;
  select: (selection: LayoutSelection) => void;
  /** Click: only this pick (and its cabinet/countertop selected). Additive (Ctrl/Cmd): toggles it in the selection. */
  pickForMaterial: (pick: MaterialPick | null, additive: boolean) => void;
  clearMaterialSelection: () => void;
  /** Replaces the selection with a whole group ("Të gjitha frontet" …). */
  setMaterialSelection: (picks: MaterialPick[]) => void;
  /** One undoable step: the material on every pick it suits. Returns how many picks changed / were skipped. */
  applyMaterialToSelection: (materialId: string) => { applied: number; skipped: number };
  /** One undoable step: a room-wide default (null clears it). */
  setRoomMaterial: (key: RoomMaterialKey, materialId: string | null) => void;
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
  startPlacingObject: (catalogId: string) => void;
  /** One undoable edit of a fixed object (name, elevation, overlap exception). */
  editObject: (id: string, edit: (o: RoomObject) => RoomObject) => void;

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
  markSaved: (revision: number, sent: LayoutDocument, result: Extract<SaveLayoutResult, { cabinets: unknown }>, deleted: { cabinets: string[]; countertops: string[]; objects?: string[] }) => void;
  markSaveError: (message: string, conflict?: boolean) => void;
};

const DEFAULT_SETTINGS: LayoutSettings = { showGrid: true, showDimensions: true, snap: DEFAULT_SNAP };
const NO_INSPECT = { hidden: [], partKey: null, explode: 0 };

const initialState = {
  room: null,
  catalog: PREVIEW_CATALOG,
  doc: null,
  canEdit: false,
  fillers: DEFAULT_FILLER_RULES,
  baseline: { cabinets: {}, countertops: {}, objects: {}, materialDefaults: {} },
  unplaced: [],
  past: [],
  future: [],
  revision: 0,
  savedRevision: 0,
  interaction: null,
  guides: [],
  liveIssues: [],
  placing: null,
  placingObject: null as PlacingObject | null,
  selection: null,
  materialSelection: [] as MaterialPick[],
  tool: "select" as LayoutTool,
  settings: DEFAULT_SETTINGS,
  save: { status: "idle" as SaveStatus, message: null },
  notice: null,
  inspect: NO_INSPECT,
  preview: null as LayoutDocument | null,
};

const pushPast = (past: LayoutDocument[], doc: LayoutDocument) => [...past, doc].slice(-HISTORY_LIMIT);
const newId = () => crypto.randomUUID();

/** Kind of a layout item by id (cabinet, countertop or fixed object); null when it is not in the layout. */
export function itemKind(doc: LayoutDocument, id: string): LayoutItemKind | null {
  if (doc.cabinets.some((c) => c.id === id)) return "cabinet";
  if (doc.countertops.some((t) => t.id === id)) return "countertop";
  if (objectsOf(doc).some((o) => o.id === id)) return "object";
  return null;
}

const isFillerId = (doc: LayoutDocument | null, id: string) => Boolean(doc?.cabinets.some((c) => c.id === id && isFillerItem(c)));

function pruneSelection(doc: LayoutDocument, selection: LayoutSelection): LayoutSelection {
  if (!selection) return null;
  return itemKind(doc, selection.id) === selection.kind ? selection : null;
}

/** A cabinet or a fixed object is being placed from the library. */
export const selectIsPlacing = (s: Pick<LayoutState, "placing" | "placingObject">) => s.placing !== null || s.placingObject !== null;

/** A library entry: a cabinet type's defaults, a workshop preset, or a configured cabinet not placed yet. */
export type LibrarySource = { type: CabinetTypeId } | { presetId: string } | { unplacedId: string };

function nextName(doc: LayoutDocument, type: CabinetTypeId, label: string = CABINET_TYPE_LABELS[type]) {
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
    const { doc, unplaced, fillers } = get();
    if (!doc) return null;
    if ("type" in source) {
      const made = newCabinet(source.type, newId(), nextName(doc, source.type));
      return { ...made, config: withNewCabinetDefaults(made.config, fillers.newCabinets, doc) };
    }
    if ("presetId" in source) {
      const preset = getWorkshopPreset(source.presetId);
      const id = newId();
      const config = createPresetConfig(source.presetId, id);
      if (!preset || !config) return null;
      const base = newCabinet(preset.type, id, nextName(doc, preset.type, preset.name));
      return { ...base, config: withNewCabinetDefaults(config, fillers.newCabinets, doc) };
    }
    const u = unplaced.find((x) => x.id === source.unplacedId);
    if (!u || doc.cabinets.some((c) => c.id === u.id)) return null;
    const base = newCabinet(u.config.type, u.id, u.name);
    return { ...base, config: u.config };
  };

  return {
    ...initialState,

    load: (room, stored, canEdit, projectId, catalog, { fillers = DEFAULT_FILLER_RULES, upgradeFillers: upgrade = false } = {}) => {
      const doc: LayoutDocument = {
        projectId,
        roomId: room.id,
        cabinets: stored.cabinets.map((c) => c.cabinet),
        countertops: stored.countertops.map((t) => t.countertop),
        objects: (stored.objects ?? []).map((o) => o.object),
        materialDefaults: stored.materialDefaults ?? {},
      };
      const cabinets: Record<string, Baseline<PlacedCabinet>> = {};
      for (const c of stored.cabinets) cabinets[c.cabinet.id] = { updatedAt: c.updatedAt, snapshot: c.cabinet };
      for (const u of stored.unplaced) cabinets[u.id] = { updatedAt: u.updatedAt, snapshot: null };
      const countertops: Record<string, Baseline<Countertop>> = {};
      for (const t of stored.countertops) countertops[t.countertop.id] = { updatedAt: t.updatedAt, snapshot: t.countertop };
      const objects: Record<string, Baseline<RoomObject>> = {};
      for (const o of stored.objects ?? []) objects[o.object.id] = { updatedAt: o.updatedAt, snapshot: o.object };
      const ctx = roomContext(room);
      set({ ...initialState, settings: get().settings, room: ctx, catalog, doc, canEdit, fillers, baseline: { cabinets, countertops, objects, materialDefaults: doc.materialDefaults }, unplaced: stored.unplaced });
      const upgraded = upgrade && canEdit && room.roomType === "kitchen" ? upgradeFillers(ctx, doc, { rules: fillers, makeId: newId }) : null;
      if (!upgraded) return;
      if (upgraded.filled === upgraded.marked) {
        // Nothing to fill: the marker is saved with the next edit.
        set({ doc: upgraded.marked });
        return;
      }
      const withTops = withAutoCountertops(doc, upgraded.filled, newId, get().settings.snap.spacingMm);
      const filled = introducedIssues(ctx, doc, withTops).length === 0 ? withTops : upgraded.filled;
      set({ doc: filled, past: [upgraded.marked], revision: 1, notice: FILLER_LABELS.upgraded(filled.cabinets.length - doc.cabinets.length) });
    },

    apply: (edit) => {
      const { doc, room, canEdit, interaction, settings } = get();
      if (!doc || !room || !canEdit || interaction) return false;
      const edited = edit(doc);
      if (edited === doc) return false;
      // Fillers and countertops follow the cabinets in the same undo step.
      let next = followFillers(room, doc, edited, { rules: get().fillers, makeId: newId, addFronts: room.doc.roomType === "kitchen" });
      if (next === doc) return false;
      // Not the countertops when that would add a problem.
      const withTops = withAutoCountertops(doc, next, newId, settings.snap.spacingMm);
      const settled = settleDecor(room, doc, withTops);
      if (withTops !== next && introducedIssues(room, doc, settled).length === 0) next = settled;
      else next = settleDecor(room, doc, next);
      const introduced = introducedIssues(room, doc, next);
      if (introduced.length > 0) {
        set({ notice: introduced[0].message });
        return false;
      }
      set((s) => ({ doc: next, past: pushPast(s.past, doc), future: [], revision: s.revision + 1, selection: pruneSelection(next, s.selection), materialSelection: prunePicks(next, s.materialSelection), notice: null, preview: null }));
      return true;
    },

    setRoom: (room) => {
      const { doc, canEdit, fillers, settings, room: roomBefore } = get();
      let next = doc && canEdit ? followFillers(room, doc, doc, { rules: fillers, makeId: newId, roomBefore: roomBefore ?? room }) : doc;
      // The old edge of a worktop means nothing once the wall has moved.
      if (next && doc && next !== doc) next = settleDecor(room, doc, { ...next, countertops: generateCountertops(next, newId, settings.snap.spacingMm) });
      set((s) => ({ room, doc: next, revision: next === doc ? s.revision : s.revision + 1 }));
    },

    editRow: (edit) => {
      const { doc, room, fillers } = get();
      if (!doc || !room) return false;
      set({ notice: null });
      const result = editKitchen(room, doc, edit, newId, fillers);
      // Only the cabinets and appliances: countertops keep the settings they were given here.
      const ok = result !== null && get().apply((d) => ({ ...d, cabinets: result.layout.cabinets, objects: result.layout.objects }));
      if (!ok) set({ notice: get().notice ?? FILLER_LABELS.noRoom });
      else if (result.selectId) get().select({ kind: "cabinet", id: result.selectId });
      return ok;
    },

    undo: () => {
      const { past, doc, interaction } = get();
      if (!doc || past.length === 0 || interaction) return;
      const previous = past[past.length - 1];
      set((s) => ({ doc: previous, past: s.past.slice(0, -1), future: [doc, ...s.future], revision: s.revision + 1, selection: pruneSelection(previous, s.selection), materialSelection: prunePicks(previous, s.materialSelection), preview: null }));
    },

    redo: () => {
      const { future, doc, interaction } = get();
      if (!doc || future.length === 0 || interaction) return;
      const next = future[0];
      set((s) => ({ doc: next, past: pushPast(s.past, doc), future: s.future.slice(1), revision: s.revision + 1, selection: pruneSelection(next, s.selection), materialSelection: prunePicks(next, s.materialSelection), preview: null }));
    },

    select: (selection) => {
      const current = get().selection;
      const pick: MaterialPick | null = selection && selection.kind !== "object" ? { kind: selection.kind, id: selection.id } : null;
      const picks = get().materialSelection;
      // A plain click also replaces leftover Ctrl/Cmd picks (e.g. a part of the same cabinet) with the single pick.
      const picksMatch = pick ? picks.length === 1 && samePick(picks[0]!, pick) : picks.length === 0;
      if (current?.kind === selection?.kind && current?.id === selection?.id) {
        if (!picksMatch) set({ materialSelection: pick ? [pick] : [] });
        return;
      }
      set({ selection, materialSelection: pick ? [pick] : [], inspect: NO_INSPECT });
    },
    pickForMaterial: (pick, additive) => {
      if (!pick) {
        set({ materialSelection: [], selection: null, inspect: NO_INSPECT });
        return;
      }
      const picks = additive ? togglePick(get().materialSelection, pick) : [pick];
      // The properties panel follows a single cabinet/countertop; several picks show the room materials instead.
      const only = picks.length === 1 ? picks[0] : null;
      const selection: LayoutSelection = only ? { kind: only.kind === "countertop" ? "countertop" : "cabinet", id: only.id } : null;
      const current = get().selection;
      const same = current?.kind === selection?.kind && current?.id === selection?.id;
      set({ materialSelection: picks, ...(same ? {} : { selection, inspect: NO_INSPECT }) });
    },
    clearMaterialSelection: () => set({ materialSelection: [], selection: null, inspect: NO_INSPECT }),
    setMaterialSelection: (picks) => set({ materialSelection: picks, selection: null, inspect: NO_INSPECT }),
    applyMaterialToSelection: (materialId) => {
      const { catalog, materialSelection, doc } = get();
      const material = findMaterial(catalog, materialId);
      // A filler takes the material of the front next to it.
      const picks = materialSelection.filter((p) => !isFillerId(doc, p.id));
      if (!material || picks.length === 0) return { applied: 0, skipped: materialSelection.length };
      let counts = { applied: 0, skipped: 0 };
      get().apply((d) => {
        const result = applyMaterialToPicks(d, picks, material);
        counts = { applied: result.applied, skipped: result.skipped + materialSelection.length - picks.length };
        return result.doc;
      });
      return counts;
    },
    setRoomMaterial: (key, materialId) => {
      get().apply((d) => setRoomDefault(d, key, materialId));
    },
    setTool: (tool) => set({ tool, placing: null, placingObject: null }),
    updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch, snap: { ...s.settings.snap, ...patch.snap } } })),
    setNotice: (notice) => set({ notice }),

    // ------------------------------------------------------------------------ dragging
    beginDrag: (id, pointer) => {
      const { doc, canEdit, interaction } = get();
      if (!doc || !canEdit || interaction) return;
      const cabinet = doc.cabinets.find((c) => c.id === id);
      const object = cabinet ? undefined : objectsOf(doc).find((o) => o.id === id);
      // A filler stays in its gap: it moves with the cabinets.
      const box = cabinet ? (isFillerItem(cabinet) ? null : cabinetBox(cabinet)) : object ? objectBox(object) : null;
      if (!box) return;
      const center = boxCenter(box);
      set({ interaction: { base: doc, id, kind: cabinet ? "cabinet" : "object", grab: { x: center.x - pointer.x, y: center.y - pointer.y } }, guides: [], liveIssues: [] });
    },

    dragTo: (pointer) => {
      const { interaction, room, settings } = get();
      if (!interaction || !room) return;
      const desired = { x: pointer.x + interaction.grab.x, y: pointer.y + interaction.grab.y };
      let next: LayoutDocument;
      let guides: Guide[];
      if (interaction.kind === "object") {
        const object = objectsOf(interaction.base).find((o) => o.id === interaction.id);
        if (!object) return;
        const snapped = snapObject(room, interaction.base, object, desired, settings.snap);
        next = setObjectPlacement(interaction.base, object.id, snapped.placement);
        guides = snapped.guides;
      } else {
        const cabinet = interaction.base.cabinets.find((c) => c.id === interaction.id);
        if (!cabinet) return;
        const snapped = snapCabinet(room, withoutFillers(interaction.base), cabinet, desired, settings.snap);
        next = setPlacement(interaction.base, cabinet.id, snapped.placement);
        guides = snapped.guides;
      }
      // Fillers are fitted again when the drag ends, so they are not in the way of the cabinet.
      const checked = interaction.kind === "cabinet" ? withoutFillers(next) : next;
      set((s) => ({ doc: next, guides, liveIssues: validateItem(room, checked, interaction.id), revision: next === s.doc ? s.revision : s.revision + 1 }));
    },

    /** Commits the move as one step, or puts the cabinet back when the new position adds problems. */
    endDrag: () => {
      const { interaction, doc: dragged, room, settings, fillers } = get();
      if (!interaction || !dragged || !room) return;
      if (dragged === interaction.base) {
        set({ interaction: null, guides: [], liveIssues: [] });
        return;
      }
      const doc = followFillers(room, interaction.base, dragged, { rules: fillers, makeId: newId });
      const introduced = introducedIssues(room, interaction.base, doc);
      if (introduced.length > 0) {
        set((s) => ({ doc: interaction.base, interaction: null, guides: [], liveIssues: [], revision: s.revision + 1, notice: `Lëvizja u anulua: ${introduced[0].message}` }));
        return;
      }
      const withTops = withAutoCountertops(interaction.base, doc, newId, settings.snap.spacingMm);
      const final = withTops !== doc && introducedIssues(room, interaction.base, withTops).length === 0 ? withTops : doc;
      set((s) => ({
        doc: final,
        revision: final === dragged ? s.revision : s.revision + 1,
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
      if (cabinet) set({ placing: { cabinet, guides: [], issues: [], hasPointer: false }, placingObject: null, selection: null, notice: null });
    },

    startPlacingObject: (catalogId) => {
      const { canEdit, doc, room } = get();
      const c = getCatalogObject(catalogId);
      if (!canEdit || !doc || !room || !c) return;
      const object = newRoomObject(catalogId, newId(), nextObjectName(doc, c), room.doc.ceilingHeightMm);
      if (object) set({ placingObject: { object, guides: [], issues: [], hasPointer: false }, placing: null, selection: null, notice: null });
    },

    movePlacing: (pointer) => {
      const { placing, placingObject, room, doc, settings } = get();
      if (placingObject && room && doc) {
        if (!pointer) {
          set({ placingObject: { ...placingObject, hasPointer: false, guides: [] } });
          return;
        }
        const { placement, guides } = snapObject(room, doc, placingObject.object, pointer, settings.snap);
        const object = { ...placingObject.object, placement };
        set({ placingObject: { object, guides, issues: validateItem(room, addObject(doc, object), object.id), hasPointer: true } });
        return;
      }
      if (!placing || !room || !doc) return;
      if (!pointer) {
        set({ placing: { ...placing, hasPointer: false, guides: [] } });
        return;
      }
      // Fillers give way to a new cabinet.
      const bare = withoutFillers(doc);
      const { placement, guides } = snapCabinet(room, bare, placing.cabinet, pointer, settings.snap);
      const cabinet = { ...placing.cabinet, placement };
      set({ placing: { cabinet, guides, issues: validateItem(room, addCabinet(bare, cabinet), cabinet.id), hasPointer: true } });
    },

    commitPlacing: () => {
      const { placing, placingObject } = get();
      if (placingObject) {
        if (!placingObject.hasPointer) return false;
        if (placingObject.issues.length > 0) {
          set({ notice: `Nuk mund të vendoset këtu: ${placingObject.issues[0].message}` });
          return false;
        }
        const ok = get().apply((d) => addObject(d, placingObject.object));
        if (ok) set({ placingObject: null, selection: { kind: "object", id: placingObject.object.id }, inspect: NO_INSPECT });
        return ok;
      }
      if (!placing?.hasPointer) return false;
      if (placing.issues.length > 0) {
        set({ notice: `Nuk mund të vendoset këtu: ${placing.issues[0].message}` });
        return false;
      }
      const ok = get().apply((d) => addCabinet(d, placing.cabinet));
      if (ok) set({ placing: null, selection: { kind: "cabinet", id: placing.cabinet.id }, inspect: NO_INSPECT });
      return ok;
    },

    cancelPlacing: () => set({ placing: null, placingObject: null }),

    editObject: (id, edit) => void get().apply((d) => updateObject(d, id, edit)),

    addAuto: (source) => {
      const { room, doc, settings } = get();
      const cabinet = cabinetFor(source);
      if (!room || !doc || !cabinet) return false;
      const placement = findFreePlacement(room, doc, cabinet, settings.snap);
      if (!placement) {
        set({ notice: `Nuk ka vend të lirë përgjatë mureve për "${cabinet.name}". Tërhiqe në dhomë ose liro vend.` });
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
      if (selection?.kind === "object") {
        apply((d) => updateObject(d, selection.id, (o) => ({ ...o, placement: rotateObject(o, deltaDeg) })));
        return;
      }
      if (selection?.kind !== "cabinet" || isFillerId(get().doc, selection.id)) return;
      apply((d) => updateCabinet(d, selection.id, (c) => ({ ...c, placement: rotateCabinet(c, deltaDeg) })));
    },

    duplicateSelected: () => {
      const { selection, apply, settings } = get();
      if ((selection?.kind !== "cabinet" && selection?.kind !== "object") || isFillerId(get().doc, selection.id)) return;
      const id = newId();
      const ok =
        selection.kind === "object"
          ? apply((d) => duplicateObject(d, selection.id, id, settings.snap.spacingMm))
          : apply((d) => duplicateCabinet(d, selection.id, id, settings.snap.spacingMm)?.layout ?? d);
      if (ok) set({ selection: { kind: selection.kind, id }, inspect: NO_INSPECT });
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
        if (c && !isFillerItem(c)) apply((d) => setPlacement(d, c.id, { ...c.placement, xMm: c.placement.xMm + dx, yMm: c.placement.yMm + dy }));
      } else if (selection.kind === "object") {
        const o = objectsOf(doc).find((x) => x.id === selection.id);
        if (o) apply((d) => setObjectPlacement(d, o.id, { ...o.placement, xMm: o.placement.xMm + dx, yMm: o.placement.yMm + dy }));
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
      if (!ok && !get().notice) set({ notice: "Banakët tashmë përputhen me kutitë poshtë." });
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
        const objects = { ...s.baseline.objects };
        for (const c of sent.cabinets) if (result.cabinets[c.id]) cabinets[c.id] = { updatedAt: result.cabinets[c.id], snapshot: c };
        for (const t of sent.countertops) if (result.countertops[t.id]) countertops[t.id] = { updatedAt: result.countertops[t.id], snapshot: t };
        for (const o of objectsOf(sent)) if (result.objects?.[o.id]) objects[o.id] = { updatedAt: result.objects[o.id], snapshot: o };
        for (const id of deleted.cabinets) delete cabinets[id];
        for (const id of deleted.countertops) delete countertops[id];
        for (const id of deleted.objects ?? []) delete objects[id];
        const materialDefaults = sent.materialDefaults ?? s.baseline.materialDefaults;
        const gone = new Set(deleted.cabinets);
        return {
          baseline: { cabinets, countertops, objects, materialDefaults },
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
  const objects = objectsOf(doc);
  const objectIds = new Set(objects.map((o) => o.id));
  const objectBaseline = s.baseline.objects ?? {};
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
    objects: objects.map((o) => {
      const b = objectBaseline[o.id];
      const { id, catalogId, name, placement, allowOverlap } = o;
      return { id, catalogId, name, placement, allowOverlap, expectedUpdatedAt: b?.updatedAt ?? null, changed: !b || b.snapshot !== o };
    }),
    deletedObjectIds: Object.entries(objectBaseline).filter(([id, b]) => b.snapshot && !objectIds.has(id)).map(([id]) => id),
    materialDefaults: doc.materialDefaults ?? {},
    materialDefaultsChanged: (doc.materialDefaults ?? {}) !== (s.baseline.materialDefaults ?? {}),
  };
}
