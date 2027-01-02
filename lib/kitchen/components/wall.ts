import { section } from "@/engines/cabinet";

import type { KitchenComponent } from "./types";

const doors = (doorCount: number, shelfCount: number) => section({ front: "doors", doorCount, shelfCount });
const flaps = (doorCount: number, shelfCount: number) => section({ front: "flap", doorCount, shelfCount });
const open = (shelfCount: number, partitionCount = 0) => section({ front: "open", shelfCount, partitionCount });
const LIFT = "Forca e ngritësit zgjidhet sipas peshës dhe lartësisë së derës.";
const FLOATING = "Dërrasë 36 mm me mbajtëse të fshehura. Muri duhet ta mbajë peshën.";
/** Heights of the upper row; a new cabinet takes the one the row has. */
export const ROW_HEIGHTS_MM: readonly number[] = [720, 900];

export const WALL_COMPONENTS: readonly KitchenComponent[] = [
  { id: "lart-1-dere", name: "Një derë", group: "wall", type: () => "wall_single_door", widths: [300, 400, 450, 500, 600], heights: ROW_HEIGHTS_MM, sections: () => [doors(1, 2)] },
  { id: "lart-2-dyer", name: "Dy dyer", group: "wall", type: () => "wall_double_door", widths: [700, 800, 900, 1000, 1200], heights: ROW_HEIGHTS_MM, sections: () => [doors(2, 2)] },
  { id: "lart-ngritese", name: "Derë ngritëse", group: "wall", type: () => "wall_lift_up", widths: [600, 800, 900, 1000, 1200], heights: ROW_HEIGHTS_MM, sections: () => [flaps(1, 2)], note: LIFT },
  { id: "lart-ngritese-2", name: "Dy dyer ngritëse njëra mbi tjetrën", group: "wall", type: () => "wall_lift_up", widths: [600, 800, 900, 1200], heights: ROW_HEIGHTS_MM, sections: () => [flaps(2, 1)], note: LIFT },
  { id: "lart-raft", name: "Raft i hapur", group: "wall", type: () => "wall_open_shelf", widths: [300, 450, 600, 900, 1200], heights: ROW_HEIGHTS_MM, sections: () => [open(2)] },
  { id: "raft-varur", name: "Raft i varur", group: "wall", type: () => "wall_floating_shelf", widths: [600, 900, 1200], heights: [36], depthMm: 250, sections: () => [open(1)], note: FLOATING },
  { id: "raft-varur-2", name: "Dy rafte të varura", group: "wall", type: () => "wall_floating_shelf", widths: [600, 900, 1200], heights: [400], depthMm: 250, sections: () => [open(2)], note: FLOATING },
  { id: "kulluese", name: "Kulluese enësh", group: "wall", type: (w) => (w > 600 ? "wall_double_door" : "wall_single_door"), widths: [600, 800, 900], heights: ROW_HEIGHTS_MM, sections: (w) => [doors(w > 600 ? 2 : 1, 1)], note: "Kullues i blerë; gjerësia e tij cakton kutinë." },
  { id: "mbi-frigorifer", name: "Mbi frigorifer, e thellë", group: "wall", type: () => "wall_lift_up", widths: [600, 900], heights: [500, 360], depthMm: 580, row: "over", sections: () => [flaps(1, 0)], note: LIFT },
  { id: "rresht-dyte", name: "Rresht i dytë deri në tavan", group: "wall", type: () => "wall_lift_up", widths: [600, 800, 900, 1200], heights: [360], row: "second", sections: () => [flaps(1, 0)], note: LIFT },
  { id: "raft-gjate", name: "Raft i gjatë i ulët", group: "wall", type: () => "wall_open_shelf", widths: [900, 1200, 1500], heights: [250], depthMm: 250, sections: (w) => [open(0, w > 900 ? 1 : 0)] },
  { id: "raft-ereza", name: "Raft i ngushtë për erëza", group: "wall", type: () => "wall_open_shelf", widths: [150, 200, 300], heights: ROW_HEIGHTS_MM, sections: () => [open(4)] },
];
