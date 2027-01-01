import { findComponent } from "@/lib/kitchen/components";

import type { ModuleRole, TemplateModule } from "./types";

const LIMITS: Record<ModuleRole, [min: number, preferred: number, max: number]> = {
  corner: [950, 1200, 1200],
  sink: [600, 800, 900],
  dishwasher: [600, 600, 600],
  hob: [600, 600, 600],
  cooktop: [800, 900, 1000],
  drawer: [300, 600, 900],
  door: [300, 600, 900],
  fridge: [600, 600, 600],
  oven: [600, 600, 600],
  tall: [400, 600, 600],
};

/** A template module with the workshop's limits for its role. */
export function mod(role: ModuleRole, preferredMm?: number, optional = false): TemplateModule {
  const [minMm, preferred, maxMm] = LIMITS[role];
  return { role, minMm, preferredMm: preferredMm ?? preferred, maxMm, ...(optional ? { optional } : {}) };
}

/** A card of "Shto" as a template module: made only in the widths of the card, from `leastMm` up. */
export function card(role: ModuleRole, component: string, preferredMm: number, optional = false, leastMm = 0): TemplateModule {
  const widths = findComponent(component)!.widths.filter((w) => w >= leastMm);
  return { role, component, widths, minMm: widths[0], preferredMm, maxMm: widths[widths.length - 1], ...(optional ? { optional } : {}) };
}

/** Tall units: 2.4 m high, always at the end of a run and never in front of a window. */
export const TALL_ROLES: ReadonlySet<ModuleRole> = new Set(["fridge", "oven", "tall"]);
