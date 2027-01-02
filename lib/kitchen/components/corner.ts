import { section } from "@/engines/cabinet";

import type { KitchenComponent } from "./types";
import { ROW_HEIGHTS_MM } from "./wall";

/** The covered part follows the corner rule of the firm, so it is set when the cabinet is placed. */
export const CORNER_COMPONENTS: readonly KitchenComponent[] = [
  { id: "kend-poshte", name: "Kënd i verbër poshtë", group: "corner", type: () => "base_corner", widths: [1000, 1100, 1200], sections: () => [section({ front: "doors", doorCount: 1, shelfCount: 1 })] },
  { id: "kend-l", name: "Kënd L", group: "corner", type: () => "base_l_corner", widths: [900], sections: () => [section({ front: "doors", doorCount: 1, shelfCount: 1 })], note: "Derë e palosshme. Zë 90 cm në të dy muret." },
  { id: "kend-lart", name: "Kënd i verbër lart", group: "corner", type: () => "wall_corner", widths: [600, 650, 800], heights: ROW_HEIGHTS_MM, sections: () => [section({ front: "doors", doorCount: 1, shelfCount: 2 })] },
];
