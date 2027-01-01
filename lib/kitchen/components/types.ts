import type { CabinetConfig, CabinetSection, CabinetTypeId } from "@/engines/cabinet";

export type ComponentGroup = "base" | "wall" | "tall" | "corner";

/** Where it hangs when not in the ordinary upper row: on top of that row, or deep over a fridge. */
export type HighRow = "second" | "over";

/** One card of "Shto": a kind of cabinet in several widths. Lengths are millimetres. */
export type KitchenComponent = {
  id: string;
  name: string;
  group: ComponentGroup;
  type: (widthMm: number) => CabinetTypeId;
  widths: readonly number[];
  /** Heights other than the one of the base row or the full height; the first one is the default. */
  heights?: readonly number[];
  /** Carcass depth, without the front, when it is not the one of the row. */
  depthMm?: number;
  base?: CabinetConfig["base"];
  sections: (widthMm: number, heightMm: number) => CabinetSection[];
  row?: HighRow;
  /** What it is for the row, when its engine type says something else. */
  kind?: "drawer" | "cooktop";
  /** Appliances that come with it, when its engine type brings others. */
  appliances?: readonly string[];
  /** What a bought product decides, or what is simplified. */
  note?: string;
  /** Picture of a workshop preset; the others are drawn from their parts. */
  picture?: string;
};
