import { createDefaultConfig, resolveFinishColor, resolveMaterialId, type CabinetCategory, type CabinetConfig, type CabinetTypeId, type MaterialSlot } from "@/engines/cabinet";
import { categoryOf } from "@/features/furniture/layout/placement";

/** What fillers, end panels and dishwasher fronts take from the cabinet beside them. */

const TYPES: Record<CabinetCategory, CabinetTypeId> = { base: "base_filler", wall: "wall_filler", tall: "tall_filler" };

export const frontSlot = (config: CabinetConfig): MaterialSlot =>
  config.sections.some((s) => s.front === "doors" || s.front === "flap") ? "door" : config.sections.some((s) => s.front === "drawers") ? "drawerFront" : "front";

export function fillerConfig(source: CabinetConfig, id: string, width: number, filler: NonNullable<CabinetConfig["filler"]>): CabinetConfig {
  const base = createDefaultConfig(TYPES[categoryOf(source)], id);
  const slot = frontSlot(source);
  const colors = { front: resolveFinishColor(source, slot), body: resolveFinishColor(source, "body") };
  return {
    ...base,
    profileId: source.profileId,
    width,
    height: source.height,
    depth: source.depth,
    boardThickness: source.boardThickness,
    backThickness: source.backThickness,
    frontThickness: source.frontThickness,
    frontMounting: source.frontMounting,
    base: { ...source.base },
    edgeBanding: { ...source.edgeBanding },
    filler,
    cabinetMaterial: source.cabinetMaterial,
    materials: { ...base.materials, front: resolveMaterialId(source, slot), body: resolveMaterialId(source, "body"), edgeBanding: source.materials.edgeBanding },
    colors: { ...(colors.front ? { front: colors.front } : {}), ...(colors.body ? { body: colors.body } : {}) },
  };
}
