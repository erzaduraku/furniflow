import type { CabinetConfig, RoomMaterialDefaults } from "@/engines/cabinet";
import type { Point } from "@/features/rooms/types";

/*
 * Furniture layout of one room (placement editor). Plan coordinates are the room's (integer mm, x right / y down).
 * A cabinet is placed by its engine origin (back-left-bottom corner) and a clockwise rotation about it, so the
 * engine's cabinet space maps onto the room by one rotation plus one translation:
 *   local x (width) → plan (cos θ, sin θ),  local z (back → front) → plan (−sin θ, cos θ),  local y → height.
 * The cabinet configuration stays the single source of its geometry; the layout only adds where it stands.
 */

export type Placement = {
  /** Plan position of the cabinet origin (rear-left corner seen from the front). */
  xMm: number;
  yMm: number;
  /** Height of the cabinet's bottom above the floor (wall cabinets: mounting height). */
  elevationMm: number;
  /** Clockwise plan rotation in degrees, [0, 360). */
  rotationDeg: number;
};

export type PlacedCabinet = {
  id: string;
  name: string;
  config: CabinetConfig;
  placement: Placement;
  /** Explicit exception: overlaps with other furniture are not reported for this cabinet. */
  allowOverlap: boolean;
};

export type CountertopOverhang = { front: number; back: number; left: number; right: number };

export type Countertop = {
  id: string;
  name: string;
  /** Rear-left corner of the covered run (before overhang); elevation = underside of the slab. */
  placement: Placement;
  /** Covered run (cabinet arrangement); the slab adds the overhang on each side. */
  lengthMm: number;
  depthMm: number;
  thicknessMm: number;
  overhang: CountertopOverhang;
  materialId: string | null;
  /** Cabinets the countertop was generated from (informational; regenerating uses the current arrangement). */
  cabinetIds: string[];
};

/**
 * A fixed 3D object from the object catalog (appliance, furniture, decor, light). Never manufactured. The placement
 * origin is the model origin; `elevationMm` is its height above the floor (floor, worktop surface or ceiling).
 */
export type RoomObject = {
  id: string;
  catalogId: string;
  name: string;
  placement: Placement;
  allowOverlap: boolean;
};

export type LayoutDocument = {
  projectId: string;
  roomId: string;
  cabinets: PlacedCabinet[];
  countertops: Countertop[];
  /** Fixed objects; optional so layouts built before objects existed stay valid. */
  objects?: RoomObject[];
  /** Room-wide default materials (rooms.material_defaults); part in the document so undo/redo covers them. */
  materialDefaults?: RoomMaterialDefaults;
};

export type LayoutItemKind = "cabinet" | "countertop" | "object";
export type LayoutSelection = { kind: LayoutItemKind; id: string } | null;

/** One entry of the material selection (Ctrl/Cmd + click): a whole cabinet, one of its parts, or a countertop. */
export type MaterialPick = { kind: "cabinet"; id: string } | { kind: "part"; id: string; part: "front" | "body" } | { kind: "countertop"; id: string };

/** Oriented box in plan (rectangle with a vertical extent). */
export type PlanBox = {
  /** Rear-left corner. */
  origin: Point;
  rotationDeg: number;
  widthMm: number;
  depthMm: number;
  bottomMm: number;
  topMm: number;
};

export type LayoutIssueKind = "config" | "outside" | "wall" | "overlap" | "opening" | "obstacle" | "support" | "unknown";

export type LayoutIssue = {
  /** Stable key (same problem → same key) so edits can be rejected only when they add problems. */
  key: string;
  kind: LayoutIssueKind;
  itemId: string;
  message: string;
};
