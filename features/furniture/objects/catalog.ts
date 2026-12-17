/*
 * Fixed 3D objects that are placed in a room but never manufactured: appliances, furniture, decor and lights.
 * Models live in /public/models/objekte (from scripts/models/build_generic_models.py) and may be replaced by the
 * client's own exports with the same id. Nothing here depends on a model's geometry beyond the stored bounds: when a
 * model is replaced, update `bounds` (tests/room-objects.test.ts compares them with the GLB files).
 *
 * Model convention (same as the cabinet engine): metres, x = width, y = up, z = back → front, origin at the
 * back-left corner. `origin` says where the origin sits: on the floor/niche bottom, on the worktop surface (parts
 * below the worktop have negative y) or at the ceiling (the object hangs below).
 */

export type ObjectCategory = "appliance" | "furniture" | "decor" | "lighting" | "door" | "window";
export type ObjectMounting = "floor" | "wall" | "ceiling" | "on-worktop" | "built-in-niche";
export type ObjectOrigin = "back-left-bottom" | "worktop-surface" | "ceiling";

/** Millimetres relative to the model origin, x = width, y = up, z = back → front. */
export type ObjectBounds = { min: [number, number, number]; max: [number, number, number] };

export type CatalogObject = {
  id: string;
  name: string;
  category: ObjectCategory;
  mounting: ObjectMounting;
  origin: ObjectOrigin;
  glb: string;
  thumbnail: string;
  bounds: ObjectBounds;
  /** Takes part in the walkthrough collision (where its height range reaches the body). */
  blocksWalking: boolean;
  /** Elevation of the origin for a new object (wall objects); ceiling and worktop objects take it from the room. */
  defaultElevationMm: number;
};

export const OBJECT_CATEGORIES: { id: ObjectCategory; label: string }[] = [
  { id: "appliance", label: "Pajisje" },
  { id: "furniture", label: "Mobilie" },
  { id: "decor", label: "Dekor" },
  { id: "lighting", label: "Ndriçim" },
  { id: "door", label: "Dyer" },
  { id: "window", label: "Dritare" },
];

/** Worktop surface of a standard base run (880 mm cabinets + 38 mm countertop), used before snapping. */
export const DEFAULT_WORKTOP_SURFACE_MM = 918;

const MOUNTING_ORIGIN: Record<ObjectMounting, ObjectOrigin> = {
  floor: "back-left-bottom",
  wall: "back-left-bottom",
  "built-in-niche": "back-left-bottom",
  "on-worktop": "worktop-surface",
  ceiling: "ceiling",
};

type Entry = Omit<CatalogObject, "origin" | "glb" | "thumbnail" | "defaultElevationMm"> & { defaultElevationMm?: number };

const b = (min: [number, number, number], max: [number, number, number]): ObjectBounds => ({ min, max });

const ENTRIES: Entry[] = [
  { id: "frigorifer-60", name: "Frigorifer 60", category: "appliance", mounting: "floor", bounds: b([0, 0, 0], [600, 1850, 685]), blocksWalking: true },
  { id: "frigorifer-amerikan", name: "Frigorifer amerikan", category: "appliance", mounting: "floor", bounds: b([0, 0, 0], [910, 1780, 755]), blocksWalking: true },
  { id: "furre-60", name: "Furrë inkaso 60", category: "appliance", mounting: "built-in-niche", bounds: b([0, 0, 0], [595, 595, 600]), blocksWalking: true },
  { id: "mikrovale-60", name: "Mikrovalë inkaso 60", category: "appliance", mounting: "built-in-niche", bounds: b([0, 0, 0], [595, 380, 562]), blocksWalking: true },
  { id: "pllake-gatimi-60", name: "Pllakë gatimi 60", category: "appliance", mounting: "on-worktop", bounds: b([0, -50, 0], [600, 8, 520]), blocksWalking: false },
  { id: "pllake-me-aspirator-80", name: "Pllakë me aspirator 80", category: "appliance", mounting: "on-worktop", bounds: b([0, -50, 0], [800, 8, 520]), blocksWalking: false },
  { id: "aspirator-60", name: "Aspirator me oxhak 60", category: "appliance", mounting: "wall", bounds: b([0, 0, 0], [600, 760, 500]), blocksWalking: true, defaultElevationMm: 1550 },
  { id: "lavaman-rubinet", name: "Lavaman me rubinet", category: "appliance", mounting: "on-worktop", bounds: b([-15, -200, -73], [515, 373, 465]), blocksWalking: false },
  { id: "pjatalarese-60", name: "Pjatalarëse inkaso 60", category: "appliance", mounting: "built-in-niche", bounds: b([0, 0, 0], [598, 815, 553]), blocksWalking: true },
  { id: "tv-65", name: 'TV 65"', category: "decor", mounting: "wall", bounds: b([0, 0, 0], [1450, 840, 32]), blocksWalking: true, defaultElevationMm: 1000 },
  { id: "karrige", name: "Karrige", category: "furniture", mounting: "floor", bounds: b([10, 0, 10], [450, 900, 510]), blocksWalking: true },
  { id: "tavoline-buke-180", name: "Tavolinë buke 180", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [1800, 750, 900]), blocksWalking: true },
  { id: "llambe-varur", name: "Llambë e varur", category: "lighting", mounting: "ceiling", bounds: b([0, -920, 0], [300, 0, 300]), blocksWalking: false },
  { id: "spot", name: "Spot", category: "lighting", mounting: "ceiling", bounds: b([0, -252, 0], [120, 0, 120]), blocksWalking: false },
];

export const OBJECT_CATALOG: CatalogObject[] = ENTRIES.map((e) => ({
  ...e,
  origin: MOUNTING_ORIGIN[e.mounting],
  glb: `/models/objekte/${e.id}.glb`,
  thumbnail: `/library/objekte/${e.id}.png`,
  defaultElevationMm: e.defaultElevationMm ?? 0,
}));

const BY_ID = new Map(OBJECT_CATALOG.map((o) => [o.id, o]));

export function getCatalogObject(id: string): CatalogObject | null {
  return BY_ID.get(id) ?? null;
}

/** Outer size in millimetres (width × height × depth), from the bounds. */
export function objectSize(o: Pick<CatalogObject, "bounds">): { width: number; height: number; depth: number } {
  const { min, max } = o.bounds;
  return { width: max[0] - min[0], height: max[1] - min[1], depth: max[2] - min[2] };
}
