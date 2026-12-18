import type { CabinetConfig, MaterialSlot, RoomMaterialDefaults, RoomMaterialKey } from "@/engines/cabinet";

import type { CatalogMaterial } from "../materials/catalog";
import { isMaterialValidFor, type MaterialRole } from "../materials/validity";
import type { LayoutDocument, MaterialPick } from "./types";

/** Which part of a cabinet a clicked slot belongs to for Ctrl/Cmd + click (other boards pick the whole cabinet). */
export function partRoleOfSlot(slot: MaterialSlot | null): "front" | "body" | null {
  if (slot === "front" || slot === "door" || slot === "drawerFront") return "front";
  if (slot === "body" || slot === "side") return "body";
  return null;
}

/** Roles a pick accepts: a whole cabinet takes boards (cabinet override) or metal (handles). */
export function pickRoles(pick: MaterialPick): MaterialRole[] {
  if (pick.kind === "cabinet") return ["front", "body", "handle"];
  if (pick.kind === "part") return [pick.part];
  return ["countertop"];
}

export function canApplyTo(pick: MaterialPick, material: Pick<CatalogMaterial, "category" | "roughness">): boolean {
  return pickRoles(pick).some((role) => isMaterialValidFor(role, material));
}

export const samePick = (a: MaterialPick, b: MaterialPick) =>
  a.kind === b.kind && a.id === b.id && (a.kind !== "part" || (b.kind === "part" && a.part === b.part));

/** Adds the pick, or removes it when it is already selected (Ctrl/Cmd + click). */
export function togglePick(picks: MaterialPick[], pick: MaterialPick): MaterialPick[] {
  return picks.some((p) => samePick(p, pick)) ? picks.filter((p) => !samePick(p, pick)) : [...picks, pick];
}

/** Drops picks whose cabinet or countertop is no longer in the layout (after undo, delete, …). */
export function prunePicks(doc: LayoutDocument, picks: MaterialPick[]): MaterialPick[] {
  if (picks.length === 0) return picks;
  const cabinets = new Set(doc.cabinets.map((c) => c.id));
  const tops = new Set(doc.countertops.map((t) => t.id));
  const kept = picks.filter((p) => (p.kind === "countertop" ? tops.has(p.id) : cabinets.has(p.id)));
  return kept.length === picks.length ? picks : kept;
}

const PART_SLOTS: Record<"front" | "body", { set: MaterialSlot; clear: MaterialSlot[] }> = {
  // The part's own slot wins over the slots that inherit from it, so those are cleared to show the new material.
  front: { set: "front", clear: ["door", "drawerFront"] },
  body: { set: "body", clear: ["side"] },
};

function withSlot(config: CabinetConfig, part: "front" | "body", materialId: string): CabinetConfig {
  const { set, clear } = PART_SLOTS[part];
  const materials = { ...config.materials, [set]: materialId };
  const colors = { ...config.colors };
  for (const slot of [set, ...clear]) delete colors[slot];
  for (const slot of clear) materials[slot] = null;
  return { ...config, materials, colors };
}

/**
 * Puts one material on every pick it suits, as a new document (one undo step for the caller). Picks it does not
 * suit (e.g. ceramic on a cabinet) are left unchanged and counted in `skipped`.
 */
export function applyMaterialToPicks(
  doc: LayoutDocument,
  picks: MaterialPick[],
  material: Pick<CatalogMaterial, "id" | "category" | "roughness">,
): { doc: LayoutDocument; applied: number; skipped: number } {
  let applied = 0;
  let skipped = 0;
  const configs = new Map<string, CabinetConfig>();
  const configOf = (id: string) => configs.get(id) ?? doc.cabinets.find((c) => c.id === id)?.config;
  const tops = new Set<string>();

  for (const pick of picks) {
    if (!canApplyTo(pick, material)) {
      skipped++;
      continue;
    }
    if (pick.kind === "countertop") {
      tops.add(pick.id);
    } else {
      const config = configOf(pick.id);
      if (!config) continue;
      if (pick.kind === "part") configs.set(pick.id, withSlot(config, pick.part, material.id));
      else if (isMaterialValidFor("handle", material)) configs.set(pick.id, { ...config, materials: { ...config.materials, handle: material.id } });
      else configs.set(pick.id, { ...config, cabinetMaterial: material.id });
    }
    applied++;
  }
  if (applied === 0) return { doc, applied, skipped };
  return {
    doc: {
      ...doc,
      cabinets: doc.cabinets.map((c) => (configs.has(c.id) ? { ...c, config: configs.get(c.id)! } : c)),
      countertops: doc.countertops.map((t) => (tops.has(t.id) ? { ...t, materialId: material.id } : t)),
    },
    applied,
    skipped,
  };
}

/** Sets (or clears, with null) one room default; returns the same document when nothing changes. */
export function setRoomDefault(doc: LayoutDocument, key: RoomMaterialKey, materialId: string | null): LayoutDocument {
  const current = doc.materialDefaults ?? {};
  if ((current[key] ?? null) === materialId) return doc;
  const next: RoomMaterialDefaults = { ...current };
  if (materialId) next[key] = materialId;
  else delete next[key];
  return { ...doc, materialDefaults: next };
}
