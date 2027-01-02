/*
 * Fixed 3D objects that are placed in a room but never manufactured: appliances, furniture, decor and lights.
 * Models live in /public/models/objekte (from build_generic_models.py and import_decor.mjs in scripts/models) and may be replaced by the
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
  /** Goes to the island first: a stool behind it, a hanging lamp above it. */
  atIsland?: true;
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
  { id: "llambe-varur", name: "Llambë e varur", category: "lighting", mounting: "ceiling", bounds: b([0, -920, 0], [300, 0, 300]), blocksWalking: false, atIsland: true },
  { id: "spot", name: "Spot", category: "lighting", mounting: "ceiling", bounds: b([0, -252, 0], [120, 0, 120]), blocksWalking: false },
  { id: "induksion-60", name: "Pllakë me induksion 60", category: "appliance", mounting: "on-worktop", bounds: b([0, -50, 0], [600, 8, 520]), blocksWalking: false },
  { id: "induksion-80", name: "Pllakë me induksion 80", category: "appliance", mounting: "on-worktop", bounds: b([0, -50, 0], [800, 8, 520]), blocksWalking: false },
  { id: "induksion-90", name: "Pllakë me induksion 90", category: "appliance", mounting: "on-worktop", bounds: b([0, -50, 0], [900, 8, 520]), blocksWalking: false },
  { id: "aspirator-90", name: "Aspirator me oxhak 90", category: "appliance", mounting: "wall", bounds: b([0, 0, 0], [900, 760, 502]), blocksWalking: true, defaultElevationMm: 1550 },
  { id: "aspirator-inkaso-60", name: "Aspirator inkaso 60", category: "appliance", mounting: "wall", bounds: b([0, -2, 0], [598, 40, 300]), blocksWalking: true, defaultElevationMm: 1360 },
  { id: "aspirator-inkaso-90", name: "Aspirator inkaso 90", category: "appliance", mounting: "wall", bounds: b([0, -2, 0], [898, 40, 300]), blocksWalking: true, defaultElevationMm: 1360 },
  { id: "aspirator-tavani-90", name: "Aspirator tavani 90", category: "appliance", mounting: "ceiling", bounds: b([0, -94, 0], [900, 0, 600]), blocksWalking: false },
  { id: "furre-zeze-60", name: "Furrë e zezë 60", category: "appliance", mounting: "built-in-niche", bounds: b([0, 0, 0], [595, 595, 600]), blocksWalking: true },
  { id: "furre-kompakte-45", name: "Furrë kompakte 45", category: "appliance", mounting: "built-in-niche", bounds: b([0, 0, 0], [595, 450, 600]), blocksWalking: true },
  { id: "makine-kafeje-45", name: "Makinë kafeje inkaso 45", category: "appliance", mounting: "built-in-niche", bounds: b([0, 0, 0], [595, 450, 600]), blocksWalking: true },
  { id: "frigorifer-70", name: "Frigorifer 70", category: "appliance", mounting: "floor", bounds: b([0, 0, 0], [700, 2000, 715]), blocksWalking: true },
  { id: "verore-15", name: "Frigorifer vere 15", category: "appliance", mounting: "floor", bounds: b([0, 0, 0], [145, 815, 572]), blocksWalking: true },
  { id: "verore-30", name: "Frigorifer vere 30", category: "appliance", mounting: "floor", bounds: b([0, 0, 0], [295, 815, 572]), blocksWalking: true },
  { id: "verore-60", name: "Frigorifer vere 60", category: "appliance", mounting: "floor", bounds: b([0, 0, 0], [595, 815, 572]), blocksWalking: true },
  { id: "pjatalarese-45", name: "Pjatalarëse inkaso 45", category: "appliance", mounting: "built-in-niche", bounds: b([0, 0, 0], [448, 815, 553]), blocksWalking: true },
  { id: "lavatrice-60", name: "Lavatriçe 60", category: "appliance", mounting: "floor", bounds: b([0, 0, 0], [600, 850, 605]), blocksWalking: true },
  { id: "lavaman-1", name: "Lavaman me një govatë", category: "appliance", mounting: "on-worktop", bounds: b([-15, -200, -71], [745, 352, 465]), blocksWalking: false },
  { id: "lavaman-1-5", name: "Lavaman me një govatë e gjysmë", category: "appliance", mounting: "on-worktop", bounds: b([-15, -200, -71], [675, 352, 465]), blocksWalking: false },
  { id: "lavaman-2", name: "Lavaman me dy govata", category: "appliance", mounting: "on-worktop", bounds: b([-15, -200, -71], [795, 352, 465]), blocksWalking: false },
  { id: "lavaman-nen-banak", name: "Lavaman nën banak", category: "appliance", mounting: "on-worktop", bounds: b([0, -200, -69], [500, 262, 450]), blocksWalking: false },
  { id: "lavaman-i-zi", name: "Lavaman i zi", category: "appliance", mounting: "on-worktop", bounds: b([-15, -200, -69], [515, 262, 465]), blocksWalking: false },
  { id: "rubinet-larte", name: "Rubinet i lartë", category: "appliance", mounting: "on-worktop", bounds: b([0, 0, 0], [106, 352, 208]), blocksWalking: false },
  { id: "rubinet-drejte", name: "Rubinet i drejtë", category: "appliance", mounting: "on-worktop", bounds: b([2, 0, 2], [50, 262, 226]), blocksWalking: false },
  { id: "shirit-led-60", name: "Shirit LED 60", category: "lighting", mounting: "wall", bounds: b([0, 0, 0], [600, 12, 18]), blocksWalking: false, defaultElevationMm: 1386 },
  // Amazon Berkeley Objects, CC BY 4.0: scripts/models/import_decor.mjs, public/models/CREDITS.md.
  { id: "stol-druri-zi", name: "Stol druri i zi", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [440, 615, 361]), blocksWalking: true, atIsland: true },
  { id: "stol-dru-metal", name: "Stol dru dhe metal", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [480, 679, 401]), blocksWalking: true, atIsland: true },
  { id: "stol-druri-natyral", name: "Stol druri natyral", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [407, 698, 322]), blocksWalking: true, atIsland: true },
  { id: "stol-kembe-teli", name: "Stol druri, këmbë teli", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [326, 610, 326]), blocksWalking: true, atIsland: true },
  { id: "stol-shale-kafe", name: "Stol shalë kafe", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [454, 830, 473]), blocksWalking: true, atIsland: true },
  { id: "stol-shpine-zi", name: "Stol me shpinë, i zi", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [457, 938, 552]), blocksWalking: true, atIsland: true },
  { id: "stol-shpine-kafe", name: "Stol i lartë me shpinë, kafe", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [463, 1065, 562]), blocksWalking: true, atIsland: true },
  { id: "stol-shpine-gri", name: "Stol i lartë me shpinë, gri e çelët", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [459, 1033, 571]), blocksWalking: true, atIsland: true },
  { id: "stol-gri-metal", name: "Stol gri, këmbë metalike", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [490, 960, 490]), blocksWalking: true, atIsland: true },
  { id: "stol-shpine-hapur-gri", name: "Stol me shpinë të hapur, gri", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [536, 925, 524]), blocksWalking: true, atIsland: true },
  { id: "stol-shpine-hapur-blu", name: "Stol me shpinë të hapur, blu-gjelbër", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [536, 939, 522]), blocksWalking: true, atIsland: true },
  { id: "stol-shpine-bardhe", name: "Stol me shpinë, i bardhë", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [507, 973, 576]), blocksWalking: true, atIsland: true },
  { id: "stol-ulet-gri", name: "Stol i ulët gri, këmbë të zeza", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [469, 814, 480]), blocksWalking: true, atIsland: true },
  { id: "llambe-abazhur", name: "Llambë me abazhur pëlhure", category: "lighting", mounting: "ceiling", bounds: b([0, -950, 0], [399, 0, 399]), blocksWalking: false, atIsland: true },
  { id: "llambe-beton-kupe", name: "Llambë betoni, kupë", category: "lighting", mounting: "ceiling", bounds: b([0, -759, 0], [170, 0, 170]), blocksWalking: false, atIsland: true },
  { id: "llambe-beton-top", name: "Llambë betoni, top", category: "lighting", mounting: "ceiling", bounds: b([0, -764, 0], [139, 0, 139]), blocksWalking: false, atIsland: true },
  { id: "llambe-5-globe", name: "Llambë me 5 globe", category: "lighting", mounting: "ceiling", bounds: b([0, -869, 0], [863, 0, 299]), blocksWalking: false, atIsland: true },
  { id: "llambe-xham-zeze", name: "Llambë xhami e zezë", category: "lighting", mounting: "ceiling", bounds: b([0, -950, 0], [265, 0, 265]), blocksWalking: false, atIsland: true },
  { id: "llambe-kupole-xhami", name: "Llambë kupolë xhami gri", category: "lighting", mounting: "ceiling", bounds: b([0, -950, 0], [569, 0, 568]), blocksWalking: false, atIsland: true },
  { id: "llambe-kon-gri", name: "Llambë kon gri", category: "lighting", mounting: "ceiling", bounds: b([0, -683, 0], [267, 0, 267]), blocksWalking: false, atIsland: true },
  { id: "llambe-bardhe-dru", name: "Llambë e bardhë me dru", category: "lighting", mounting: "ceiling", bounds: b([0, -966, 0], [153, 0, 153]), blocksWalking: false, atIsland: true },
  { id: "llambe-thurur", name: "Llambë e thurur", category: "lighting", mounting: "ceiling", bounds: b([0, -950, 0], [456, 0, 456]), blocksWalking: false, atIsland: true },
  { id: "llambe-3-koka", name: "Llambë me 3 koka, gri", category: "lighting", mounting: "ceiling", bounds: b([0, -557, 0], [582, 0, 177]), blocksWalking: false, atIsland: true },
  { id: "karrige-plastike-gri", name: "Karrige plastike gri, këmbë druri", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [470, 795, 556]), blocksWalking: true },
  { id: "karrige-lekure-krahe", name: "Karrige lëkure me krahë", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [571, 832, 677]), blocksWalking: true },
  { id: "karrige-gri-metal", name: "Karrige e çelët, këmbë metalike", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [448, 864, 560]), blocksWalking: true },
  { id: "karrige-krahe-bezhe", name: "Karrige me krahë, bezhë", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [560, 840, 580]), blocksWalking: true },
  { id: "karrige-thurje", name: "Karrige druri me thurje", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [473, 905, 533]), blocksWalking: true },
  { id: "karrige-druri-zeze", name: "Karrige druri e zezë", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [506, 844, 483]), blocksWalking: true },
  { id: "karrige-plastike-bezhe", name: "Karrige plastike bezhë", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [531, 800, 511]), blocksWalking: true },
  { id: "karrige-kafe-metal", name: "Karrige kafe, këmbë metalike", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [479, 819, 560]), blocksWalking: true },
  { id: "tavoline-dru-celet", name: "Tavolinë dru i çelët, këmbë të zeza", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [1803, 762, 991]), blocksWalking: true },
  { id: "tavoline-rrumbullaket-dru", name: "Tavolinë e rrumbullakët druri", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [1038, 666, 1038]), blocksWalking: true },
  { id: "tavoline-gjate-dru", name: "Tavolinë e gjatë druri 260", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [2603, 752, 1000]), blocksWalking: true },
  { id: "tavoline-kornize-metal", name: "Tavolinë me kornizë metalike", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [1805, 767, 893]), blocksWalking: true },
  { id: "tavoline-rrumbullaket-bardhe", name: "Tavolinë e rrumbullakët e bardhë", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [896, 762, 896]), blocksWalking: true },
  { id: "tavoline-dru-metal-220", name: "Tavolinë druri 220, këmbë metalike", category: "furniture", mounting: "floor", bounds: b([0, 0, 0], [2200, 757, 1000]), blocksWalking: true },
  { id: "vazo-zeze", name: "Vazo e zezë", category: "decor", mounting: "on-worktop", bounds: b([0, 0, 0], [136, 289, 136]), blocksWalking: false },
  { id: "vazo-bardhe-pala", name: "Vazo e bardhë me pala", category: "decor", mounting: "on-worktop", bounds: b([0, 0, 0], [133, 263, 133]), blocksWalking: false },
  { id: "saksi-bardhe-dru", name: "Saksi e bardhë me këmbë druri", category: "decor", mounting: "floor", bounds: b([0, 0, 0], [224, 358, 224]), blocksWalking: true },
  { id: "saksi-gur-dru", name: "Saksi guri me këmbë druri", category: "decor", mounting: "floor", bounds: b([0, 0, 0], [284, 320, 284]), blocksWalking: true },
  { id: "saksi-bardhe-metal", name: "Saksi e bardhë, këmbë metalike", category: "decor", mounting: "floor", bounds: b([0, 0, 0], [263, 362, 267]), blocksWalking: true },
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
