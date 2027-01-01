import { mod } from "./modules";
import type { KitchenTemplate } from "./types";

export const ISLAND_SAGE: KitchenTemplate = {
  id: "ishull-gjelber",
  shape: "island",
  name: "Me ishull · Gjelbër ulliri",
  detail: "Ishull me sobë · 2 kolona",
  fronts: "sage",
  worktop: "beton",
  handle: "bar",
  looks: ["color"],
  runs: [
    { side: "main", modules: [mod("fridge"), mod("door", 600, true), mod("sink"), mod("dishwasher", undefined, true), mod("drawer", 600, true), mod("oven")], uppers: "doors" },
    { side: "island", modules: [mod("drawer", 600, true), mod("cooktop"), mod("drawer", 600)], uppers: false },
  ],
};
