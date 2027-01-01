import { card, mod } from "./modules";
import type { KitchenTemplate } from "./types";

export const ROWS: readonly KitchenTemplate[] = [
  {
    id: "rresht-vogel-lis",
    shape: "row",
    name: "Rresht i vogël · E bardhë dhe lis",
    detail: "Nga 2.4 m · dyer ngritëse prej lisi",
    fronts: "white",
    worktop: "oak",
    handle: "none",
    looks: ["two", "light"],
    accent: { fronts: "oak", on: "upper" },
    runs: [
      { side: "main", modules: [card("fridge", "frigorifer-inkaso", 600), card("drawer", "sirtare-4", 300, true), mod("sink", 600), mod("dishwasher", undefined, true), card("hob", "furre-sirtar", 600)], uppers: "lift" },
    ],
  },
  {
    id: "rresht-vogel-gri",
    shape: "row",
    name: "Rresht i vogël · Gri me beton",
    detail: "Nga 2.4 m · rafte të hapura lart",
    fronts: "grey",
    worktop: "beton",
    handle: "bar",
    looks: ["light"],
    runs: [
      { side: "main", modules: [card("fridge", "frigorifer-inkaso", 600), card("hob", "furre-sirtar", 600), card("door", "sirtar-dere", 400, true), mod("sink", 600), mod("dishwasher", undefined, true)], uppers: "shelves" },
    ],
  },
  {
    id: "rresht-kolona-antracit",
    shape: "row",
    name: "Rresht me kolona · E gjitha antracit",
    detail: "Furrë e ngritur · pllakë gatimi mbi sirtarë",
    fronts: "anthracite",
    worktop: "anthracite",
    handle: "none",
    looks: ["dark"],
    runs: [
      { side: "main", modules: [card("fridge", "frigorifer-inkaso", 600), mod("sink", 800), mod("dishwasher"), card("hob", "pllake-sirtare", 800), card("drawer", "sirtare-2", 800), card("oven", "kolone-furre-mikrovale", 600)], uppers: "lift" },
    ],
  },
  {
    id: "rresht-arra",
    shape: "row",
    name: "Rresht · Arra me gur të çelët",
    detail: "Kolonë ushqimesh · nxjerrëse për shishe",
    fronts: "walnut",
    worktop: "marvel",
    handle: "none",
    looks: ["wood"],
    runs: [
      { side: "main", modules: [card("tall", "ushqime-1", 450, true), card("fridge", "frigorifer-inkaso", 600), card("drawer", "sirtare-1-2", 600), mod("sink", 800), mod("dishwasher", undefined, true), card("hob", "furre-sirtar", 600), card("drawer", "nxjerrese-shishe", 300, true)], uppers: "doors" },
    ],
  },
  {
    id: "rresht-dy-ngjyra",
    shape: "row",
    name: "Rresht · Antracit poshtë, e bardhë lart",
    detail: "Mbeturina te lavamani · shumë sirtarë",
    fronts: "anthracite",
    worktop: "fossil",
    handle: "steel",
    looks: ["two", "dark"],
    accent: { fronts: "white", on: "upper" },
    runs: [
      { side: "main", modules: [card("fridge", "frigorifer-inkaso", 600), card("drawer", "nxjerrese-mbeturina", 450, true), mod("sink", 800), mod("dishwasher", undefined, true), card("drawer", "sirtare-3", 600), card("hob", "pllake-sirtare", 800), card("drawer", "sirtare-3", 600, true)], uppers: "doors" },
    ],
  },
];
