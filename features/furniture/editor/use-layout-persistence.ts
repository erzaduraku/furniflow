"use client";

import { useEffect, useMemo } from "react";

import { saveFurnitureLayout } from "../actions/layout-actions";
import { EDITOR_LABELS } from "../labels";
import { validateLayout } from "../layout/collision";
import { buildSavePayload, selectIsDirty, useLayoutEditor } from "./layout-store";

export const AUTOSAVE_DELAY_MS = 1500;
const WAIT_MS = 80;
const MAX_ROUNDS = 100;

let inFlight = false;

/** Saves the layout if it is dirty and valid. One request at a time; changes made meanwhile are saved by the next run. */
export async function saveLayoutNow(): Promise<void> {
  const state = useLayoutEditor.getState();
  const { doc, room, revision } = state;
  if (!doc || !room || !state.canEdit || inFlight || state.interaction || state.save.status === "conflict") return;
  if (!selectIsDirty(state)) return;
  const issues = validateLayout(room, doc);
  if (issues.length > 0) {
    state.setNotice(EDITOR_LABELS.notSaved(issues[0].message));
    return;
  }
  const payload = buildSavePayload(state);
  if (!payload) return;

  inFlight = true;
  state.markSaving();
  try {
    const result = await saveFurnitureLayout(payload);
    if ("cabinets" in result) {
      useLayoutEditor.getState().markSaved(revision, doc, result, { cabinets: payload.deletedCabinetIds, countertops: payload.deletedCountertopIds, objects: payload.deletedObjectIds });
    } else {
      useLayoutEditor.getState().markSaveError(result.error, result.conflict);
    }
  } catch {
    useLayoutEditor.getState().markSaveError("Serveri nuk u arrit. Ndryshimet mbeten në këtë skedë; ruajtja provohet përsëri.");
  } finally {
    inFlight = false;
  }
}

const pause = () => new Promise((resolve) => window.setTimeout(resolve, WAIT_MS));

/** Saves until nothing is left unsaved, waiting for a request that is already running. False when something could not be saved. */
export async function settle(isDirty: () => boolean, status: () => string, save: () => Promise<void>): Promise<boolean> {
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

/** Saves the last edits of the layout before leaving the editor. */
export const flushLayout = () => settle(() => selectIsDirty(useLayoutEditor.getState()), () => useLayoutEditor.getState().save.status, saveLayoutNow);

/** Debounced autosave: after edits settle, never while dragging or placing, never with problems in the layout. */
export function useLayoutAutosave() {
  const revision = useLayoutEditor((s) => s.revision);
  const dirty = useLayoutEditor(selectIsDirty);
  const busy = useLayoutEditor((s) => s.interaction !== null);
  const status = useLayoutEditor((s) => s.save.status);
  const canEdit = useLayoutEditor((s) => s.canEdit);
  const doc = useLayoutEditor((s) => s.doc);
  const room = useLayoutEditor((s) => s.room);
  const valid = useMemo(() => (doc && room ? validateLayout(room, doc).length === 0 : false), [doc, room]);

  useEffect(() => {
    if (!canEdit || !dirty || !valid || busy || status === "saving" || status === "conflict") return;
    // A failed save is retried after a longer pause.
    const timer = window.setTimeout(() => void saveLayoutNow(), status === "error" ? AUTOSAVE_DELAY_MS * 4 : AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [revision, dirty, valid, busy, status, canEdit]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);
}
