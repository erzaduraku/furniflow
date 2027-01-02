import { describe, expect, it } from "vitest";

import {
  CABINET_TYPE_IDS,
  WORKSHOP_EDGE_BANDING,
  createDefaultConfig,
  findCollisions,
  generateCabinet,
  isFiller,
  isFloatingShelf,
  materialQuantities,
  partList,
  validateShelfSpacing,
  type CabinetConfig,
  type CabinetPart,
  type CabinetTypeId,
  type GeneratedCabinet,
} from "@/engines/cabinet";
import { partToBox } from "@/engines/cabinet/geometry";

function build(type: CabinetTypeId, change: (c: CabinetConfig) => void = () => {}): GeneratedCabinet {
  const config = createDefaultConfig(type, "cab-1");
  change(config);
  const result = generateCabinet(config);
  if (!result.ok) throw new Error(result.errors.map((e) => `${e.path}: ${e.message}`).join("\n"));
  return result.cabinet;
}

function errors(type: CabinetTypeId, change: (c: CabinetConfig) => void) {
  const config = createDefaultConfig(type, "cab-1");
  change(config);
  const result = generateCabinet(config);
  if (result.ok) throw new Error("expected the configuration to be rejected");
  return result.errors;
}

const part = (c: GeneratedCabinet, key: string): CabinetPart => {
  const p = c.parts.find((x) => x.key === key);
  if (!p) throw new Error(`missing part ${key}; have ${c.parts.map((x) => x.key).join(", ")}`);
  return p;
};
const dims = (p: CabinetPart) => [p.length, p.width, p.thickness];
const ofType = (c: GeneratedCabinet, type: CabinetPart["type"]) => c.parts.filter((p) => p.type === type);

const CARCASS_TYPES = CABINET_TYPE_IDS.filter((type) => !isFiller({ type }));

describe("cabinet definitions", () => {
  it.each(CARCASS_TYPES)("%s generates from its defaults without collisions", (type) => {
    const cabinet = build(type);
    expect(cabinet.parts.length).toBeGreaterThan(isFloatingShelf(cabinet.config) ? 1 : 5);
    expect(findCollisions(cabinet.parts)).toEqual([]);
    expect(new Set(cabinet.parts.map((p) => p.id)).size).toBe(cabinet.parts.length);
  });

  it("is deterministic", () => {
    expect(generateCabinet(createDefaultConfig("tall_oven", "x"))).toEqual(generateCabinet(createDefaultConfig("tall_oven", "x")));
  });
});

describe("standard base cabinet (800 × 870 × 560, 18 mm board, grooved 8 mm back)", () => {
  const c = build("base_double_door");

  it("separates external, carcass and internal dimensions", () => {
    expect(c.dimensions.external).toEqual({ width: 800, height: 870, depth: 578 });
    expect(c.dimensions.carcass).toEqual({ width: 800, height: 720, depth: 560, bottomY: 150 });
    expect(c.dimensions.internal).toEqual({ width: 764, height: 684, depth: 536 });
  });

  it("calculates sides, top and bottom from board thickness", () => {
    expect(dims(part(c, "side-left"))).toEqual([720, 560, 18]);
    expect(part(c, "side-right").position).toEqual({ x: 782, y: 150, z: 0 });
    expect(dims(part(c, "bottom"))).toEqual([764, 560, 18]);
    expect(dims(part(c, "top"))).toEqual([764, 560, 18]);
    expect(part(c, "top").position.y).toBe(852);
  });

  it("calculates the grooved back panel", () => {
    const back = part(c, "back");
    expect(dims(back)).toEqual([700, 780, 8]);
    expect(back.position).toEqual({ x: 10, y: 160, z: 16 });
    expect(back.housedIn).toEqual(["side-left", "side-right", "bottom", "top"]);
  });

  it("positions the shelf in the middle and sets it back from the front", () => {
    const shelf = part(c, "shelf-0-0-0");
    expect(dims(shelf)).toEqual([762, 516, 18]);
    expect(shelf.position).toEqual({ x: 19, y: 501, z: 24 });
    expect([shelf.cutLength, shelf.cutWidth]).toEqual([762, 515]);
  });

  it("sizes two doors with edge and centre gaps", () => {
    const [d0, d1] = ofType(c, "door");
    expect(dims(d0)).toEqual([717, 397, 18]);
    expect(dims(d1)).toEqual([717, 397, 18]);
    expect(d0.position).toEqual({ x: 1.5, y: 151.5, z: 560 });
    expect(d1.position.x - (d0.position.x + d0.size.x)).toBe(3);
    expect([d0.cutLength, d0.cutWidth]).toEqual([715, 395]);
    expect(d0.notes[0]).toMatch(/2 hinges on the left/);
    expect(d1.notes[0]).toMatch(/on the right/);
  });

  it("bands the front edge of the sides and adds a plinth", () => {
    const side = part(c, "side-left");
    expect(side.edges.find((e) => e.position === "front")?.band).toEqual({ materialId: WORKSHOP_EDGE_BANDING, thickness: 1 });
    expect(side.edges.filter((e) => e.band)).toHaveLength(1);
    expect([side.cutLength, side.cutWidth]).toEqual([720, 559]);
    expect(dims(part(c, "plinth"))).toEqual([800, 150, 18]);
  });

  it("places handles on the fronts", () => {
    const handles = ofType(c, "handle");
    expect(handles).toHaveLength(2);
    expect(handles[0].kind).toBe("hardware");
    expect(handles[0].position.z).toBe(578);
  });
});

describe("single door and board thickness", () => {
  it("uses the configured board thickness everywhere", () => {
    const c = build("base_single_door", (x) => {
      x.width = 500;
      x.boardThickness = 16;
    });
    expect(dims(part(c, "side-left"))).toEqual([720, 560, 16]);
    expect(dims(part(c, "bottom"))).toEqual([468, 560, 16]);
    expect(c.dimensions.internal.width).toBe(468);
    expect(dims(ofType(c, "door")[0])).toEqual([717, 497, 18]);
  });

  it("rejects a single door wider than the profile allows", () => {
    expect(errors("base_single_door", (x) => (x.width = 800)).map((e) => e.code)).toContain("door_too_wide");
  });

  it("supports inset doors inside the opening", () => {
    const c = build("base_single_door", (x) => {
      x.width = 600;
      x.frontMounting = "inset";
    });
    const door = ofType(c, "door")[0];
    expect(dims(door)).toEqual([681, 561, 18]);
    expect(door.position).toEqual({ x: 19.5, y: 169.5, z: 542 });
    expect(part(c, "shelf-0-0-0").width).toBe(498);
    expect(c.dimensions.external.depth).toBe(560);
  });
});

describe("construction profiles", () => {
  it("builds top over sides, sides on the bottom and an overlay back", () => {
    const c = build("base_single_door", (x) => {
      x.width = 600;
      x.profileId = "overlay-back";
    });
    expect(dims(part(c, "top"))).toEqual([600, 552, 18]);
    expect(dims(part(c, "bottom"))).toEqual([600, 552, 18]);
    expect(dims(part(c, "side-left"))).toEqual([684, 552, 18]);
    expect(part(c, "side-left").position).toEqual({ x: 0, y: 168, z: 8 });
    expect(dims(part(c, "back"))).toEqual([720, 600, 8]);
    expect(part(c, "back").housedIn).toEqual([]);
    // This profile does not subtract banding from cut sizes.
    expect(part(c, "side-left").cutWidth).toBe(552);
  });

  it("rejects an unknown profile", () => {
    expect(errors("base_single_door", (x) => (x.profileId = "nope"))[0].code).toBe("unknown_profile");
  });
});

describe("drawer cabinets", () => {
  const c = build("base_drawer");

  it("splits the front height into equal drawer fronts", () => {
    const fronts = ofType(c, "drawer_front");
    expect(fronts.map((f) => [f.position.y, f.width])).toEqual([
      [151.5, 237],
      [391.5, 237],
      [631.5, 237],
    ]);
    expect(fronts.every((f) => f.length === 597)).toBe(true);
  });

  it("sizes drawer boxes from runner clearance, runner length and slot height", () => {
    const sides = ofType(c, "drawer_side");
    expect(sides).toHaveLength(6);
    expect(dims(part(c, "drawer-side-left-0-0"))).toEqual([500, 185, 16]);
    expect(dims(part(c, "drawer-side-left-0-1"))).toEqual([500, 203, 16]);
    expect(dims(part(c, "drawer-side-left-0-2"))).toEqual([500, 185, 16]);
    expect(part(c, "drawer-side-left-0-0").position).toEqual({ x: 31, y: 180, z: 60 });
    expect(dims(part(c, "drawer-box-front-0-0"))).toEqual([506, 185, 16]);
    expect(dims(part(c, "drawer-bottom-0-0"))).toEqual([518, 480, 8]);
  });

  it("supports custom drawer counts and weights", () => {
    const four = build("base_drawer", (x) => (x.sections[0].drawerCount = 4));
    expect(ofType(four, "drawer_front")).toHaveLength(4);
    const weighted = build("base_drawer", (x) => {
      x.sections[0].drawerCount = 2;
      x.sections[0].drawerWeights = [1, 2];
    });
    const [a, b] = ofType(weighted, "drawer_front");
    expect(a.width).toBe(238);
    expect(b.width).toBe(476);
  });

  it("rejects drawers too low for a box", () => {
    expect(errors("base_drawer", (x) => (x.sections[0].drawerCount = 8)).map((e) => e.code)).toContain("drawer_box_too_low");
  });

  it("rejects partitions and shelves in drawer sections", () => {
    const codes = errors("base_drawer", (x) => {
      x.sections[0].partitionCount = 1;
      x.sections[0].shelfCount = 1;
    }).map((e) => e.code);
    expect(codes).toEqual(expect.arrayContaining(["drawer_section_partitions", "drawer_section_shelves"]));
  });

  it("rejects weights that do not match the drawer count", () => {
    expect(errors("base_drawer", (x) => (x.sections[0].drawerWeights = [1, 1]))[0].path).toBe("sections.0.drawerWeights");
  });
});

describe("wall cabinets", () => {
  const c = build("wall_double_door");

  it("has no base and spaces two shelves evenly", () => {
    expect(c.dimensions.carcass.bottomY).toBe(0);
    expect(ofType(c, "plinth")).toHaveLength(0);
    const shelves = ofType(c, "shelf");
    expect(shelves.map((s) => s.position.y)).toEqual([234, 468]);
    expect(dims(shelves[0])).toEqual([762, 276, 18]);
    expect(dims(ofType(c, "door")[0])).toEqual([717, 397, 18]);
  });

  it("puts wall cabinet handles near the bottom", () => {
    const h = ofType(c, "handle")[0];
    expect(h.position.y + h.size.y / 2).toBe(121.5);
  });

  it("builds a lift-up flap with horizontal grain", () => {
    const lift = build("wall_lift_up");
    const flap = ofType(lift, "flap")[0];
    expect(flap.orientation.lengthAxis).toBe("x");
    expect(dims(flap)).toEqual([797, 397, 18]);
  });

  it("builds a blind corner with a blind panel and one door", () => {
    const corner = build("wall_corner");
    const blind = ofType(corner, "blind_panel")[0];
    const door = ofType(corner, "door")[0];
    expect(blind.width).toBe(347);
    expect(door.width).toBe(297);
    expect(door.notes[0]).toMatch(/on the right/);
  });

  it("rejects a plinth on a wall cabinet", () => {
    expect(errors("wall_single_door", (x) => (x.base = { type: "plinth", height: 100 }))[0].code).toBe("wall_cabinet_base");
  });
});

describe("tall cabinets", () => {
  it("stacks sections with a fixed divider and fronts meeting on its centre line", () => {
    const c = build("tall_pantry");
    expect(c.dimensions.sections.map((s) => [s.y0, s.y1])).toEqual([
      [168, 1614],
      [1632, 2082],
    ]);
    expect(part(c, "divider-0").position.y).toBe(1614);
    const [lower, upper] = ofType(c, "door");
    expect(lower.length).toBe(1470);
    expect(upper.length).toBe(474);
    expect(upper.position.y - (lower.position.y + lower.length)).toBe(3);
    expect(lower.notes[0]).toMatch(/^3 hinges/);
    expect(ofType(c, "shelf").map((s) => s.position.y)).toEqual([516, 882, 1248, 1848]);
  });

  it("builds an oven tower with drawers, an open niche and a top door", () => {
    const c = build("tall_oven");
    expect(c.dimensions.sections.map((s) => s.height)).toEqual([683, 595, 600]);
    expect(ofType(c, "drawer_front").map((f) => f.width)).toEqual([352, 352]);
    expect(ofType(c, "door")).toHaveLength(1);
    expect(ofType(c, "divider")).toHaveLength(2);
  });

  it("builds a fridge housing without shelves in the niche", () => {
    const c = build("tall_fridge");
    expect(c.dimensions.sections[0].height).toBe(1225);
    expect(ofType(c, "shelf")).toHaveLength(0);
    expect(ofType(c, "door")[0].notes.join(" ")).toMatch(/integrated fridge/);
  });

  it("rejects fixed section heights that do not add up", () => {
    expect(errors("tall_oven", (x) => (x.sections[0].height = 500))[0].code).toBe("section_heights_mismatch");
  });

  it("rejects shelves in an appliance section", () => {
    expect(errors("tall_fridge", (x) => (x.sections[0].shelfCount = 2))[0].code).toBe("appliance_section_interior");
  });
});

describe("sink and partitions", () => {
  it("replaces the top with front and rear rails", () => {
    const c = build("base_sink");
    expect(ofType(c, "top")).toHaveLength(0);
    expect(dims(part(c, "rail-front"))).toEqual([764, 100, 18]);
    expect(part(c, "rail-back").position.z).toBe(24);
    expect(part(c, "back").length).toBe(710);
  });

  it("splits a section into columns with partitions and shelves per column", () => {
    const c = build("tall_storage", (x) => (x.sections[0].partitionCount = 1));
    const partition = part(c, "partition-0-0");
    expect(partition.position.x).toBe(391);
    expect(dims(partition)).toEqual([1914, 536, 18]);
    expect(ofType(c, "shelf")).toHaveLength(8);
    expect(part(c, "shelf-0-1-0").position.x).toBe(410);
  });
});

describe("validation", () => {
  it("rejects dimensions outside the category limits", () => {
    expect(errors("base_single_door", (x) => (x.width = 100))[0].code).toBe("width_too_small");
    expect(errors("wall_single_door", (x) => (x.depth = 650))[0].code).toBe("depth_too_large");
    expect(errors("tall_pantry", (x) => (x.height = 900))[0].code).toBe("height_too_small");
  });

  it("rejects negative and non-numeric values through the schema", () => {
    expect(errors("base_single_door", (x) => (x.width = -10))[0].path).toBe("width");
    expect(generateCabinet({ type: "base_single_door" }).ok).toBe(false);
  });

  it("rejects shelves too close together", () => {
    expect(errors("wall_single_door", (x) => (x.sections[0].shelfCount = 8)).map((e) => e.code)).toContain("shelf_spacing_too_small");
    expect(validateShelfSpacing(684, 2, 18, 80, "s")).toEqual([]);
  });

  it("rejects handles that do not fit", () => {
    expect(errors("base_drawer", (x) => (x.handle.length = 600))[0].code).toBe("handle_too_long");
  });

  it("rejects too many partitions", () => {
    expect(errors("wall_open_shelf", (x) => (x.sections[0].partitionCount = 4))[0].code).toBe("column_too_narrow");
  });

  it("detects overlapping parts but not declared grooves", () => {
    const c = build("base_single_door");
    const side = part(c, "side-left");
    const intruder = { ...side, key: "intruder", housedIn: [], position: { ...side.position, x: 5 } };
    expect(findCollisions([side, intruder])).toHaveLength(1);
    expect(findCollisions([side, part(c, "back")])).toHaveLength(0);
  });
});

describe("materials and manufacturing data", () => {
  it("assigns material IDs by slot with fallbacks, without changing dimensions", () => {
    const plain = build("base_drawer");
    const c = build("base_drawer", (x) => {
      x.materials.body = "oak";
      x.materials.front = "white";
      x.materials.back = "hdf";
    });
    expect(part(c, "side-left").materialId).toBe("oak");
    expect(part(c, "drawer-side-left-0-0").materialId).toBe("oak");
    expect(part(c, "drawer-bottom-0-0").materialId).toBe("hdf");
    expect(ofType(c, "drawer_front")[0].materialId).toBe("white");
    expect(c.parts.map(dims)).toEqual(plain.parts.map(dims));
  });

  it("carries part metadata for manufacturing", () => {
    const c = build("base_single_door");
    for (const p of c.parts) {
      expect(p.id).toBe(`cab-1:${p.key}`);
      expect(p.cabinetId).toBe("cab-1");
      expect(p.quantity).toBe(1);
      if (p.kind === "panel") expect(p.edges).toHaveLength(4);
    }
    expect(c.notes[0]).toMatch(/not defined as production data/);
  });

  it("groups identical parts in the part list and sums material quantities", () => {
    const c = build("base_double_door");
    const rows = partList(c);
    expect(rows.find((r) => r.name === "Door 1")?.quantity).toBe(2);
    expect(rows.every((r) => r.partIds.length === r.quantity)).toBe(true);
    const q = materialQuantities(c);
    const body = q.boards.find((b) => b.materialSlot === "body");
    const sides = q.boards.find((b) => b.materialSlot === "side");
    // top + bottom + plinth; the 2 sides have their own slot
    expect(body?.parts).toBe(3);
    expect(sides?.parts).toBe(2);
    expect(body!.areaM2 + sides!.areaM2).toBeCloseTo(2 * 0.72 * 0.56 + 2 * 0.764 * 0.56 + 0.8 * 0.15, 3);
    expect(q.hardware).toEqual([{ hardwareSlot: "handle", hardwareId: null, count: 2 }]);
    expect(q.banding[0].lengthM).toBeGreaterThan(0);
  });
});

describe("3D geometry", () => {
  it.each(CARCASS_TYPES)("%s boxes match the calculated part dimensions", (type) => {
    for (const p of build(type).parts) {
      const box = partToBox(p);
      const size = box.size.map((v) => Math.round(v * 1e6) / 1e3).sort((a, b) => a - b);
      expect(size).toEqual([p.length, p.width, p.thickness].sort((a, b) => a - b));
      expect(box.center[0] * 1000).toBeCloseTo(p.position.x + p.size.x / 2, 6);
      expect(box.center[1] * 1000).toBeCloseTo(p.position.y + p.size.y / 2, 6);
      expect(box.center[2] * 1000).toBeCloseTo(p.position.z + p.size.z / 2, 6);
    }
  });

  it("explodes without resizing", () => {
    const p = part(build("base_single_door"), "side-left");
    expect(partToBox(p, 1).size).toEqual(partToBox(p).size);
    expect(partToBox(p, 1).center[0]).toBeLessThan(partToBox(p).center[0]);
  });
});
