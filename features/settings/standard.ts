// Rows of "Standardi i punëtorisë": the materials every new project starts with. Pure: no React, no database.

import { CONFIG_DEFAULTS, WORKSHOP_MATERIALS } from "@/engines/cabinet";

import { SETTINGS_LABELS as L } from "./labels";

export type StandardRow = { key: keyof typeof L.standardRows; label: string; value: string };

/**
 * Mirrors resolveMaterial's workshop level: body boards come from the workshop, fronts and countertop are chosen per
 * room, the plinth follows the body unless a room sets Bazamenti.
 */
export function workshopStandardRows(materialName: (id: string) => string | null): StandardRow[] {
  return [
    { key: "body", label: L.standardRows.body, value: materialName(WORKSHOP_MATERIALS.body) ?? L.unknownMaterial },
    { key: "fronts", label: L.standardRows.fronts, value: L.perRoom },
    { key: "countertop", label: L.standardRows.countertop, value: L.perRoom },
    { key: "plinth", label: L.standardRows.plinth, value: L.sameAsBody },
    { key: "edgeBanding", label: L.standardRows.edgeBanding, value: L.edgeBanding(CONFIG_DEFAULTS.edgeBandingThickness) },
  ];
}
