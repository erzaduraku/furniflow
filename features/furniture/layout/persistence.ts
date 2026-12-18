import { cabinetConfigSchema, type GeneratedCabinet, type RoomMaterialDefaults } from "@/engines/cabinet";
import type { Tables } from "@/types/database";

import { cabinetToRow } from "../persistence";
import type { Countertop, PlacedCabinet, RoomObject } from "./types";

// Row mapping for the placement editor (only the columns it reads).

export type PlacedFurnitureRow = Pick<
  Tables<"furniture_items">,
  "id" | "project_id" | "room_id" | "name" | "config" | "updated_at" | "position_x_mm" | "position_y_mm" | "elevation_mm" | "rotation_deg" | "allow_overlap"
>;

export type CountertopRow = Pick<
  Tables<"countertops">,
  | "id" | "name" | "position_x_mm" | "position_y_mm" | "elevation_mm" | "rotation_deg" | "length_mm" | "depth_mm" | "thickness_mm"
  | "overhang_front_mm" | "overhang_back_mm" | "overhang_left_mm" | "overhang_right_mm" | "material_id" | "cabinet_ids" | "updated_at"
>;

/** Columns of `room_objects` the editor reads. */
export type RoomObjectRow = {
  id: string;
  catalog_id: string;
  name: string;
  position_x_mm: number;
  position_y_mm: number;
  elevation_mm: number;
  rotation_deg: number | string;
  allow_overlap: boolean;
  updated_at: string;
};

/** A configured cabinet that is not standing in a room yet (created in the configurator). */
export type UnplacedCabinet = { id: string; name: string; config: PlacedCabinet["config"]; updatedAt: string };

export type StoredLayout = {
  cabinets: { cabinet: PlacedCabinet; updatedAt: string }[];
  countertops: { countertop: Countertop; updatedAt: string }[];
  unplaced: UnplacedCabinet[];
  /** Fixed objects of the room (optional: layouts loaded before objects existed have none). */
  objects?: { object: RoomObject; updatedAt: string }[];
  /** Room-wide default materials (rooms.material_defaults). */
  materialDefaults?: RoomMaterialDefaults;
};

const toNumber = (v: number | string | null | undefined) => (v === null || v === undefined ? 0 : Number(v));

/** Placed in this room: the row has the room id and a position. Unreadable configurations are skipped (reported by the caller). */
export function rowToPlacedCabinet(row: PlacedFurnitureRow): PlacedCabinet | null {
  const parsed = cabinetConfigSchema.safeParse(row.config);
  if (!parsed.success || row.position_x_mm == null || row.position_y_mm == null) return null;
  return {
    id: row.id,
    name: row.name,
    config: parsed.data,
    placement: { xMm: row.position_x_mm, yMm: row.position_y_mm, elevationMm: row.elevation_mm ?? 0, rotationDeg: toNumber(row.rotation_deg) },
    allowOverlap: row.allow_overlap ?? false,
  };
}

/** Splits a project's furniture rows into this room's layout and the unplaced cabinets. Rows of other rooms are ignored. */
export function rowsToLayout(roomId: string, furniture: PlacedFurnitureRow[], countertops: CountertopRow[], objects: RoomObjectRow[] = []): StoredLayout & { unreadable: number } {
  const out: StoredLayout & { unreadable: number } = { cabinets: [], countertops: [], unplaced: [], unreadable: 0 };
  // Unknown catalog ids are kept (shown as a problem) so a removed model never deletes the user's object.
  out.objects = objects.map((r) => ({ object: rowToRoomObject(r), updatedAt: r.updated_at }));
  for (const row of furniture) {
    const placed = row.room_id === roomId && row.position_x_mm != null;
    if (placed) {
      const cabinet = rowToPlacedCabinet(row);
      if (cabinet) out.cabinets.push({ cabinet, updatedAt: row.updated_at });
      else out.unreadable++;
    } else if (row.room_id === null || row.room_id === roomId) {
      const parsed = cabinetConfigSchema.safeParse(row.config);
      if (parsed.success) out.unplaced.push({ id: row.id, name: row.name, config: parsed.data, updatedAt: row.updated_at });
      else out.unreadable++;
    }
  }
  out.countertops = countertops.map((r) => ({ countertop: rowToCountertop(r), updatedAt: r.updated_at }));
  return out;
}

export function rowToCountertop(r: CountertopRow): Countertop {
  return {
    id: r.id,
    name: r.name,
    placement: { xMm: r.position_x_mm, yMm: r.position_y_mm, elevationMm: r.elevation_mm, rotationDeg: toNumber(r.rotation_deg) },
    lengthMm: r.length_mm,
    depthMm: r.depth_mm,
    thicknessMm: r.thickness_mm,
    overhang: { front: r.overhang_front_mm, back: r.overhang_back_mm, left: r.overhang_left_mm, right: r.overhang_right_mm },
    materialId: r.material_id,
    cabinetIds: r.cabinet_ids ?? [],
  };
}

/** RPC payload row of a placed cabinet; components are the server-side regenerated snapshot. */
export function placedCabinetToRpcRow(cabinet: PlacedCabinet, generated: GeneratedCabinet, sortOrder: number, expectedUpdatedAt: string | null) {
  const { xMm, yMm, elevationMm, rotationDeg } = cabinet.placement;
  return {
    id: cabinet.id,
    name: cabinet.name,
    ...cabinetToRow(generated),
    sort_order: sortOrder,
    position_x_mm: xMm,
    position_y_mm: yMm,
    elevation_mm: elevationMm,
    rotation_deg: rotationDeg,
    allow_overlap: cabinet.allowOverlap,
    expected_updated_at: expectedUpdatedAt,
  };
}

export function rowToRoomObject(r: RoomObjectRow): RoomObject {
  return {
    id: r.id,
    catalogId: r.catalog_id,
    name: r.name,
    placement: { xMm: r.position_x_mm, yMm: r.position_y_mm, elevationMm: r.elevation_mm, rotationDeg: toNumber(r.rotation_deg) },
    allowOverlap: r.allow_overlap,
  };
}

export function roomObjectToRpcRow(o: RoomObject, sortOrder: number, expectedUpdatedAt: string | null) {
  const { xMm, yMm, elevationMm, rotationDeg } = o.placement;
  return {
    id: o.id,
    catalog_id: o.catalogId,
    name: o.name,
    position_x_mm: xMm,
    position_y_mm: yMm,
    elevation_mm: elevationMm,
    rotation_deg: rotationDeg,
    allow_overlap: o.allowOverlap,
    sort_order: sortOrder,
    expected_updated_at: expectedUpdatedAt,
  };
}

export function countertopToRpcRow(top: Countertop, sortOrder: number, expectedUpdatedAt: string | null) {
  const { xMm, yMm, elevationMm, rotationDeg } = top.placement;
  return {
    id: top.id,
    name: top.name,
    position_x_mm: xMm,
    position_y_mm: yMm,
    elevation_mm: elevationMm,
    rotation_deg: rotationDeg,
    length_mm: top.lengthMm,
    depth_mm: top.depthMm,
    thickness_mm: top.thicknessMm,
    overhang_front_mm: top.overhang.front,
    overhang_back_mm: top.overhang.back,
    overhang_left_mm: top.overhang.left,
    overhang_right_mm: top.overhang.right,
    material_id: top.materialId,
    cabinet_ids: top.cabinetIds,
    sort_order: sortOrder,
    expected_updated_at: expectedUpdatedAt,
  };
}
