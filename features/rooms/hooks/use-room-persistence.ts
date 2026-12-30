"use client";

import { useEffect, useMemo } from "react";

import { saveRoomLayout } from "../actions/room-actions";
import { validateRoom } from "../calculations/validation";
import { selectIsDirty, useRoomEditor } from "../store/editor-store";
import type { RoomDocument } from "../types";

export const AUTOSAVE_DELAY_MS = 1500;

let inFlight = false;

/** Saves the current document if it is dirty and valid. Safe to call repeatedly (one request at a time). */
export async function saveRoomNow(): Promise<void> {
  const state = useRoomEditor.getState();
  const { doc, revision, baseUpdatedAt } = state;
  if (!doc || !state.canEdit || inFlight || state.interaction || state.save.status === "conflict") return;
  if (!selectIsDirty(state)) return;
  const issues = validateRoom(doc);
  if (issues.length > 0) {
    // Shown as "fix N problems" in the toolbar; saving resumes once the room is valid again.
    state.setNotice(`Nuk u ruajt: ${issues[0].message}`);
    return;
  }

  inFlight = true;
  state.markSaving();
  try {
    const result = await saveRoomLayout({ expectedUpdatedAt: baseUpdatedAt, doc });
    if ("updatedAt" in result) {
      useRoomEditor.getState().markSaved(revision, result.updatedAt);
      if (!selectIsDirty(useRoomEditor.getState())) clearBackup(doc.id);
    } else {
      useRoomEditor.getState().markSaveError(result.error, result.conflict);
    }
  } catch {
    useRoomEditor.getState().markSaveError("Serveri nuk u arrit. Ndryshimet mbeten në këtë shfletues.");
  } finally {
    inFlight = false;
  }
  // Changes made while saving are saved by the next autosave tick.
}

/** Debounced autosave: runs after edits settle, never during a drag, never for invalid rooms. */
export function useAutosave() {
  const revision = useRoomEditor((s) => s.revision);
  const dirty = useRoomEditor(selectIsDirty);
  const dragging = useRoomEditor((s) => s.interaction !== null);
  const status = useRoomEditor((s) => s.save.status);
  const canEdit = useRoomEditor((s) => s.canEdit);
  const doc = useRoomEditor((s) => s.doc);
  const valid = useMemo(() => (doc ? validateRoom(doc).length === 0 : false), [doc]);

  useEffect(() => {
    if (!canEdit || !dirty || !valid || dragging || status === "saving" || status === "conflict") return;
    const timer = window.setTimeout(() => void saveRoomNow(), AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [revision, dirty, valid, dragging, status, canEdit]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);
}

// ---------------------------------------------------------------------------- local recovery copy

type Backup = { baseUpdatedAt: string; doc: RoomDocument; savedAt: string };
const backupKey = (roomId: string) => `furniflow:room-backup:${roomId}`;

export function readBackup(roomId: string): Backup | null {
  try {
    const raw = window.localStorage.getItem(backupKey(roomId));
    return raw ? (JSON.parse(raw) as Backup) : null;
  } catch {
    return null;
  }
}

/** The room row got a new version without a change of the room itself: the copy still belongs to it. */
export function moveBackup(roomId: string, from: string, to: string) {
  const backup = readBackup(roomId);
  if (backup?.baseUpdatedAt !== from) return;
  try {
    window.localStorage.setItem(backupKey(roomId), JSON.stringify({ ...backup, baseUpdatedAt: to }));
  } catch {
    // Quota or privacy mode: recovery is best effort.
  }
}

export function clearBackup(roomId: string) {
  try {
    window.localStorage.removeItem(backupKey(roomId));
  } catch {
    // Storage unavailable: nothing to clear.
  }
}

/** Keeps a copy of unsaved changes in localStorage so they survive a crash or closed tab. */
export function useLocalBackup() {
  const doc = useRoomEditor((s) => s.doc);
  const dirty = useRoomEditor(selectIsDirty);
  const dragging = useRoomEditor((s) => s.interaction !== null);
  const baseUpdatedAt = useRoomEditor((s) => s.baseUpdatedAt);

  useEffect(() => {
    if (!doc || !dirty || dragging) return;
    const timer = window.setTimeout(() => {
      try {
        const backup: Backup = { baseUpdatedAt, doc, savedAt: new Date().toISOString() };
        window.localStorage.setItem(backupKey(doc.id), JSON.stringify(backup));
      } catch {
        // Quota or privacy mode: recovery is best effort.
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [doc, dirty, dragging, baseUpdatedAt]);
}
