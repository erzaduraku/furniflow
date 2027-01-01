import { mod } from "./modules";
import type { KitchenTemplate } from "./types";

export const ROW_WHITE: KitchenTemplate = {
  id: "rresht-bardhe",
  shape: "row",
  name: "Në një rresht · E bardhë mat",
  detail: "Të gjitha në një mur · kolonë frigoriferi · banak lisi",
  fronts: "white",
  worktop: "oak",
  handle: "none",
  looks: ["light"],
  runs: [
    {
      side: "main",
      modules: [mod("fridge"), mod("door", 400, true), mod("sink"), mod("dishwasher", undefined, true), mod("drawer", 600), mod("hob"), mod("door", 400, true)],
      uppers: "doors",
    },
  ],
};
