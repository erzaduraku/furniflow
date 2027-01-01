import { WORKSHOP_PRESETS, type CabinetConfig, type WorkshopPreset } from "@/engines/cabinet";

import { BASE_COMPONENTS } from "./base";
import { CORNER_COMPONENTS } from "./corner";
import { TALL_COMPONENTS } from "./tall";
import type { HighRow, KitchenComponent } from "./types";
import { ROW_HEIGHTS_MM, WALL_COMPONENTS } from "./wall";

export type { ComponentGroup, HighRow, KitchenComponent } from "./types";
export { ROW_HEIGHTS_MM };

const HIGH_PRESETS: Record<string, HighRow> = { "kuti-lart-60": "over", "kuti-lart-120": "over" };

/** The workshop's own cabinets, in the one size they have. */
const fromPreset = (p: WorkshopPreset): KitchenComponent => ({
  id: p.id,
  name: p.name,
  group: p.group === "middle" ? "wall" : p.group,
  type: () => p.type,
  widths: [p.width],
  heights: p.type.startsWith("base_") ? undefined : [p.height],
  depthMm: p.depth,
  base: p.base,
  sections: () => p.sections,
  row: HIGH_PRESETS[p.id],
  note: p.note ?? undefined,
  picture: p.thumbnail,
});

const PRESETS = WORKSHOP_PRESETS.map(fromPreset);
const PRESET_IDS = new Set(PRESETS.map((p) => p.id));

/** Every card of the library, the workshop's own first. */
export const KITCHEN_COMPONENTS: readonly KitchenComponent[] = [...PRESETS, ...BASE_COMPONENTS, ...WALL_COMPONENTS, ...TALL_COMPONENTS, ...CORNER_COMPONENTS];

const BY_ID = new Map(KITCHEN_COMPONENTS.map((c) => [c.id, c]));
export const findComponent = (id: string | undefined): KitchenComponent | undefined => (id === undefined ? undefined : BY_ID.get(id));
export const componentOf = (config: Pick<CabinetConfig, "component">) => findComponent(config.component);

/** Widths this cabinet can have. A workshop preset follows the rules of its kind, like before. */
export function widthsOf(config: Pick<CabinetConfig, "component">): readonly number[] | undefined {
  const c = componentOf(config);
  return c && !PRESET_IDS.has(c.id) ? c.widths : undefined;
}

export const componentName = (c: KitchenComponent, widthMm: number) => (PRESET_IDS.has(c.id) ? c.name : `${c.name} ${Math.round(widthMm / 10)}`);

/** The drawer cabinet with this many equal drawers, when it is made in this width. */
export const drawersComponent = (count: number, widthMm: number) => BASE_COMPONENTS.find((c) => c.id === `sirtare-${count}` && c.widths.includes(widthMm));
