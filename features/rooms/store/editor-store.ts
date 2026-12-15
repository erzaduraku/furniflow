import { create } from "zustand";

import { fitBounds, type Size, type Viewport } from "../calculations/coordinates";
import { roomBounds } from "../calculations/geometry";
import { newIssues, validateRoom } from "../calculations/validation";
import { pruneSelection } from "../editor/document-ops";
import type { ToolId } from "../tools/tool-config";
import type { Point, RoomDocument, SelectionItem } from "../types";

// Persisted room data (`doc`) is kept apart from UI state. History stores immutable document snapshots
// (structural sharing keeps them cheap): every committed edit pushes the previous document.

export const HISTORY_LIMIT = 100;

export type SaveStatus = "idle" | "saving" | "saved" | "error" | "conflict";

export type EditorSettings = { showGrid: boolean; snap: boolean; gridMm: number; showMeasurements: boolean };

type Interaction = { base: RoomDocument };

export type EditorState = {
  // ---- persisted data
  doc: RoomDocument | null;
  /** `rooms.updated_at` the document is based on (optimistic concurrency token). */
  baseUpdatedAt: string;
  canEdit: boolean;
  // ---- history
  past: RoomDocument[];
  future: RoomDocument[];
  /** Increments on every document change; `savedRevision` marks the last saved one. */
  revision: number;
  savedRevision: number;
  interaction: Interaction | null;
  // ---- UI state
  selection: SelectionItem[];
  tool: ToolId;
  draft: Point[];
  viewport: Viewport;
  stageSize: Size;
  settings: EditorSettings;
  save: { status: SaveStatus; message: string | null };
  notice: string | null;
  /** Unsaved changes found in this browser (local backup) that the user can restore. */
  recovery: { doc: RoomDocument; savedAt: string } | null;

  load: (doc: RoomDocument, updatedAt: string, canEdit: boolean) => void;
  /** Applies an edit as one undoable step. Returns false when nothing changed or editing is not allowed. */
  apply: (edit: (doc: RoomDocument) => RoomDocument, options?: { reject?: "new-issues" }) => boolean;
  beginInteraction: () => void;
  updateInteraction: (edit: (base: RoomDocument) => RoomDocument) => void;
  endInteraction: () => void;
  cancelInteraction: () => void;
  undo: () => void;
  redo: () => void;
  setSelection: (items: SelectionItem[]) => void;
  toggleSelection: (item: SelectionItem) => void;
  setTool: (tool: ToolId) => void;
  setDraft: (points: Point[]) => void;
  setViewport: (viewport: Viewport) => void;
  setStageSize: (size: Size) => void;
  fitToScreen: () => void;
  updateSettings: (patch: Partial<EditorSettings>) => void;
  setNotice: (message: string | null) => void;
  setRecovery: (recovery: EditorState["recovery"]) => void;
  markSaving: () => void;
  markSaved: (revision: number, updatedAt: string) => void;
  markSaveError: (message: string, conflict?: boolean) => void;
};

const DEFAULT_SETTINGS: EditorSettings = { showGrid: true, snap: true, gridMm: 50, showMeasurements: true };

const initialState = {
  doc: null,
  baseUpdatedAt: "",
  canEdit: false,
  past: [],
  future: [],
  revision: 0,
  savedRevision: 0,
  interaction: null,
  selection: [],
  tool: "select" as ToolId,
  draft: [],
  viewport: { scale: 0.1, x: 40, y: 40 },
  stageSize: { width: 0, height: 0 },
  settings: DEFAULT_SETTINGS,
  save: { status: "idle" as SaveStatus, message: null },
  notice: null,
  recovery: null,
};

const pushPast = (past: RoomDocument[], doc: RoomDocument) => [...past, doc].slice(-HISTORY_LIMIT);

export const useRoomEditor = create<EditorState>()((set, get) => ({
  ...initialState,

  load: (doc, updatedAt, canEdit) =>
    set({ ...initialState, settings: get().settings, stageSize: get().stageSize, doc, baseUpdatedAt: updatedAt, canEdit }),

  apply: (edit, options) => {
    const { doc, canEdit, interaction } = get();
    if (!doc || !canEdit || interaction) return false;
    const next = edit(doc);
    if (next === doc) return false;
    if (options?.reject === "new-issues") {
      const introduced = newIssues(validateRoom(doc), validateRoom(next));
      if (introduced.length > 0) {
        set({ notice: introduced[0].message });
        return false;
      }
    }
    set((s) => ({
      doc: next,
      past: pushPast(s.past, doc),
      future: [],
      revision: s.revision + 1,
      selection: pruneSelection(next, s.selection),
      notice: null,
    }));
    return true;
  },

  beginInteraction: () => {
    const { doc, canEdit } = get();
    if (doc && canEdit) set({ interaction: { base: doc } });
  },

  updateInteraction: (edit) => {
    const { interaction, doc } = get();
    if (!interaction || !doc) return;
    const next = edit(interaction.base);
    if (next !== doc) set((s) => ({ doc: next, revision: s.revision + 1 }));
  },

  /** Commits a drag as one history step, or rolls it back when it would introduce invalid geometry. */
  endInteraction: () => {
    const { interaction, doc } = get();
    if (!interaction || !doc) return;
    if (doc === interaction.base) {
      set({ interaction: null });
      return;
    }
    const introduced = newIssues(validateRoom(interaction.base), validateRoom(doc));
    if (introduced.length > 0) {
      set((s) => ({ doc: interaction.base, interaction: null, revision: s.revision + 1, notice: introduced[0].message }));
      return;
    }
    set((s) => ({ interaction: null, past: pushPast(s.past, interaction.base), future: [], notice: null }));
  },

  cancelInteraction: () => {
    const { interaction } = get();
    if (interaction) set((s) => ({ doc: interaction.base, interaction: null, revision: s.revision + 1 }));
  },

  undo: () => {
    const { past, doc, interaction } = get();
    if (!doc || past.length === 0 || interaction) return;
    const previous = past[past.length - 1];
    set((s) => ({
      doc: previous,
      past: s.past.slice(0, -1),
      future: [doc, ...s.future],
      revision: s.revision + 1,
      selection: pruneSelection(previous, s.selection),
    }));
  },

  redo: () => {
    const { future, doc, interaction } = get();
    if (!doc || future.length === 0 || interaction) return;
    const next = future[0];
    set((s) => ({
      doc: next,
      past: pushPast(s.past, doc),
      future: s.future.slice(1),
      revision: s.revision + 1,
      selection: pruneSelection(next, s.selection),
    }));
  },

  setSelection: (items) => set({ selection: items }),
  toggleSelection: (item) =>
    set((s) => {
      const exists = s.selection.some((x) => x.kind === item.kind && x.id === item.id);
      return { selection: exists ? s.selection.filter((x) => !(x.kind === item.kind && x.id === item.id)) : [...s.selection, item] };
    }),
  setTool: (tool) => set({ tool, draft: [], notice: null }),
  setDraft: (draft) => set({ draft }),
  setViewport: (viewport) => set({ viewport }),
  setStageSize: (stageSize) => set({ stageSize }),
  fitToScreen: () => {
    const { doc, stageSize } = get();
    const bounds = doc && roomBounds(doc.walls);
    if (!bounds || stageSize.width === 0) return;
    set({ viewport: fitBounds(bounds, stageSize) });
  },
  updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
  setNotice: (notice) => set({ notice }),
  setRecovery: (recovery) => set({ recovery }),

  markSaving: () => set({ save: { status: "saving", message: null } }),
  markSaved: (revision, updatedAt) =>
    set((s) => ({
      baseUpdatedAt: updatedAt,
      savedRevision: Math.max(s.savedRevision, revision),
      save: { status: "saved", message: null },
    })),
  markSaveError: (message, conflict = false) => set({ save: { status: conflict ? "conflict" : "error", message } }),
}));

export const selectIsDirty = (s: EditorState) => s.revision !== s.savedRevision;
