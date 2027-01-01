import { mod } from "./modules";
import type { KitchenTemplate } from "./types";

export const L_WALNUT_WHITE: KitchenTemplate = {
  id: "l-arra-bardhe",
  shape: "l",
  name: "Forma L · Arra dhe e bardhë",
  detail: "Kënd, sirtarë dhe frigorifer · banak Marvel",
  fronts: "walnut",
  worktop: "marvel",
  handle: "none",
  looks: ["wood"],
  runs: [
    { side: "main", modules: [mod("corner"), mod("drawer", 600, true), mod("sink"), mod("dishwasher")], uppers: "doors" },
    { side: "left", modules: [mod("fridge"), mod("door", 300, true), mod("hob"), mod("drawer", 300, true)], uppers: "doors" },
  ],
};
