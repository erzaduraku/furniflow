import type { PanelSpec } from "./build";
import type { CabinetConfig, CabinetDimensions, CabinetIssue, EdgePosition } from "./types";

/*
 * Floating shelves ("raft i varur"): one to three thick boards on hidden brackets, with nothing between them. A thick
 * board is two boards glued on each other. The lowest one hangs at y = 0 and the highest one ends at the full height.
 */

export const MAX_FLOATING_SHELVES = 3;
/** Least clear height between two of them. */
const MIN_BETWEEN_MM = 200;
/** Up to this width two brackets hold a shelf, above it three. */
const TWO_BRACKETS_MM = 900;
export const GLUE_NOTE = "Ngjiti dy dërrasat bashkë, pastaj kantoji si një";

export const isFloatingShelf = (config: Pick<CabinetConfig, "type">) => config.type === "wall_floating_shelf";
export const floatingShelfThickness = (config: Pick<CabinetConfig, "frontThickness">) => 2 * config.frontThickness;
export const bracketsPerShelf = (widthMm: number) => (widthMm <= TWO_BRACKETS_MM ? 2 : 3);

/** Lower edge of each shelf above the lowest one. */
export function shelfLevels(config: CabinetConfig): number[] {
  const count = config.sections[0].shelfCount;
  const step = count > 1 ? (config.height - floatingShelfThickness(config)) / (count - 1) : 0;
  return Array.from({ length: count }, (_, i) => step * i);
}

export function floatingShelfIssues(config: CabinetConfig): CabinetIssue[] {
  const thick = floatingShelfThickness(config);
  const { shelfCount } = config.sections[0];
  const issue = (path: string, code: string, message: string): CabinetIssue => ({ path, code, message });
  if (config.sections.length !== 1 || shelfCount < 1 || shelfCount > MAX_FLOATING_SHELVES) return [issue("sections.0.shelfCount", "floating_shelf_count", `Choose 1 to ${MAX_FLOATING_SHELVES} floating shelves.`)];
  if (shelfCount === 1 && config.height !== thick) return [issue("height", "floating_shelf_height", `One floating shelf is ${thick} mm high.`)];
  const least = shelfCount * thick + (shelfCount - 1) * MIN_BETWEEN_MM;
  return config.height < least ? [issue("height", "floating_shelf_height", `${shelfCount} floating shelves need at least ${least} mm.`)] : [];
}

export function floatingShelfPanels(config: CabinetConfig): PanelSpec[] {
  const t = config.frontThickness;
  const visible: EdgePosition[] = config.edgeBanding.fronts === "all" ? ["front", "left", "right"] : [];
  return shelfLevels(config).flatMap((y, i) =>
    (["lower", "upper"] as const).map((layer, k): PanelSpec => ({
      key: `floating-shelf-${i}-${layer}`,
      type: "floating_shelf",
      group: "fronts",
      name: `Floating shelf ${i + 1}, ${layer} board`,
      plane: "XZ",
      lengthAxis: "x",
      at: [0, y + k * t, 0],
      length: config.width,
      width: config.depth,
      thickness: t,
      slot: "front",
      // One band covers both boards, so it is counted once.
      banded: k === 1 ? visible : [],
      underBand: k === 0 ? visible : [],
      notes: [GLUE_NOTE],
    })),
  );
}

export function floatingShelfDimensions({ width, height, depth }: CabinetConfig): CabinetDimensions {
  return { external: { width, height, depth }, carcass: { width, height, depth, bottomY: 0 }, internal: { width, height, depth }, sections: [] };
}
