import { card, mod } from "./modules";
import type { KitchenTemplate } from "./types";

export const ISLANDS: readonly KitchenTemplate[] = [
  {
    id: "ishull-mur-lisi",
    shape: "island",
    name: "Mur prej lisi me ishull të bardhë",
    detail: "Kolona deri lart · soba në ishull",
    fronts: "white",
    worktop: "marvel",
    handle: "none",
    looks: ["two", "light", "wood"],
    accent: { fronts: "oak", on: "tall" },
    runs: [
      { side: "main", modules: [card("fridge", "frigorifer-inkaso", 600), card("tall", "ushqime-1", 600, true), mod("sink", 800), mod("dishwasher", undefined, true), card("oven", "kolone-furre-mikrovale", 600), card("tall", "ushqime-1", 600, true)], uppers: false },
      { side: "island", modules: [card("drawer", "sirtare-2", 800), card("cooktop", "pllake-sirtare", 800, false, 800), card("drawer", "sirtare-2", 400)], uppers: false },
    ],
  },
  {
    id: "ishull-ulese-antracit",
    shape: "island",
    name: "Ishull me ulëse · E gjitha antracit",
    detail: "Soba në ishull · tri vende për t’u ulur",
    fronts: "anthracite",
    worktop: "fossil",
    handle: "none",
    looks: ["dark"],
    runs: [
      { side: "main", modules: [card("fridge", "frigorifer-inkaso", 600), card("drawer", "sirtare-2", 800, true), mod("sink", 800), mod("dishwasher", undefined, true), card("oven", "kolone-furre", 600)], uppers: "lift" },
      { side: "island", modules: [card("drawer", "sirtare-3", 600), card("cooktop", "pllake-sirtare", 800, false, 800), card("drawer", "sirtare-3", 600)], uppers: false, seats: 3 },
    ],
  },
  {
    id: "ishull-ulese-arra",
    shape: "island",
    name: "Ishull me ulëse · Arra me gur të çelët",
    detail: "Soba te muri · ishull për punë dhe për t’u ulur",
    fronts: "walnut",
    worktop: "marvel",
    handle: "none",
    looks: ["wood"],
    runs: [
      { side: "main", modules: [card("fridge", "frigorifer-inkaso", 600), mod("sink", 800), mod("dishwasher", undefined, true), card("drawer", "sirtare-1-2", 600, true), card("hob", "furre-sirtar", 600), card("drawer", "nxjerrese-shishe", 300, true)], uppers: "doors" },
      { side: "island", modules: [card("drawer", "sirtare-3", 900, false, 600), card("door", "poshte-2-dyer", 900, true, 600)], uppers: false, seats: 3 },
    ],
  },
  {
    id: "ishull-gri-beton",
    shape: "island",
    name: "Me ishull · Gri me beton",
    detail: "Rafte të hapura te muri · ishull me sirtarë",
    fronts: "grey",
    worktop: "beton",
    handle: "bar",
    looks: ["light"],
    runs: [
      { side: "main", modules: [card("fridge", "frigorifer-inkaso", 600), card("door", "sirtar-dere", 600, true), mod("sink", 800), mod("dishwasher", undefined, true), card("hob", "furre-sirtar", 600)], uppers: "shelves" },
      { side: "island", modules: [card("door", "raft-poshte", 400, true), card("drawer", "sirtare-2", 800, false, 600), card("drawer", "sirtare-2", 800, false, 600)], uppers: false },
    ],
  },
  {
    id: "ishull-dy-ngjyra",
    shape: "island",
    name: "Mur i bardhë me ishull të gjelbër",
    detail: "Soba në ishull · dyer ngritëse lart",
    fronts: "white",
    worktop: "oak",
    handle: "bar",
    looks: ["two", "color", "light"],
    accent: { fronts: "sage", on: "island" },
    runs: [
      { side: "main", modules: [card("fridge", "frigorifer-inkaso", 600), card("drawer", "sirtare-3", 600, true), mod("sink", 800), mod("dishwasher", undefined, true), card("drawer", "nxjerrese-mbeturina", 450, true), card("oven", "kolone-furre-sirtare", 600)], uppers: "lift" },
      { side: "island", modules: [card("drawer", "sirtare-3", 600), card("cooktop", "pllake-sirtare", 800, false, 800), card("door", "raft-shishe", 300, false, 300)], uppers: false },
    ],
  },
];
