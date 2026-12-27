import { createDefaultConfig, type CabinetConfig, type CabinetTypeId, type MaterialSlot } from "@/engines/cabinet";
import { add, pointAlongWall, scale, wallLength } from "@/features/rooms/calculations/geometry";

import { validateItem, type RoomContext } from "./collision";
import { cabinetExtents, categoryOf, defaultElevation, frame, roundPlacement } from "./placement";
import { snapCabinet, type SnapSettings } from "./snapping";
import type { Countertop, LayoutDocument, PlacedCabinet, Placement } from "./types";

/*
 * Pure, immutable layout operations. An unchanged item keeps its object identity (cheap history snapshots, no
 * regeneration or re-render); a changed configuration is a new object, so the engine regenerates only that cabinet.
 */

export type MaterialTarget = MaterialSlot | "edgeBanding";

export function newCabinet(type: CabinetTypeId, id: string, name: string, placement?: Partial<Placement>): PlacedCabinet {
  const config = createDefaultConfig(type, id);
  return {
    id,
    name,
    config,
    placement: roundPlacement({ xMm: 0, yMm: 0, rotationDeg: 0, elevationMm: defaultElevation(categoryOf(config)), ...placement }),
    allowOverlap: false,
  };
}

export const addCabinet = (layout: LayoutDocument, cabinet: PlacedCabinet): LayoutDocument => ({ ...layout, cabinets: [...layout.cabinets, cabinet] });

export function updateCabinet(layout: LayoutDocument, id: string, edit: (c: PlacedCabinet) => PlacedCabinet): LayoutDocument {
  let changed = false;
  const cabinets = layout.cabinets.map((c) => {
    if (c.id !== id) return c;
    const next = edit(c);
    if (next !== c) changed = true;
    return next;
  });
  return changed ? { ...layout, cabinets } : layout;
}

export function setPlacement(layout: LayoutDocument, id: string, placement: Placement): LayoutDocument {
  const p = roundPlacement(placement);
  return updateCabinet(layout, id, (c) =>
    c.placement.xMm === p.xMm && c.placement.yMm === p.yMm && c.placement.elevationMm === p.elevationMm && c.placement.rotationDeg === p.rotationDeg
      ? c
      : { ...c, placement: p },
  );
}

/** Replaces the configuration (the engine regenerates the cabinet from it). The id inside the configuration never changes. */
export function setConfig(layout: LayoutDocument, id: string, config: CabinetConfig): LayoutDocument {
  return updateCabinet(layout, id, (c) => (JSON.stringify(c.config) === JSON.stringify(config) ? c : { ...c, config: { ...config, id: c.id } }));
}

/** Material changes only touch the material reference: geometry and thicknesses come from the configuration. */
export function setMaterial(layout: LayoutDocument, id: string, target: MaterialTarget, materialId: string | null): LayoutDocument {
  return updateCabinet(layout, id, (c) => (c.config.materials[target] === materialId ? c : { ...c, config: { ...c.config, materials: { ...c.config.materials, [target]: materialId } } }));
}

/** Slots changed by "Apply to entire cabinet" (drawer boxes, handles and edge banding keep their own material). */
export const WHOLE_CABINET_SLOTS: MaterialSlot[] = ["body", "side", "front", "door", "drawerFront", "shelf", "back"];

/**
 * Sets material and/or custom colour of the given targets; slots not listed keep theirs. `undefined` leaves a field
 * unchanged, `null` clears it (material: not selected; colour: the material's own colour). Edge banding has no colour.
 */
export function setFinish(layout: LayoutDocument, id: string, targets: MaterialTarget[], patch: { materialId?: string | null; color?: string | null }): LayoutDocument {
  return updateCabinet(layout, id, (c) => {
    const materials = { ...c.config.materials };
    const colors = { ...c.config.colors };
    for (const t of targets) {
      if (patch.materialId !== undefined) materials[t] = patch.materialId;
      if (patch.color !== undefined && t !== "edgeBanding") {
        if (patch.color) colors[t] = patch.color.toLowerCase();
        else delete colors[t];
      }
    }
    const same = JSON.stringify(materials) === JSON.stringify(c.config.materials) && JSON.stringify(colors) === JSON.stringify(c.config.colors);
    return same ? c : { ...c, config: { ...c.config, materials, colors } };
  });
}

export function removeItems(layout: LayoutDocument, ids: string[]): LayoutDocument {
  const set = new Set(ids);
  const cabinets = layout.cabinets.filter((c) => !set.has(c.id));
  const countertops = layout.countertops.filter((t) => !set.has(t.id));
  const objects = layout.objects?.filter((o) => !set.has(o.id));
  const unchanged = cabinets.length === layout.cabinets.length && countertops.length === layout.countertops.length && objects?.length === layout.objects?.length;
  return unchanged ? layout : { ...layout, cabinets, countertops, ...(objects ? { objects } : {}) };
}

/** Copy with a new id, placed to the right of the original (snapped there if possible). */
export function duplicateCabinet(layout: LayoutDocument, id: string, newId: string, spacingMm = 0): { layout: LayoutDocument; cabinet: PlacedCabinet } | null {
  const source = layout.cabinets.find((c) => c.id === id);
  if (!source) return null;
  const { width } = cabinetExtents(source.config);
  const { u } = frame(source.placement.rotationDeg);
  const origin = add({ x: source.placement.xMm, y: source.placement.yMm }, scale(u, width + spacingMm));
  const cabinet: PlacedCabinet = {
    ...source,
    id: newId,
    name: `${source.name} (kopje)`.slice(0, 120),
    config: { ...structuredClone(source.config), id: newId },
    placement: roundPlacement({ ...source.placement, xMm: origin.x, yMm: origin.y }),
  };
  return { layout: addCabinet(layout, cabinet), cabinet };
}

export function updateCountertop(layout: LayoutDocument, id: string, edit: (t: Countertop) => Countertop): LayoutDocument {
  let changed = false;
  const countertops = layout.countertops.map((t) => {
    if (t.id !== id) return t;
    const next = edit(t);
    if (JSON.stringify(next) === JSON.stringify(t)) return t;
    changed = true;
    return next;
  });
  return changed ? { ...layout, countertops } : layout;
}

/**
 * First valid spot for a cabinet: walked along every wall (snapped like a drag), then nothing. Used when a cabinet is
 * added from the library without pointing at a position.
 */
export function findFreePlacement(ctx: RoomContext, layout: LayoutDocument, cabinet: PlacedCabinet, settings: SnapSettings, stepMm = 50): Placement | null {
  const { width, depth } = cabinetExtents(cabinet.config);
  const snap = { ...settings, enabled: true };
  for (const f of ctx.frames) {
    const length = wallLength(f.wall);
    for (let along = width / 2; along <= length - width / 2 + 0.5; along += stepMm) {
      const center = add(pointAlongWall(f.wall, along), scale(f.n, depth / 2 + settings.spacingMm));
      const { placement } = snapCabinet(ctx, layout, cabinet, center, snap);
      const candidate = updateCabinet(addOrReplace(layout, cabinet), cabinet.id, (c) => ({ ...c, placement }));
      if (validateItem(ctx, candidate, cabinet.id).length === 0) return placement;
    }
  }
  return null;
}

const addOrReplace = (layout: LayoutDocument, cabinet: PlacedCabinet) =>
  layout.cabinets.some((c) => c.id === cabinet.id) ? layout : addCabinet(layout, cabinet);
