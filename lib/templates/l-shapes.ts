import { card, mod } from "./modules";
import type { KitchenTemplate } from "./types";

export const L_SHAPES: readonly KitchenTemplate[] = [
  {
    id: "l-vogel-bardhe",
    shape: "l",
    name: "L e vogël · E bardhë pa doreza",
    detail: "Nga 2.4 × 2.4 m · dyer ngritëse",
    fronts: "white",
    worktop: "marvel",
    handle: "none",
    looks: ["light"],
    runs: [
      { side: "main", modules: [mod("corner"), mod("sink", 600), card("drawer", "sirtare-4", 300, true)], uppers: "lift" },
      { side: "left", modules: [card("fridge", "frigorifer-inkaso", 600), card("hob", "furre-sirtar", 600), card("drawer", "sirtare-4", 300, true)], uppers: "lift" },
    ],
  },
  {
    id: "l-vogel-gjelber-lis",
    shape: "l",
    name: "L e vogël · Gjelbër me lis",
    detail: "Nga 2.4 × 2.4 m · rafte të hapura",
    fronts: "sage",
    worktop: "oak",
    handle: "bar",
    looks: ["color", "wood"],
    runs: [
      { side: "main", modules: [mod("corner"), card("hob", "furre-sirtar", 600), card("drawer", "sirtare-1-2", 400, true)], uppers: "shelves" },
      { side: "left", modules: [card("fridge", "frigorifer-inkaso", 600), mod("sink", 800), mod("dishwasher", undefined, true)], uppers: false },
    ],
  },
  {
    id: "l-kolona-antracit",
    shape: "l",
    name: "Forma L me kolona · E gjitha antracit",
    detail: "Furrë e ngritur · pllakë gatimi mbi sirtarë",
    fronts: "anthracite",
    worktop: "anthracite",
    handle: "none",
    looks: ["dark"],
    runs: [
      { side: "main", modules: [mod("corner"), mod("sink", 800), mod("dishwasher"), card("hob", "pllake-sirtare", 800)], uppers: "lift" },
      { side: "left", modules: [card("fridge", "frigorifer-inkaso", 600), card("tall", "ushqime-1", 450), card("oven", "kolone-furre-mikrovale", 600), card("drawer", "sirtare-2", 800)], uppers: false },
    ],
  },
  {
    id: "l-gri-beton",
    shape: "l",
    name: "Forma L · Gri me beton",
    detail: "Rafte në vend të kutive lart · kolonë ushqimesh",
    fronts: "grey",
    worktop: "beton",
    handle: "bar",
    looks: ["light"],
    runs: [
      { side: "main", modules: [mod("corner"), card("drawer", "nxjerrese-mbeturina", 450, true), mod("sink", 800), mod("dishwasher")], uppers: "shelves" },
      { side: "left", modules: [card("fridge", "frigorifer-inkaso", 600), card("tall", "ushqime-1", 600, true), card("drawer", "sirtare-3", 600, true), card("hob", "furre-sirtar", 600)], uppers: false },
    ],
  },
  {
    id: "l-dy-ngjyra",
    shape: "l",
    name: "Forma L · Antracit poshtë, lis lart",
    detail: "Pllakë gatimi mbi sirtarë · kuti lart në të dy muret",
    fronts: "anthracite",
    worktop: "fossil",
    handle: "none",
    looks: ["two", "dark", "wood"],
    accent: { fronts: "oak", on: "upper" },
    runs: [
      { side: "main", modules: [mod("corner"), card("drawer", "sirtare-3", 600, true), mod("sink", 800), mod("dishwasher")], uppers: "doors" },
      { side: "left", modules: [card("fridge", "frigorifer-inkaso", 600), card("drawer", "sirtare-2", 600, true), card("hob", "pllake-sirtare", 800), card("drawer", "nxjerrese-shishe", 300, true)], uppers: "doors" },
    ],
  },
];
