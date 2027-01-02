import { section } from "@/engines/cabinet";

import type { KitchenComponent } from "./types";

const doors = (doorCount: number, shelfCount: number) => section({ front: "doors", doorCount, shelfCount });
const drawers = (drawerCount: number, drawerWeights: number[] | null = null, height: number | null = null) => section({ front: "drawers", drawerCount, drawerWeights, height });
const doorsFor = (w: number) => (w > 600 ? 2 : 1);
const DRAWER_WIDTHS = [400, 500, 600, 800, 900, 1000, 1200];

export const BASE_COMPONENTS: readonly KitchenComponent[] = [
  { id: "poshte-1-dere", name: "Një derë", group: "base", type: () => "base_single_door", widths: [300, 400, 450, 500, 600], sections: () => [doors(1, 1)] },
  { id: "poshte-2-dyer", name: "Dy dyer", group: "base", type: () => "base_double_door", widths: [700, 800, 900, 1000, 1200], sections: () => [doors(2, 1)] },
  { id: "sirtare-2", name: "2 sirtarë të mëdhenj", group: "base", type: () => "base_drawer", widths: DRAWER_WIDTHS, sections: () => [drawers(2)] },
  { id: "sirtare-3", name: "3 sirtarë", group: "base", type: () => "base_drawer", widths: DRAWER_WIDTHS, sections: () => [drawers(3)] },
  { id: "sirtare-1-2", name: "1 sirtar i vogël + 2 të mëdhenj", group: "base", type: () => "base_drawer", widths: DRAWER_WIDTHS, sections: () => [drawers(3, [2, 2, 1])] },
  { id: "sirtare-4", name: "4 sirtarë", group: "base", type: () => "base_drawer", widths: [300, 400, 500, 600], sections: () => [drawers(4)] },
  { id: "sirtar-dere", name: "Sirtar lart, derë poshtë", group: "base", type: (w) => (w > 600 ? "base_double_door" : "base_single_door"), widths: [400, 500, 600, 800, 900], sections: (w) => [doors(doorsFor(w), 1), drawers(1, null, 140)] },
  { id: "lavaman", name: "Lavaman", group: "base", type: () => "base_sink", widths: [600, 800, 900, 1000], sections: (w) => [section({ front: "doors", doorCount: doorsFor(w), appliance: "sink" })], note: "Prerja për gypa bëhet sipas lavamanit." },
  { id: "pllake-sirtare", name: "Pllakë gatimi mbi sirtarë", group: "base", type: () => "base_drawer", widths: [600, 800, 900], kind: "cooktop", appliances: ["pllake-gatimi-60", "aspirator-60"], sections: () => [drawers(3, [2, 2, 1])], note: "Thellësia e pllakës cakton hapësirën mbi sirtarin e parë." },
  { id: "furre", name: "Furrë", group: "base", type: () => "base_oven", widths: [600], sections: () => [section({ front: "niche", appliance: "oven" })], note: "Hapësira caktohet nga furra; nën të mbetet vend i hapur." },
  { id: "furre-sirtar", name: "Furrë me sirtar poshtë", group: "base", type: () => "base_oven", widths: [600], sections: () => [drawers(1), section({ front: "niche", height: 595, appliance: "oven" })], note: "Sirtari merr hapësirën që mbetet nën furrë." },
  { id: "mikrovale-sirtar", name: "Mikrovalë me sirtar", group: "base", kind: "drawer", appliances: ["mikrovale-60"], type: () => "base_oven", widths: [600], sections: () => [drawers(1), section({ front: "niche", height: 380, appliance: "oven" })], note: "Hapësira 38 cm; kontrollo me mikrovalën." },
  { id: "nxjerrese-shishe", name: "Nxjerrëse për shishe dhe erëza", group: "base", type: () => "base_pullout", widths: [200, 300], sections: () => [drawers(1)], note: "Gjerësia dhe shportat varen nga mekanizmi i blerë." },
  { id: "nxjerrese-mbeturina", name: "Nxjerrëse për mbeturina", group: "base", type: () => "base_pullout", widths: [400, 450, 600], sections: () => [drawers(1)], note: "Koshat dhe shinat varen nga mekanizmi i blerë." },
  { id: "raft-poshte", name: "Raft i hapur", group: "base", type: () => "base_open_shelf", widths: [300, 400, 600], sections: () => [section({ front: "open", shelfCount: 1 })] },
  { id: "raft-shishe", name: "Raft për shishe", group: "base", type: () => "base_open_shelf", widths: [150, 300], sections: () => [section({ front: "open", shelfCount: 5 })] },
  { id: "ishull-cekt", name: "Kuti e cekët për ishull", group: "base", type: (w) => (w > 600 ? "base_double_door" : "base_single_door"), widths: [600, 800, 900], depthMm: 312, sections: (w) => [doors(doorsFor(w), 1)], note: "Thellësia 33 cm me frontin." },
];
