import { create } from "zustand";

import type { FitChange } from "@/lib/kitchen/fit-changes";
import type { KitchenFinishes } from "@/lib/kitchen/finishes";
import type { Pins } from "@/lib/kitchen/wall-sets";
import type { KitchenShape } from "@/lib/templates/types";

/** Choices of the kitchen wizard that are not part of the saved room or layout. */
type KitchenWizardState = {
  /** The kitchen has no room row yet: it is created by the first change or by "Vazhdo". */
  draft: boolean;
  /** Which kitchen the editor stores hold: the room id, or the project id for a new one. */
  loaded: string | null;
  roomId: string | null;
  shape: KitchenShape | null;
  pins: Pins;
  finishes: Partial<KitchenFinishes>;
  /** The ready-made kitchen that was put in the room last, and what was changed for it. */
  fitted: { templateId: string; changes: FitChange[] } | null;
  reset: (roomId: string | null) => void;
  patch: (patch: Partial<Pick<KitchenWizardState, "draft" | "loaded" | "roomId" | "shape" | "pins" | "finishes" | "fitted">>) => void;
};

const initial = { shape: null, pins: {}, finishes: {}, fitted: null };

export const useKitchenWizard = create<KitchenWizardState>()((set) => ({
  draft: false,
  loaded: null,
  roomId: null,
  ...initial,
  reset: (roomId) => set({ ...initial, loaded: null, roomId, draft: roomId === null }),
  patch: (patch) => set(patch),
}));
