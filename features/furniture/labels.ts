/** Albanian names for engine and catalog ids shown in the furniture editor and the cabinet configurator. */

import type { CabinetCategory, CabinetTypeId, EdgePosition, HardwareSlot, MaterialSlot, PartGroup, RoomMaterialKey } from "@/engines/cabinet";
import { TERMS } from "@/lib/i18n/terms";

import { PREVIEW_MATERIALS } from "./preview-materials";

/** Also the default name of a new cabinet; no label may start with another label plus a space. */
export const CABINET_TYPE_LABELS: Record<CabinetTypeId, string> = {
  base_single_door: "Kuti poshtë me një derë",
  base_double_door: "Kuti poshtë me dy dyer",
  base_drawer: "Kuti poshtë me sirtarë",
  base_sink: "Kuti poshtë për lavaman",
  base_open_shelf: "Kuti poshtë me raft të hapur",
  base_pullout: "Kuti poshtë nxjerrëse",
  base_corner: "Kuti këndi poshtë",
  base_l_corner: "Kënd L poshtë",
  base_oven: "Kuti poshtë për furrë",
  wall_single_door: "Kuti lart me një derë",
  wall_double_door: "Kuti lart me dy dyer",
  wall_open_shelf: "Kuti lart me raft të hapur",
  wall_floating_shelf: "Raft i varur",
  wall_lift_up: "Kuti lart me derë ngritëse",
  wall_corner: "Kuti këndi lart",
  tall_pantry: "Kolonë për ushqime",
  tall_fridge: "Kolonë për frigorifer inkaso",
  tall_oven: "Kolonë për furrë",
  tall_storage: "Kolonë me rafte",
  base_filler: "Mbushës",
  wall_filler: "Mbushës",
  tall_filler: "Mbushës",
};

export const CATEGORY_LABELS: Record<CabinetCategory, string> = { base: "Kutitë poshtë", wall: "Kutitë lart", tall: "Kolonat" };

export const SLOT_LABELS: Record<MaterialSlot, string> = {
  body: TERMS.carcass,
  side: "Anësoret",
  front: "Të gjitha frontet",
  door: "Dyert",
  drawerFront: "Frontet e sirtarëve",
  back: "Shpina",
  shelf: "Raftet",
  drawerBox: "Kutitë e sirtarëve",
  drawerBottom: "Fundet e sirtarëve",
  handle: TERMS.handles,
};

export const HARDWARE_LABELS: Record<HardwareSlot, string> = {
  hinge: TERMS.hinges,
  runner: TERMS.drawerRunners,
  handle: TERMS.handles,
  legs: TERMS.legs,
  lift: "Mekanizmi ngritës",
  pullout: "Mekanizmi nxjerrës",
};

export const PART_GROUP_LABELS: Record<PartGroup, string> = {
  carcass: TERMS.carcass,
  back: "Shpina",
  interior: "Brendësia",
  fronts: TERMS.fronts,
  drawers: "Kutitë e sirtarëve",
  base: "Baza",
  hardware: TERMS.hardware,
};

export const EDGE_POSITION_LABELS: Record<EdgePosition, string> = { front: "para", back: "prapa", left: "majtas", right: "djathtas", top: "sipër", bottom: "poshtë" };

const PROFILE_LABELS: Record<string, string> = {
  "standard-grooved": "Standard (fundi dhe tavani mes anësoreve, shpina në kanal)",
  "overlay-back": "Tavani mbi anësore, anësoret mbi fund, shpina e fiksuar prapa",
};
export const profileLabel = (profile: { id: string; name: string }) => PROFILE_LABELS[profile.id] ?? profile.name;

/** The names in preview-materials.ts are part of the manufacturing input hash, so they are translated only for display. */
const PREVIEW_MATERIAL_LABELS: Record<string, string> = {
  "preview:white": "Melaminë e bardhë",
  "preview:light-grey": "Melaminë gri e çelët",
  "preview:anthracite": "Melaminë antracit",
  "preview:oak": "Dekor lisi natyral",
  "preview:walnut": "Dekor arre",
  "preview:sage": "Llak jeshil sherebele",
  "preview:hdf-white": "HDF e bardhë",
  "preview:hdf-brown": "HDF e papërpunuar",
};
export const previewMaterialLabel = (material: { id: string; name: string }) => PREVIEW_MATERIAL_LABELS[material.id] ?? material.name;

const BY_ENGLISH_NAME = new Map(PREVIEW_MATERIALS.map((m) => [m.name, previewMaterialLabel(m)]));
/** For stored results, which keep the English preview name; every other name stays as it is. */
export const materialNameSq = (name: string) => BY_ENGLISH_NAME.get(name) ?? name;

export const ROOM_PART_LABELS: Record<RoomMaterialKey, string> = {
  front: TERMS.fronts,
  body: TERMS.carcass,
  countertop: TERMS.countertop,
  handle: TERMS.handles,
  plinth: TERMS.plinth,
  wall: "Muri",
  floor: "Dyshemeja",
};

export const EDITOR_LABELS = {
  webglFailed: "Pamja 3D nuk u hap. Kontrollo që përshpejtimi grafik / WebGL të jetë i ndezur në shfletues.",
  notSelected: "Pa zgjedhur",
  notAllowed: "Nuk ke leje të ndryshosh mobiliet në këtë projekt.",
  notSaved: (reason: string) => `Nuk u ruajt: ${reason}`,
  showPart: (name: string) => `Shfaq: ${name}`,
  hidePart: (name: string) => `Fshih: ${name}`,
} as const;
