import type { CabinetConfig, RoomMaterialDefaults } from "@/engines/cabinet";
import type { LayoutDocument } from "@/features/furniture/layout/types";

/** Quick finishes of the kitchen wizard: catalog material ids plus the swatch colour shown on the chip. */

export type SwatchId = "walnut" | "white" | "anthracite" | "sage" | "grey" | "oak";
export type WorktopId = "marvel" | "oak" | "beton" | "fossil" | "anthracite";
export type HandleId = "none" | "bar" | "steel";

type Finish<T extends string> = { id: T; label: string; color: string; materialId: string };

export const FRONT_FINISHES: readonly Finish<SwatchId>[] = [
  { id: "walnut", label: "Arra", color: "#5a3a24", materialId: "preview:walnut" },
  { id: "white", label: "E bardhë", color: "#f2f0ea", materialId: "preview:white" },
  { id: "anthracite", label: "Antracit", color: "#3a3c40", materialId: "preview:anthracite" },
  { id: "sage", label: "Gjelbër", color: "#6b7558", materialId: "preview:sage" },
  { id: "grey", label: "Gri", color: "#8c8f8e", materialId: "preview:light-grey" },
  { id: "oak", label: "Lis", color: "#c49a6c", materialId: "preview:oak" },
];

export const WORKTOP_FINISHES: readonly Finish<WorktopId>[] = [
  { id: "marvel", label: "Marvel", color: "#ecebe7", materialId: "punetoria:evora-marvel" },
  { id: "oak", label: "Lisi", color: "#c99a63", materialId: "preview:oak" },
  { id: "beton", label: "Beton", color: "#9b9890", materialId: "punetoria:evora-beton" },
  { id: "fossil", label: "Belgian Fossil", color: "#29282a", materialId: "punetoria:evora-belgian-fossil" },
  { id: "anthracite", label: "Antracit", color: "#54504d", materialId: "punetoria:evora-desert-anthracite" },
];

/** Inox has no catalog material yet, so it is stored as the handle's finish colour. */
export const HANDLE_FINISHES: readonly { id: HandleId; label: string; color: string; type: CabinetConfig["handle"]["type"]; finishColor: string | null }[] = [
  { id: "none", label: "Pa doreza", color: "#1c1b19", type: "edge-profile", finishColor: null },
  { id: "bar", label: "Shufër e zezë", color: "#1c1b19", type: "bar", finishColor: "#1e1e1e" },
  { id: "steel", label: "Inoks", color: "#b8bbbe", type: "bar", finishColor: "#b8bbbe" },
];

export type KitchenFinishes = { fronts: SwatchId; worktop: WorktopId; handle: HandleId };

const front = (id: SwatchId) => FRONT_FINISHES.find((f) => f.id === id)!;
const worktop = (id: WorktopId) => WORKTOP_FINISHES.find((f) => f.id === id)!;

export function withHandle(config: CabinetConfig, id: HandleId): CabinetConfig {
  const finish = HANDLE_FINISHES.find((h) => h.id === id)!;
  if (config.handle.type === "none") return config;
  const colors = { ...config.colors };
  delete colors.handle;
  if (finish.finishColor) colors.handle = finish.finishColor;
  const hardwareStyle = config.hardwareStyle && { ...config.hardwareStyle, handle: undefined };
  return { ...config, handle: { ...config.handle, type: finish.type }, colors, ...(hardwareStyle ? { hardwareStyle } : {}) };
}

export function handleOf(config: CabinetConfig): HandleId | null {
  if (config.handle.type === "edge-profile") return "none";
  if (config.handle.type !== "bar") return null;
  return HANDLE_FINISHES.find((h) => h.type === "bar" && h.finishColor === config.colors.handle)?.id ?? null;
}

export function applyFinishes(layout: LayoutDocument, patch: Partial<KitchenFinishes>): LayoutDocument {
  const materialDefaults: RoomMaterialDefaults = { ...layout.materialDefaults };
  if (patch.fronts) materialDefaults.front = front(patch.fronts).materialId;
  if (patch.worktop) materialDefaults.countertop = worktop(patch.worktop).materialId;
  const handle = patch.handle;
  return {
    ...layout,
    materialDefaults,
    // A new choice for the whole kitchen replaces what single cabinets or countertops had.
    countertops: patch.worktop ? layout.countertops.map((t) => (t.materialId ? { ...t, materialId: null } : t)) : layout.countertops,
    cabinets: layout.cabinets.map((c) => {
      let config = c.config;
      if (patch.fronts && (config.materials.front || config.materials.door || config.materials.drawerFront || config.cabinetMaterial)) {
        config = { ...config, cabinetMaterial: null, materials: { ...config.materials, front: null, door: null, drawerFront: null } };
      }
      if (handle) config = withHandle(config, handle);
      return config === c.config ? c : { ...c, config };
    }),
  };
}

/** Finishes the layout has now; null when they are not one of the quick choices. */
export function currentFinishes(layout: LayoutDocument): { fronts: SwatchId | null; worktop: WorktopId | null; handle: HandleId | null } {
  const d = layout.materialDefaults ?? {};
  const withHandles = layout.cabinets.find((c) => c.config.handle.type !== "none");
  return {
    fronts: FRONT_FINISHES.find((f) => f.materialId === d.front)?.id ?? null,
    worktop: WORKTOP_FINISHES.find((f) => f.materialId === d.countertop)?.id ?? null,
    handle: withHandles ? handleOf(withHandles.config) : null,
  };
}

/** The quick choices the layout has now, for carrying them into a new fit. */
export function keptFinishes(layout: LayoutDocument): Partial<KitchenFinishes> {
  return Object.fromEntries(Object.entries(currentFinishes(layout)).filter(([, v]) => v !== null));
}

export const frontColor = (materialId: string | null | undefined) => FRONT_FINISHES.find((f) => f.materialId === materialId)?.color ?? null;
