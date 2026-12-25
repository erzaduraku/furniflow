import { createDefaultConfig, section } from "./definitions";
import { WORKSHOP_MATERIALS } from "./materials";
import { WORKSHOP_PROFILE_ID } from "./profiles";
import type { CabinetTypeId } from "./schema";
import type { CabinetConfig, CabinetSection } from "./types";

/*
 * Workshop presets: the client's own cabinets, translated from their SketchUp dynamic components (one preset per
 * `.skp` file). A preset is only a starting configuration for an existing cabinet type: the engine still generates
 * every part, so presets resize, appear in the cutting list and get priced like any other cabinet.
 *
 * Dimensions come from each component's nominal size and formulas (cm in SketchUp, mm here). SketchUp depths include
 * the 18 mm front; `depth` here is the carcass depth without the front. Values marked "estimated" were not stored as
 * parameters in the file and were read from its geometry: confirm them with the workshop.
 */

export type WorkshopPresetGroup = "base" | "wall" | "middle" | "tall" | "corner";

export type WorkshopPreset = {
  id: string;
  /** The name the workshop uses (from the SketchUp file). */
  name: string;
  group: WorkshopPresetGroup;
  /** SketchUp file the preset was translated from. */
  source: string;
  /** Picture taken from the SketchUp file, served from /public. */
  thumbnail: string;
  /** What was estimated or simplified when translating, shown to the user. */
  note: string | null;
  /** Earlier display names, so cabinets saved under them are still recognised. */
  formerNames?: readonly string[];
  type: CabinetTypeId;
  width: number;
  height: number;
  depth: number;
  sections: CabinetSection[];
  base?: CabinetConfig["base"];
  blindCornerWidth?: number;
};

export const WORKSHOP_PRESET_GROUPS: { id: WorkshopPresetGroup; label: string }[] = [
  { id: "base", label: "Kutitë poshtë" },
  { id: "corner", label: "Këndet" },
  { id: "middle", label: "Kutitë e mesit" },
  { id: "wall", label: "Kutitë lart" },
  { id: "tall", label: "Kutitë e larta" },
];

/** Base units: 780 mm carcass on 100 mm legs (këmbëza) = 880 mm, 578 mm deep with the front. */
const LEGS: CabinetConfig["base"] = { type: "legs", height: 100 };
const PLINTH: CabinetConfig["base"] = { type: "plinth", height: 100 };
const NONE: CabinetConfig["base"] = { type: "none", height: 0 };
const BASE_H = 880;
const BASE_D = 560;

// The workshop's boards (preview catalog IDs; a materials table row with the same ID replaces them).
export { WORKSHOP_MATERIALS };

const doors = (doorCount: number, shelfCount: number, extra: Partial<CabinetSection> = {}) => section({ front: "doors", doorCount, shelfCount, ...extra });
const thumb = (id: string) => `/library/punetoria/${id}.png`;

export const WORKSHOP_PRESETS: WorkshopPreset[] = [
  {
    id: "kutia-baze",
    name: "Kutia bazë",
    group: "base",
    source: "kutia baze.skp",
    thumbnail: thumb("kutia-baze"),
    note: null,
    type: "base_single_door",
    width: 600,
    height: BASE_H,
    depth: BASE_D,
    base: LEGS,
    sections: [doors(1, 1)],
  },
  {
    id: "kutia-fiokeve-3",
    name: "Kutia e sirtarëve me 3 kapakë",
    formerNames: ["Kutia e fiokëve me 3 kapakë"],
    group: "base",
    source: "kutia fijokeve me 3 kapaka.skp",
    thumbnail: thumb("kutia-fiokeve-3"),
    note: null,
    type: "base_drawer",
    width: 600,
    height: BASE_H,
    depth: BASE_D,
    base: LEGS,
    sections: [section({ front: "drawers", drawerCount: 3 })],
  },
  {
    id: "kutia-fiokeve-2",
    name: "Kutia e sirtarëve me 2 kapakë",
    formerNames: ["Kutia e fiokëve me 2 kapakë"],
    group: "base",
    source: "kutia fijokeve me dy kapaka.skp",
    thumbnail: thumb("kutia-fiokeve-2"),
    note: null,
    type: "base_drawer",
    width: 600,
    height: BASE_H,
    depth: BASE_D,
    base: LEGS,
    sections: [section({ front: "drawers", drawerCount: 2 })],
  },
  {
    id: "kutia-llavamanit",
    name: "Kutia e lavamanit",
    group: "base",
    source: "kutia llavamanit.skp",
    thumbnail: thumb("kutia-llavamanit"),
    note: null,
    type: "base_sink",
    width: 600,
    height: BASE_H,
    depth: BASE_D,
    base: LEGS,
    sections: [doors(1, 0, { appliance: "sink" })],
  },
  {
    id: "kuti-furres-poshte",
    name: "Kuti vetëm e furrës",
    group: "base",
    source: "kuti veq e furres.skp",
    thumbnail: thumb("kuti-furres-poshte"),
    note: "Sirtari poshtë furrës merr hapësirën që mbetet.",
    type: "base_oven",
    width: 600,
    height: BASE_H,
    depth: BASE_D,
    base: LEGS,
    sections: [section({ front: "drawers", drawerCount: 1 }), section({ front: "niche", height: 595, appliance: "oven" })],
  },
  {
    id: "kuti-teli",
    name: "Kuti teli (sirtar i ngushtë)",
    formerNames: ["Kuti teli (fiokë e ngushtë)"],
    group: "base",
    source: "kuti teli.skp",
    thumbnail: thumb("kuti-teli"),
    note: "Mekanizmi i telit modelohet si një sirtar me një kapak.",
    type: "base_pullout",
    width: 200,
    height: BASE_H,
    depth: BASE_D,
    base: LEGS,
    sections: [section({ front: "drawers", drawerCount: 1 })],
  },
  {
    id: "kendi-120",
    name: "Kendi 120 cm",
    group: "corner",
    source: "Kendi 120cm.skp",
    thumbnail: thumb("kendi-120"),
    note: "Kënd i verbër: 600 mm mbulohen nga rreshti fqinj, një kapak.",
    type: "base_corner",
    width: 1200,
    height: BASE_H,
    depth: BASE_D,
    base: PLINTH,
    blindCornerWidth: 600,
    sections: [doors(1, 1)],
  },
  {
    id: "kendi-mesit",
    name: "Kendi i mesit poshtë",
    group: "corner",
    source: "kendi i mesit posht.skp",
    thumbnail: thumb("kendi-mesit"),
    note: "Në SketchUp është kënd në formë L; këtu ndërtohet si kënd i verbër (370 mm).",
    type: "wall_corner",
    width: 795,
    height: 353,
    depth: 412,
    base: NONE,
    blindCornerWidth: 370,
    sections: [doors(1, 1)],
  },
  {
    id: "kuti-mesit",
    name: "Kuti e mesit",
    group: "middle",
    source: "Kuti e mesit.skp",
    thumbnail: thumb("kuti-mesit"),
    note: null,
    type: "wall_lift_up",
    width: 600,
    height: 355,
    depth: 350,
    base: NONE,
    sections: [section({ front: "flap", doorCount: 1, shelfCount: 1 })],
  },
  {
    id: "kuti-lart-60",
    name: "Kuti lart 60 cm",
    group: "wall",
    source: "kuti lart 60cm.skp",
    thumbnail: thumb("kuti-lart-60"),
    note: "Kuti e thellë mbi frigorifer ose kuti të lartë.",
    type: "wall_lift_up",
    width: 600,
    height: 500,
    depth: 580,
    base: NONE,
    sections: [section({ front: "flap", doorCount: 1, shelfCount: 0 })],
  },
  {
    id: "kuti-lart-120",
    name: "Kuti lart 120 cm",
    group: "wall",
    source: "Kuti lart 120.skp",
    thumbnail: thumb("kuti-lart-120"),
    note: "Lartësia dhe thellësia janë vlerësuar nga gjeometria (455 × 580 mm).",
    type: "wall_double_door",
    width: 1200,
    height: 455,
    depth: 580,
    base: NONE,
    sections: [doors(2, 0)],
  },
  {
    id: "milaim-raft-150",
    name: "Raft i hapur 150 cm",
    group: "wall",
    source: "Milaim njona.skp",
    thumbnail: thumb("milaim-raft-150"),
    note: "Masat janë vlerësuar nga gjeometria (1496 × 250 × 250 mm).",
    type: "wall_open_shelf",
    width: 1496,
    height: 250,
    depth: 250,
    base: NONE,
    sections: [section({ front: "open", shelfCount: 0, partitionCount: 1 })],
  },
  {
    id: "milaim-raft-130",
    name: "Raft i hapur 130 cm",
    group: "wall",
    source: "milaim tjetra.skp",
    thumbnail: thumb("milaim-raft-130"),
    note: "Masat janë vlerësuar nga gjeometria (1290 × 250 × 250 mm).",
    type: "wall_open_shelf",
    width: 1290,
    height: 250,
    depth: 250,
    base: NONE,
    sections: [section({ front: "open", shelfCount: 0, partitionCount: 1 })],
  },
  {
    id: "kutia-frigoriferit",
    name: "Kutia e frigoriferit",
    group: "tall",
    source: "kutia frigoriferit.skp",
    thumbnail: thumb("kutia-frigoriferit"),
    note: "Hapësira e frigoriferit 1780 mm; kontrollo me udhëzimet e frigoriferit.",
    type: "tall_fridge",
    width: 648,
    height: 2400,
    depth: BASE_D,
    base: LEGS,
    sections: [doors(1, 0, { height: 1780, appliance: "fridge" }), doors(1, 1)],
  },
  {
    id: "kutia-furres",
    name: "Kutia e furrës (furrë + mikrovalë)",
    group: "tall",
    source: "kutia furres.skp",
    thumbnail: thumb("kutia-furres"),
    note: "Lartësitë e hapësirave (furrë 595, mikrovalë 380 mm) janë standarde; kontrollo me pajisjet.",
    type: "tall_oven",
    width: 600,
    height: 2400,
    depth: BASE_D,
    base: LEGS,
    sections: [
      doors(1, 1, { height: 750 }),
      section({ front: "niche", height: 595, appliance: "oven" }),
      section({ front: "niche", height: 380, appliance: "oven" }),
      doors(1, 1),
    ],
  },
  {
    id: "kuti-regalli-90",
    name: "Kuti regalli 90 × 200",
    group: "tall",
    source: "kuti regalli 90x200.skp",
    thumbnail: thumb("kuti-regalli-90"),
    note: null,
    type: "tall_storage",
    width: 900,
    height: 2000,
    depth: 553,
    base: NONE,
    sections: [section({ front: "open", shelfCount: 4 })],
  },
  {
    id: "kuti-90-fioka",
    name: "Kuti 90 me sirtarë 90 × 200",
    formerNames: ["Kuti 90 me fioka 90 × 200"],
    group: "tall",
    source: "kuti 90 me fioka komplet 90x200.skp",
    thumbnail: thumb("kuti-90-fioka"),
    note: "Pjesa sipër sirtarëve është e hapur, pa rafte.",
    type: "tall_storage",
    width: 900,
    height: 2000,
    depth: 535,
    base: NONE,
    sections: [section({ front: "drawers", drawerCount: 3, height: 600 }), section({ front: "open", shelfCount: 0 })],
  },
];

const BY_ID = new Map(WORKSHOP_PRESETS.map((p) => [p.id, p]));

export function getWorkshopPreset(id: string): WorkshopPreset | null {
  return BY_ID.get(id) ?? null;
}

/**
 * A complete configuration for a preset: the type's defaults with the workshop's construction (profile, 3 mm back,
 * handleless gola fronts) and the preset's size and sections.
 */
export function createPresetConfig(presetId: string, id: string): CabinetConfig | null {
  const p = getWorkshopPreset(presetId);
  if (!p) return null;
  const config = createDefaultConfig(p.type, id);
  return {
    ...config,
    profileId: WORKSHOP_PROFILE_ID,
    width: p.width,
    height: p.height,
    depth: p.depth,
    backThickness: 3,
    base: { ...(p.base ?? config.base) },
    sections: p.sections.map((s) => ({ ...s, drawerWeights: s.drawerWeights ? [...s.drawerWeights] : null })),
    handle: { ...config.handle, type: config.handle.type === "none" ? "none" : "edge-profile" },
    blindCorner: config.blindCorner ? { ...config.blindCorner, width: p.blindCornerWidth ?? config.blindCorner.width } : null,
    // No materials here: the workshop boards are resolveMaterial's last level, so a room default can replace them.
  };
}
