import { HINGE_RULES, generateCabinet, type CabinetConfig, type CabinetSection, type GeneratedCabinet } from "@/engines/cabinet";

import { issuesOf, newLayoutIssues, validateLayout, type RoomContext } from "./collision";
import { categoryOf, generateCached } from "./placement";
import type { LayoutDocument, PlacedCabinet } from "./types";

/*
 * "Extend to ceiling": wall cabinets keep width, depth, position, type, profile and materials; only `height` (and, when
 * every section has a fixed height, the top section's height) changes, and the cabinet engine regenerates every part
 * from that. Nothing is clamped: a height the engine or the room rejects is reported, not adjusted.
 *   newHeight = ceilingHeight − cabinetBottomElevation − topClearance   (mm)
 */

export type SectionChange = { index: number; fromMm: number; toMm: number };
export type DoorChange = { count: number; fromHeightMm: number; toHeightMm: number; hingesFrom: number; hingesTo: number };

export type CeilingExtensionTarget = {
  cabinetId: string;
  name: string;
  ceilingHeightMm: number;
  bottomMm: number;
  clearanceMm: number;
  currentHeightMm: number;
  newHeightMm: number;
  additionalMm: number;
  sectionChanges: SectionChange[];
  doorChange: DoorChange | null;
  errors: string[];
  warnings: string[];
  /** Regenerated configuration (null while the target has errors). */
  config: CabinetConfig | null;
};

export type CeilingExtensionPlan = {
  /** Problems that stop every target (room, clearance, nothing selected). */
  errors: string[];
  targets: CeilingExtensionTarget[];
  /** True when every target can be extended. */
  ok: boolean;
  /** The layout with all valid targets extended (preview); null when none is valid. */
  layout: LayoutDocument | null;
};

const hingeCount = (doorHeight: number) => HINGE_RULES.find((r) => r.maxDoorHeight === null || doorHeight <= r.maxDoorHeight)!.count;

function doorHeights(cabinet: GeneratedCabinet): number[] {
  return cabinet.parts.filter((p) => p.type === "door").map((p) => p.size.y);
}

function doorChange(before: GeneratedCabinet, after: GeneratedCabinet): DoorChange | null {
  const a = doorHeights(before);
  const b = doorHeights(after);
  if (a.length === 0 || b.length === 0) return null;
  const from = Math.max(...a);
  const to = Math.max(...b);
  return { count: b.length, fromHeightMm: from, toHeightMm: to, hingesFrom: hingeCount(from), hingesTo: hingeCount(to) };
}

/** New sections: unchanged when one is on "auto" (the engine shares the extra height); else the top section grows. */
function extendSections(sections: CabinetSection[], deltaMm: number): { sections: CabinetSection[]; changes: SectionChange[] } {
  if (sections.some((s) => s.height === null)) return { sections, changes: [] };
  const top = sections.length - 1;
  const from = sections[top].height!;
  return {
    sections: sections.map((s, i) => (i === top ? { ...s, height: from + deltaMm } : s)),
    changes: [{ index: top, fromMm: from, toMm: from + deltaMm }],
  };
}

function planOne(cabinet: PlacedCabinet, ceilingHeightMm: number, clearanceMm: number): CeilingExtensionTarget {
  const bottomMm = cabinet.placement.elevationMm;
  const currentHeightMm = cabinet.config.height;
  const newHeightMm = Math.floor(ceilingHeightMm - bottomMm - clearanceMm);
  const target: CeilingExtensionTarget = {
    cabinetId: cabinet.id,
    name: cabinet.name,
    ceilingHeightMm,
    bottomMm,
    clearanceMm,
    currentHeightMm,
    newHeightMm,
    additionalMm: newHeightMm - currentHeightMm,
    sectionChanges: [],
    doorChange: null,
    errors: [],
    warnings: [],
    config: null,
  };
  const fail = (message: string) => {
    target.errors.push(message);
    return target;
  };

  if (categoryOf(cabinet.config) !== "wall") return fail(`Only wall (upper) cabinets can be extended to the ceiling; "${cabinet.name}" is a ${categoryOf(cabinet.config)} cabinet.`);
  const current = generateCached(cabinet.config);
  if (!current.ok) return fail(`The current configuration is invalid (${current.errors[0].message}); fix it before extending.`);
  if (!Number.isFinite(bottomMm) || bottomMm < 0) return fail(`Invalid cabinet position: its bottom is at ${bottomMm} mm.`);
  if (bottomMm >= ceilingHeightMm) return fail(`Invalid cabinet position: its bottom (${bottomMm} mm) is at or above the ceiling (${ceilingHeightMm} mm).`);
  if (newHeightMm <= 0) return fail(`No height available: ceiling ${ceilingHeightMm} mm − bottom ${bottomMm} mm − clearance ${clearanceMm} mm = ${newHeightMm} mm.`);
  if (target.additionalMm === 0) return fail(`Already reaches the ceiling line (top at ${bottomMm + currentHeightMm} mm).`);
  if (target.additionalMm < 0) {
    return fail(`The top (${bottomMm + currentHeightMm} mm) is already above the ceiling line (${ceilingHeightMm - clearanceMm} mm); extending would make it lower.`);
  }

  const original = cabinet.config.ceilingExtension;
  const { sections, changes } = extendSections(cabinet.config.sections, target.additionalMm);
  target.sectionChanges = changes;
  const next: CabinetConfig = {
    ...cabinet.config,
    height: newHeightMm,
    sections,
    ceilingExtension: {
      originalHeight: original?.originalHeight ?? currentHeightMm,
      originalSections: original?.originalSections ?? cabinet.config.sections,
      clearance: clearanceMm,
    },
  };
  const result = generateCabinet(next);
  if (!result.ok) {
    for (const e of result.errors) target.errors.push(`Cannot regenerate at ${newHeightMm} mm: ${e.message}`);
    return target;
  }
  target.doorChange = doorChange(current.cabinet, result.cabinet);
  if (target.doorChange && target.doorChange.hingesTo !== target.doorChange.hingesFrom) {
    target.warnings.push(`Doors grow to ${target.doorChange.toHeightMm} mm: ${target.doorChange.hingesTo} hinges per door instead of ${target.doorChange.hingesFrom}.`);
  }
  if (clearanceMm === 0) target.warnings.push("No top clearance: the cabinet is flush with the ceiling, check the ceiling is level and the mounting method allows it.");
  target.config = result.cabinet.config;
  return target;
}

const withConfigs = (layout: LayoutDocument, configs: Map<string, CabinetConfig>): LayoutDocument => ({
  ...layout,
  cabinets: layout.cabinets.map((c) => {
    const config = configs.get(c.id);
    return config ? { ...c, config } : c;
  }),
});

/** Calculates the extension of the given cabinets (individual elevations) without changing anything. */
export function planCeilingExtension(room: RoomContext, layout: LayoutDocument, cabinetIds: string[], clearanceMm: number): CeilingExtensionPlan {
  const errors: string[] = [];
  const ceiling = room.doc.ceilingHeightMm;
  if (!Number.isFinite(ceiling) || ceiling <= 0) errors.push("The room has no ceiling height; set it in the room editor first.");
  if (!Number.isFinite(clearanceMm) || clearanceMm < 0) errors.push("The top clearance must be zero or more millimeters.");
  if (cabinetIds.length === 0) errors.push("Select at least one wall cabinet.");
  if (errors.length) return { errors, targets: [], ok: false, layout: null };

  const targets: CeilingExtensionTarget[] = [];
  for (const id of cabinetIds) {
    const cabinet = layout.cabinets.find((c) => c.id === id);
    if (cabinet) targets.push(planOne(cabinet, ceiling, clearanceMm));
    else errors.push(`Cabinet ${id} is not in this room.`);
  }

  // Room checks (ceiling, walls, beams and other obstacles, cabinets above) on the extended layout.
  const valid = () => new Map(targets.filter((t) => t.config).map((t) => [t.cabinetId, t.config!]));
  const before = validateLayout(room, layout);
  const introduced = newLayoutIssues(before, validateLayout(room, withConfigs(layout, valid())));
  for (const t of targets) {
    if (!t.config) continue;
    const own = issuesOf(introduced, t.cabinetId);
    if (own.length) {
      t.errors.push(...own.map((i) => i.message));
      t.config = null;
    }
  }

  const configs = valid();
  return { errors, targets, ok: errors.length === 0 && targets.every((t) => t.errors.length === 0), layout: configs.size ? withConfigs(layout, configs) : null };
}

/** Puts extended cabinets back to the height and sections they had before; cabinets without an extension are skipped. */
export function restoreCeilingExtension(layout: LayoutDocument, cabinetIds: string[]): { layout: LayoutDocument; errors: string[] } {
  const errors: string[] = [];
  const configs = new Map<string, CabinetConfig>();
  for (const id of cabinetIds) {
    const cabinet = layout.cabinets.find((c) => c.id === id);
    const ext = cabinet?.config.ceilingExtension;
    if (!cabinet || !ext) continue;
    const next: CabinetConfig = { ...cabinet.config, height: ext.originalHeight, sections: ext.originalSections, ceilingExtension: null };
    const result = generateCabinet(next);
    if (result.ok) configs.set(id, result.cabinet.config);
    else errors.push(`"${cabinet.name}" cannot be restored: ${result.errors[0].message}`);
  }
  return { layout: configs.size ? withConfigs(layout, configs) : layout, errors };
}
