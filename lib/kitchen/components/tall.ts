import { section, type CabinetSection } from "@/engines/cabinet";

import type { KitchenComponent } from "./types";

const doors = (doorCount: number, shelfCount: number, height: number | null = null, appliance: CabinetSection["appliance"] = null) => section({ front: "doors", doorCount, shelfCount, height, appliance });
const niche = (height: number | null) => section({ front: "niche", height, appliance: "oven" });
const drawers = (drawerCount: number, height: number | null = null) => section({ front: "drawers", drawerCount, height });
const open = (shelfCount: number, height: number | null = null, appliance: CabinetSection["appliance"] = null) => section({ front: "open", shelfCount, height, appliance });
const n = (w: number) => (w > 600 ? 2 : 1);
const NONE = { type: "none", height: 0 } as const;
const OVEN = "Hapësirat (furrë 59,5 cm) kontrollohen me pajisjen.";

export const TALL_COMPONENTS: readonly KitchenComponent[] = [
  { id: "ushqime-1", name: "Kolonë ushqimesh, një derë", group: "tall", type: () => "tall_storage", widths: [400, 450, 600], sections: () => [doors(1, 5)] },
  { id: "ushqime-2", name: "Kolonë ushqimesh, dy dyer", group: "tall", type: () => "tall_storage", widths: [800, 900, 1000], sections: () => [doors(2, 5)] },
  { id: "frigorifer-inkaso", name: "Frigorifer inkaso", group: "tall", type: () => "tall_fridge", widths: [600], sections: () => [doors(1, 0, 1780, "fridge"), doors(1, 0)], note: "Hapësira 178 cm; kontrollo me frigoriferin." },
  { id: "frigorifer-lire", name: "Hapësirë për frigorifer të lirë", group: "tall", type: () => "tall_fridge", widths: [650, 750, 950], base: NONE, sections: () => [open(0, 1850, "fridge"), doors(2, 0)], note: "Masa e brendshme është 3,6 cm më e ngushtë; kontrollo ajrosjen me frigoriferin." },
  { id: "kolone-furre", name: "Furrë", group: "tall", type: () => "tall_oven", widths: [600], sections: () => [doors(1, 1, 750), niche(595), doors(1, 2)], note: OVEN },
  { id: "kolone-furre-mikrovale", name: "Furrë + mikrovalë", group: "tall", type: () => "tall_oven", widths: [600], sections: () => [doors(1, 1, 750), niche(595), niche(380), doors(1, 1)], note: OVEN },
  { id: "kolone-furre-kafe", name: "Furrë + makinë kafeje", group: "tall", type: () => "tall_oven", widths: [600], sections: (_, h) => [doors(1, 1, 750), niche(595), niche(450), doors(1, h < 2250 ? 0 : 1)], note: OVEN },
  { id: "kolone-furre-sirtare", name: "Furrë me sirtarë poshtë", group: "tall", type: () => "tall_oven", widths: [600], sections: () => [drawers(3, 750), niche(595), doors(1, 2)], note: OVEN },
  { id: "kolone-sirtare-dyer", name: "Sirtarë poshtë, dyer lart", group: "tall", type: () => "tall_storage", widths: [450, 600, 900], sections: (w) => [drawers(3, 750), doors(n(w), 3)] },
  { id: "kolone-raft", name: "Rafte të hapura", group: "tall", type: () => "tall_storage", widths: [300, 450, 600, 900], sections: () => [open(5)] },
  { id: "fshesa", name: "Për fshesa", group: "tall", type: () => "tall_storage", widths: [400, 450], sections: () => [doors(1, 0, 1600), doors(1, 1)] },
  { id: "lavatrice", name: "Për lavatriçe", group: "tall", type: () => "tall_storage", widths: [650], base: NONE, sections: () => [open(0, 880), doors(2, 3)], note: "Masa e brendshme 61,4 cm; kontrollo me lavatriçen." },
  { id: "kolone-ulet-furre", name: "Kolonë e ulët me furrë", group: "tall", type: () => "tall_oven", widths: [600], heights: [1500], sections: () => [drawers(3), niche(595)], note: OVEN },
  { id: "kolone-ulet-dyer", name: "Kolonë e ulët me dyer", group: "tall", type: () => "tall_storage", widths: [600], heights: [1500], sections: () => [doors(1, 3)] },
];
