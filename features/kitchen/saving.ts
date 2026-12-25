"use client";

import { useEffect } from "react";

import { validateLayout } from "@/features/furniture/layout/collision";
import { selectIsDirty as layoutIsDirty, useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { saveLayoutNow } from "@/features/furniture/editor/use-layout-persistence";
import { validateRoom } from "@/features/rooms/calculations/validation";
import { saveRoomNow } from "@/features/rooms/hooks/use-room-persistence";
import { selectIsDirty as roomIsDirty, useRoomEditor } from "@/features/rooms/store/editor-store";

import { createKitchenRoom, kitchenRoomVersion } from "./actions";
import { WIZARD_LABELS as L } from "./labels";
import { stepPath } from "./steps";
import { useKitchenWizard } from "./store";

const DRAFT_DELAY_MS = 1200;
const WAIT_MS = 80;
const MAX_ROUNDS = 100;

let creating: Promise<boolean> | null = null;

/** Creates the room of a new kitchen once; edits made while the request runs are kept and saved afterwards. */
export function ensureRoom(): Promise<boolean> {
  if (!useKitchenWizard.getState().draft) return Promise.resolve(true);
  creating ??= create().finally(() => {
    creating = null;
  });
  return creating;
}

async function create(): Promise<boolean> {
  const { doc, revision, canEdit } = useRoomEditor.getState();
  if (!doc || !canEdit || validateRoom(doc).length > 0) return false;
  useRoomEditor.getState().markSaving();
  const result = await createKitchenRoom(doc).catch(() => ({ error: L.errors.failed }));
  if ("error" in result) {
    useRoomEditor.getState().markSaveError(result.error);
    return false;
  }
  if ("createdId" in result) {
    window.location.assign(stepPath(doc.projectId, result.createdId, "dhoma"));
    return false;
  }
  const { doc: saved, updatedAt } = result;
  useRoomEditor.setState((s) => ({ doc: s.doc && { ...s.doc, id: saved.id }, past: [], future: [] }));
  useRoomEditor.getState().markSaved(revision, updatedAt);
  useKitchenWizard.getState().patch({ draft: false, roomId: saved.id });
  return true;
}

let versionSync: Promise<void> | null = null;

/** Takes over the room's new version after a layout save wrote the room row, so the next room save is not a conflict. */
export function useRoomVersionSync() {
  useEffect(
    () =>
      useLayoutEditor.subscribe((s, prev) => {
        if (!s.doc || s.save.status !== "saved" || s.baseline === prev.baseline) return;
        if (JSON.stringify(s.baseline.materialDefaults) === JSON.stringify(prev.baseline.materialDefaults)) return;
        versionSync = kitchenRoomVersion(s.doc.projectId, s.doc.roomId)
          .then((updatedAt) => {
            if (updatedAt) useRoomEditor.setState({ baseUpdatedAt: updatedAt });
          })
          .catch(() => {});
      }),
    [],
  );
}

const pause = () => new Promise((resolve) => window.setTimeout(resolve, WAIT_MS));

async function settle(isDirty: () => boolean, status: () => string, save: () => Promise<void>): Promise<boolean> {
  for (let round = 0; round < MAX_ROUNDS; round++) {
    if (!isDirty()) return true;
    const wasSaving = status() === "saving";
    await save();
    if (!isDirty()) return true;
    if (!wasSaving && status() !== "saving") return false;
    await pause();
  }
  return false;
}

/** Saves the room, then the furniture (which the server checks against the saved room). */
export async function flushKitchen(): Promise<boolean> {
  if (!(await ensureRoom())) return false;
  await versionSync;
  const room = await settle(() => roomIsDirty(useRoomEditor.getState()), () => useRoomEditor.getState().save.status, saveRoomNow);
  if (!room || !useLayoutEditor.getState().doc) return room;
  const saved = await settle(() => layoutIsDirty(useLayoutEditor.getState()), () => useLayoutEditor.getState().save.status, saveLayoutNow);
  await versionSync;
  return saved;
}

/** Creates the room of a new kitchen shortly after the first change. */
export function useDraftAutosave() {
  const draft = useKitchenWizard((s) => s.draft);
  const dirty = useRoomEditor(roomIsDirty);
  const revision = useRoomEditor((s) => s.revision);
  useEffect(() => {
    if (!draft || !dirty) return;
    const timer = window.setTimeout(() => void ensureRoom(), DRAFT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [draft, dirty, revision]);
}

export type SaveLabel = { text: string; problem: boolean };

/** One line for both documents; messages of the editors themselves are for the professional screens. */
export function useSaveLabel(canEdit: boolean): SaveLabel {
  const draft = useKitchenWizard((s) => s.draft);
  const room = useRoomEditor((s) => s.save.status);
  const layout = useLayoutEditor((s) => s.save.status);
  const roomDirty = useRoomEditor(roomIsDirty);
  const layoutDirty = useLayoutEditor(layoutIsDirty);
  const invalid = useRoomEditor((s) => s.interaction === null && roomIsDirty(s) && s.doc !== null && validateRoom(s.doc).length > 0);
  const layoutInvalid = useLayoutEditor((s) => layoutIsDirty(s) && s.doc !== null && s.room !== null && validateLayout(s.room, s.doc).length > 0);
  if (!canEdit) return { text: L.readOnly, problem: false };
  if (room === "conflict" || layout === "conflict") return { text: L.save.conflict, problem: true };
  if (invalid || layoutInvalid) return { text: L.save.invalid, problem: true };
  if ((room === "error" && (roomDirty || draft)) || (layout === "error" && layoutDirty)) return { text: L.save.error, problem: true };
  if (room === "saving" || layout === "saving" || roomDirty || layoutDirty) return { text: L.save.saving, problem: false };
  return { text: draft ? L.save.draft : L.save.saved, problem: false };
}
