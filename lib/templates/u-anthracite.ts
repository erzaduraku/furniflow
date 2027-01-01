import { mod } from "./modules";
import type { KitchenTemplate } from "./types";

export const U_ANTHRACITE: KitchenTemplate = {
  id: "u-antracit",
  shape: "u",
  name: "Forma U · Antracit",
  detail: "Tre krahë, shumë banak · banak Belgian Fossil",
  fronts: "anthracite",
  worktop: "fossil",
  handle: "steel",
  looks: ["dark"],
  runs: [
    { side: "main", modules: [mod("corner"), mod("sink", 600), mod("dishwasher", undefined, true), mod("corner")], uppers: "doors" },
    { side: "left", modules: [mod("fridge"), mod("drawer", 600, true), mod("door", 600, true)], uppers: false },
    { side: "right", modules: [mod("drawer", 400, true), mod("hob"), mod("drawer", 600, true)], uppers: "doors" },
  ],
};
