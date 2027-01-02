import type { z } from "zod";

import type { MATERIAL_SLOTS, cabinetConfigSchema, sectionSchema } from "./schema";

/*
 * Cabinet coordinate system (all values in millimeters)
 * ------------------------------------------------------
 * Origin at the back-left-bottom corner of the cabinet at floor level (wall cabinets: at their own bottom).
 *   x: left → right, seen from the front (0 … width)
 *   y: up from the floor (0 … height)
 *   z: back → front (0 = rear face of the carcass, depth = front edge of the side panels; overlay fronts sit in front of it)
 * The axes match the room viewer (world X = x, Y = y, Z = z, right-handed), so a cabinet can later be placed in a room
 * by a rotation about Y plus a translation. Conversion to Three.js units happens only in `geometry.ts`.
 */

export type Axis = "x" | "y" | "z";
export type Plane = "XY" | "XZ" | "YZ";
export type Vec3Mm = { x: number; y: number; z: number };

export type CabinetConfig = z.infer<typeof cabinetConfigSchema>;
export type CabinetConfigInput = z.input<typeof cabinetConfigSchema>;
export type CabinetSection = z.infer<typeof sectionSchema>;

export type CabinetCategory = "base" | "wall" | "tall";

export type PartType =
  | "side_left"
  | "side_right"
  | "top"
  | "bottom"
  | "rail_front"
  | "rail_back"
  | "back"
  | "divider"
  | "shelf"
  | "partition"
  | "door"
  | "flap"
  | "blind_panel"
  | "drawer_front"
  | "drawer_side"
  | "drawer_box_front"
  | "drawer_box_back"
  | "drawer_bottom"
  | "plinth"
  | "filler"
  | "filler_batten"
  | "end_panel"
  | "dishwasher_front"
  | "floating_shelf"
  | "leg"
  | "handle";

/** Board parts go to the cutting list; hardware parts are shown in 3D and counted, never cut. */
export type PartKind = "panel" | "hardware";

export type PartGroup = "carcass" | "back" | "interior" | "fronts" | "drawers" | "base" | "hardware";

/** `side`, `door` and `drawerFront` fall back to `body`/`front`; `handle` is the visible finish of handle hardware. */
export type MaterialSlot = (typeof MATERIAL_SLOTS)[number];
export type HardwareSlot = "hinge" | "runner" | "handle" | "legs" | "lift" | "pullout";

/** Physical edge position in cabinet space. */
export type EdgePosition = "left" | "right" | "bottom" | "top" | "back" | "front";

/**
 * L1/L2 are the two edges running along the part length (at the max / min side of the width axis),
 * W1/W2 the two edges running along the width (at the max / min side of the length axis).
 */
export type EdgeName = "L1" | "L2" | "W1" | "W2";

export type EdgeBand = { materialId: string | null; thickness: number };

export type PartEdge = { edge: EdgeName; position: EdgePosition; band: EdgeBand | null };

export type GrainConstraint = "length" | "none";

/** Rectangle cut out of a flat board at its front edge, on the left or right: what is left is L-shaped. */
export type PartNotch = { x: number; z: number; side: "left" | "right" };

export type CabinetPart = {
  /** Unique within the whole project: `${cabinetId}:${key}`. */
  id: string;
  cabinetId: string;
  /** Stable key within the cabinet (same configuration → same keys). */
  key: string;
  type: PartType;
  kind: PartKind;
  group: PartGroup;
  name: string;
  /** Finished dimensions (including edge banding). Length runs along `orientation.lengthAxis` (and the grain). */
  length: number;
  width: number;
  thickness: number;
  /** Cut dimensions before edge banding (equal to finished when the profile does not subtract banding). */
  cutLength: number;
  cutWidth: number;
  quantity: 1;
  materialSlot: MaterialSlot | null;
  materialId: string | null;
  /** Custom finish colour (hex) chosen for the slot, painted/lacquered over the material; null = material's own colour. */
  finishColor: string | null;
  hardwareSlot: HardwareSlot | null;
  hardwareId: string | null;
  grain: GrainConstraint;
  edges: PartEdge[];
  /** Min corner of the axis-aligned box in cabinet space. */
  position: Vec3Mm;
  /** Box extents along x/y/z, derived from length/width/thickness and the orientation. */
  size: Vec3Mm;
  orientation: { plane: Plane; lengthAxis: Axis };
  /** Length and width are those of the whole rectangle; the bands at the front and at that side run along the notch. */
  notch?: PartNotch;
  /** Outer side of a board on the second arm of an L-shaped cabinet, when it is not the back or the front. */
  facing?: "left" | "right";
  sectionIndex: number | null;
  /** Keys of parts this part is intentionally let into (grooves); overlaps with them are not collisions. */
  housedIn: string[];
  notes: string[];
};

export type SectionLayout = {
  index: number;
  /** Clear opening between the panels below and above. */
  y0: number;
  y1: number;
  height: number;
  columns: { x0: number; x1: number; width: number }[];
};

export type CabinetDimensions = {
  /** Overall envelope including base and fronts. */
  external: { width: number; height: number; depth: number };
  /** The box made of sides, top/rails and bottom (without base and fronts). */
  carcass: { width: number; height: number; depth: number; bottomY: number };
  /** Usable interior: between the sides, between bottom and top, from the back panel to the front edge (or inset fronts). */
  internal: { width: number; height: number; depth: number };
  sections: SectionLayout[];
};

export type GeneratedCabinet = {
  id: string;
  engineVersion: number;
  config: CabinetConfig;
  category: CabinetCategory;
  profileId: string;
  dimensions: CabinetDimensions;
  parts: CabinetPart[];
  /** Notes that apply to the whole cabinet (e.g. what is not defined for manufacturing). */
  notes: string[];
};

export type CabinetIssue = { code: string; path: string; message: string };

export type CabinetResult = { ok: true; cabinet: GeneratedCabinet } | { ok: false; errors: CabinetIssue[] };
