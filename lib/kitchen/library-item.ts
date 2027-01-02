import { CABINET_DEFINITIONS, createDefaultConfig, generateCabinet, isFloatingShelf, isLCorner, WORKSHOP_PROFILE_ID, type CabinetConfig } from "@/engines/cabinet";
import type { RoomContext } from "@/features/furniture/layout/collision";
import { categoryOf } from "@/features/furniture/layout/placement";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";

import { BASE_BOX_MM, BASE_HEIGHT_MM, componentConfig, cornerOffset, tallHeight, UPPER_ELEVATION_MM, upperCornerOffset, withBaseHeight } from "./cabinets";
import { componentName, componentOf, findComponent, ROW_HEIGHTS_MM, widthsOf, type KitchenComponent } from "./components";
import type { FillerRules } from "./filler-rules";
import { currentFinishes, withHandle } from "./finishes";
import { baseHeightFor } from "./fit";
import { DISHWASHER_ID, DISHWASHER_WIDTH_MM } from "./fittings";
import { withEdging, withNewCabinetDefaults } from "./new-cabinets";
import type { RunFrame } from "./run-frame";
import type { RunLevel } from "./units";
import { cabinetsOn } from "./uppers";

/** A cabinet of the library as it is made for the place where it is put. */

/** A component in one of its sizes, a saved cabinet of the firm, or the dishwasher (`componentId` is `DISHWASHER_ID`). */
export type KitchenItem = { componentId: string; widthMm: number; heightMm?: number } | { config: CabinetConfig; name: string };

const LEAST_UPPER_MM = 250;

export const isDishwasher = (item: KitchenItem) => "componentId" in item && item.componentId === DISHWASHER_ID;
export const itemWidth = (item: KitchenItem) => (isDishwasher(item) ? DISHWASHER_WIDTH_MM : "config" in item ? item.config.width : item.widthMm);

export function itemLevel(item: KitchenItem): RunLevel {
  if (isDishwasher(item)) return "base";
  const component = "config" in item ? componentOf(item.config) : findComponent(item.componentId);
  const type = "config" in item ? item.config.type : component?.type(item.widthMm);
  return type && CABINET_DEFINITIONS[type].category === "wall" ? (component?.row ?? "upper") : "base";
}

export const isCornerItem = (item: KitchenItem) => ("config" in item ? item.config.blindCorner !== null : findComponent(item.componentId)?.group === "corner");

export const isLCornerItem = (item: KitchenItem) => ("config" in item ? item.config.type : findComponent(item.componentId)?.type(item.widthMm)) === "base_l_corner";

/** Low cabinets only: nothing tall, hanging or made for a corner. */
export function fitsIsland(item: KitchenItem): boolean {
  if (isDishwasher(item)) return true;
  const type = "config" in item ? item.config.type : findComponent(item.componentId)?.type(item.widthMm);
  return !isCornerItem(item) && type !== undefined && CABINET_DEFINITIONS[type].category === "base";
}

/** A new base cabinet is as high as the ones that stand there, whatever legs the firm uses today. */
export const heightOfBase = (ctx: RoomContext, layout: LayoutDocument, rules: FillerRules) =>
  layout.cabinets.find(({ config: c }) => categoryOf(c) === "base" && (c.height <= BASE_HEIGHT_MM || c.height - c.base.height === BASE_BOX_MM))?.config.height ?? baseHeightFor(ctx.doc, rules.newCabinets?.legHeightMm);

export const inUpperRow = (c: PlacedCabinet) => categoryOf(c.config) === "wall" && !componentOf(c.config)?.row;
/** A cabinet of the upper row whose height the next ones take; a floating shelf has a height of its own. */
export const setsRowHeight = (c: PlacedCabinet) => inUpperRow(c) && !isFloatingShelf(c.config) && c.config.height >= ROW_HEIGHTS_MM[0] / 2;
const tallest = (row: readonly PlacedCabinet[]) => (row.length ? row.reduce((a, b) => (b.config.height > a.config.height ? b : a)) : undefined);

export type MadeItem = { config: CabinetConfig; name: string; elevationMm: number };

/** The cabinet for this wall: as high as its row, on its legs, covered by the next row in a corner. Null when this room has no height for it. */
export function makeItem(ctx: RoomContext, layout: LayoutDocument, item: KitchenItem, id: string, frame: RunFrame, rules: FillerRules, cornerSide: "left" | "right" = "left"): MadeItem | null {
  const component = "config" in item ? componentOf(item.config) : findComponent(item.componentId);
  if (!("config" in item) && !component?.widths.includes(item.widthMm)) return null;
  const at = (heightMm?: number): CabinetConfig => ("config" in item ? { ...item.config, id, ...(heightMm ? { height: heightMm } : {}) } : componentConfig(component!, id, item.widthMm, heightMm));
  const ceiling = ctx.doc.ceilingHeightMm;
  const level = itemLevel(item);
  const category = categoryOf(at());
  const name = "config" in item ? item.name : componentName(component!, item.widthMm);
  let config = at();
  let elevationMm = 0;

  if (category === "base") config = withEdging(withBaseHeight(config, heightOfBase(ctx, layout, rules)), rules.newCabinets);
  else if (category === "tall") {
    const wanted = "config" in item ? item.config.height : (component!.heights?.[0] ?? tallHeight(ceiling));
    const made = at(Math.min(wanted, tallHeight(ceiling)));
    const onLegs = withNewCabinetDefaults(made, rules.newCabinets, layout);
    // Long legs leave too little for the niches in a low room.
    config = generateCabinet(onLegs).ok ? onLegs : withEdging(made, rules.newCabinets);
  } else if (level === "upper") {
    const row = layout.cabinets.filter(inUpperRow);
    const near = row.filter((c) => cabinetsOn(layout, frame).includes(c));
    const beside = tallest(near) ?? tallest(row);
    const high = tallest(near.filter(setsRowHeight)) ?? tallest(row.filter(setsRowHeight));
    elevationMm = beside?.placement.elevationMm ?? UPPER_ELEVATION_MM;
    const follows = !isFloatingShelf(config) && (!component || component.heights === ROW_HEIGHTS_MM);
    const wanted = (follows ? high?.config.height : undefined) ?? ("config" in item ? item.config.height : item.heightMm) ?? component?.heights?.[0];
    const room = Math.floor((ceiling - elevationMm - 10) / 10) * 10;
    const height = follows ? Math.min(wanted ?? ROW_HEIGHTS_MM[0], Math.max(room, LEAST_UPPER_MM)) : wanted;
    config = withEdging(at(height), rules.newCabinets);
  } else if (level === "second") {
    const row = cabinetsOn(layout, frame).filter((c) => inUpperRow(c) && !isFloatingShelf(c.config));
    if (row.length === 0) return null;
    elevationMm = Math.max(...row.map((c) => c.placement.elevationMm + c.config.height));
    config = withEdging(config, rules.newCabinets);
  } else {
    elevationMm = tallHeight(ceiling) - config.height;
    config = withEdging(config, rules.newCabinets);
  }

  if (elevationMm + config.height > ceiling) return null;
  if (config.blindCorner) config = { ...config, blindCorner: { side: cornerSide, width: isLCorner(config) ? config.width : category === "wall" ? upperCornerOffset(rules.cornerMm) : cornerOffset(rules.cornerMm) } };
  const handle = "config" in item ? null : currentFinishes(layout).handle;
  if (handle && config.handle.type !== "none") config = withHandle(config, handle);
  return generateCabinet(config).ok ? { config, name, elevationMm } : null;
}

/** The same component in another width. Changes made by hand to its sections stay, unless the width asks for other fronts. */
export function componentInWidth(config: CabinetConfig, widthMm: number): CabinetConfig | null {
  const c = componentOf(config);
  // A workshop preset follows the rules of its kind.
  if (!c || !widthsOf(config)) return null;
  const [was, now] = [config.width, widthMm].map((w) => JSON.stringify(c.sections(w, config.height)));
  return { ...config, width: widthMm, type: c.type(widthMm), ...(was === now ? {} : { sections: c.sections(widthMm, config.height).map((s) => ({ ...s })) }) };
}

