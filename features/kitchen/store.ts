import { create } from "zustand";

import { EMPTY_RECORD, parseRecord, type KitchenRecord } from "./record";

/** State of the kitchen wizard that is not part of the saved room or layout. */
type KitchenWizardState = {
  /** The kitchen has no room row yet: it is created by the first change or by "Vazhdo". */
  draft: boolean;
  /** Which kitchen the editor stores hold: the room id, or the project id for a new one. */
  loaded: string | null;
  roomId: string | null;
  /** Choices of step 3. */
  record: KitchenRecord;
  reset: (roomId: string | null) => void;
  patch: (patch: Partial<Pick<KitchenWizardState, "draft" | "loaded" | "roomId" | "record">>) => void;
};

/** The choices are kept in this browser, so the step still says what changed when it is reopened. */
const recordKey = (roomId: string) => `kitchen:${roomId}:fitted`;

function readRecord(roomId: string | null): KitchenRecord {
  try {
    return roomId ? parseRecord(localStorage.getItem(recordKey(roomId))) : EMPTY_RECORD;
  } catch {
    return EMPTY_RECORD;
  }
}

function writeRecord(roomId: string, record: KitchenRecord) {
  try {
    localStorage.setItem(recordKey(roomId), JSON.stringify(record));
  } catch {
    // Storage blocked: the list is a convenience only.
  }
}

export const useKitchenWizard = create<KitchenWizardState>()((set, get) => ({
  draft: false,
  loaded: null,
  roomId: null,
  record: EMPTY_RECORD,
  reset: (roomId) => set({ record: readRecord(roomId), loaded: null, roomId, draft: roomId === null }),
  patch: (patch) => {
    set(patch);
    const { roomId } = get();
    if (roomId && patch.record) writeRecord(roomId, patch.record);
  },
}));
