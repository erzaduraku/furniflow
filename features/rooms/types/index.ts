import type { OBSTACLE_TYPES, OPENING_SWINGS, OPENING_TYPES, ROOM_TYPES } from "@/lib/validation/room";

/** A point in room coordinates, in millimeters. See `calculations/coordinates.ts`. */
export type Point = { x: number; y: number };

export type RoomType = (typeof ROOM_TYPES)[number];
export type OpeningType = (typeof OPENING_TYPES)[number];
export type OpeningSwing = (typeof OPENING_SWINGS)[number];
export type ObstacleType = (typeof OBSTACLE_TYPES)[number];

/** Inner face of a wall; the thickness extends outwards. Walls form a closed loop in array order. */
export type Wall = {
  id: string;
  name: string | null;
  start: Point;
  end: Point;
  thicknessMm: number;
  /** null: as high as the room ceiling. */
  heightMm: number | null;
};

export type Opening = {
  id: string;
  wallId: string;
  type: OpeningType;
  /** Distance from the wall start to the opening's near edge, along the wall. */
  offsetMm: number;
  widthMm: number;
  heightMm: number;
  sillHeightMm: number;
  /** Doors: hinge side (`left`/`right`), `double`, `sliding` or `none`. Null for windows. */
  swing: OpeningSwing | null;
  /** Doors: leaf opens into the room. */
  opensInward: boolean;
};

/**
 * Wall-mounted (`wallId` set): `xMm` = offset from the wall start along the wall, `yMm` = distance from the
 * wall's inner face into the room; the rotation follows the wall. Floor objects: (`xMm`, `yMm`) = centre in
 * room coordinates and `rotationDeg` clockwise.
 */
export type Obstacle = {
  id: string;
  type: ObstacleType;
  label: string | null;
  wallId: string | null;
  xMm: number;
  yMm: number;
  /** Height of the object's bottom above the floor. */
  zMm: number;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  rotationDeg: number;
};

/** Everything persisted for one room. Walls are the single source of geometry (no separate vertex list). */
export type RoomDocument = {
  id: string;
  projectId: string;
  name: string;
  roomType: RoomType;
  ceilingHeightMm: number;
  walls: Wall[];
  openings: Opening[];
  obstacles: Obstacle[];
};

export type ItemKind = "wall" | "corner" | "opening" | "obstacle";
/** `corner` ids are the id of the wall that starts at that corner. */
export type SelectionItem = { kind: ItemKind; id: string };

export type RoomListItem = {
  id: string;
  name: string;
  roomType: RoomType;
  ceilingHeightMm: number;
  wallCount: number;
  updatedAt: string;
};

export type RoomActionResult = { error?: string; fieldErrors?: Record<string, string> };
export type SaveRoomResult = { updatedAt: string } | { error: string; conflict?: boolean };
