import type { HighRow } from "./types";

/** "Grupe gati": cabinets that go into the kitchen in one step. Widths are the wished ones; a tight wall gets narrower ones. */

export const DISHWASHER_ITEM = "pjatalarese-60";

export type GroupItem = { id: string; widthMm: number; /** Left out first when the wall is too short. */ optional?: true };
export type GroupRow = { level: "base" | "upper" | HighRow; items: readonly GroupItem[]; /** The group is complete without this row. */ optional?: true };
export type GroupKind = "wash" | "cook" | "tall" | "store" | "upper" | "coffee" | "island";

export type KitchenGroup = {
  id: string;
  name: string;
  kind: GroupKind;
  /** The first row finds the place, the others hang above it. */
  rows: readonly GroupRow[];
  /** `hood`: the first row goes to the left of the hood and the second to its right. `island`: free in the room, the second row back to back with the first. */
  place?: "hood" | "island";
  seats?: number;
};

const one = (id: string, cm: number): GroupItem => ({ id, widthMm: cm * 10 });
const maybe = (id: string, cm: number): GroupItem => ({ id, widthMm: cm * 10, optional: true });
const base = (...items: GroupItem[]): GroupRow => ({ level: "base", items });
const upper = (...items: GroupItem[]): GroupRow => ({ level: "upper", items });

const DISH = one(DISHWASHER_ITEM, 60);
const SINK = one("lavaman", 80);
const OVEN = one("furre-sirtar", 60);
const TOWER = one("kolone-furre-mikrovale", 60);
const FRIDGE = one("frigorifer-inkaso", 60);

export const KITCHEN_GROUPS: readonly KitchenGroup[] = [
  { id: "larje-e-plote", name: "Mbeturina, lavaman, pjatalarëse", kind: "wash", rows: [base(one("nxjerrese-mbeturina", 45), SINK, DISH)] },
  { id: "larje", name: "Lavaman, pjatalarëse", kind: "wash", rows: [base(SINK, DISH)] },
  { id: "larje-sirtare", name: "Lavaman, pjatalarëse, sirtarë", kind: "wash", rows: [base(SINK, DISH, one("sirtare-3", 60))] },
  { id: "gatim-furre", name: "Furrë me pllakë, sirtarë në të dy anët", kind: "cook", rows: [base(one("sirtare-1-2", 60), OVEN, one("sirtare-1-2", 60))] },
  { id: "gatim-80", name: "Pllakë mbi sirtarë, sirtarë anash", kind: "cook", rows: [base(one("sirtare-3", 50), one("pllake-sirtare", 80), one("sirtare-3", 50))] },
  { id: "gatim-shishe", name: "Shishe, furrë me pllakë, sirtarë", kind: "cook", rows: [base(one("nxjerrese-shishe", 30), OVEN, one("sirtare-1-2", 80))] },
  { id: "lart-frigorifer-furre", name: "Frigorifer, kolonë furre", kind: "tall", rows: [base(FRIDGE, TOWER)] },
  { id: "lart-frigorifer-furre-ushqime", name: "Frigorifer, kolonë furre, ushqime", kind: "tall", rows: [base(FRIDGE, TOWER, maybe("ushqime-1", 60))] },
  { id: "lart-ushqime-frigorifer", name: "Dy kolona ushqimesh, frigorifer", kind: "tall", rows: [base(one("ushqime-1", 60), maybe("ushqime-1", 60), FRIDGE)] },
  { id: "kolone-ulet", name: "Kolonë e ulët me furrë, kolonë me dyer", kind: "tall", rows: [base(one("kolone-ulet-furre", 60), one("kolone-ulet-dyer", 60))] },
  { id: "tre-sirtare", name: "Tre kabinete me sirtarë", kind: "store", rows: [base(one("sirtare-3", 80), one("sirtare-3", 80), one("sirtare-3", 80))] },
  { id: "ushqime-rafte", name: "Kolonë ushqimesh, rafte të hapura", kind: "store", rows: [base(one("ushqime-2", 90), one("kolone-raft", 60))] },
  { id: "rresht-tavan", name: "Rreshti i dytë deri në tavan", kind: "store", rows: [{ level: "second", items: [one("rresht-dyte", 80), maybe("rresht-dyte", 80), maybe("rresht-dyte", 80)] }] },
  { id: "rresht-ngrites", name: "Rresht me dyer ngritëse", kind: "upper", rows: [upper(one("lart-ngritese", 80), one("lart-ngritese", 80), maybe("lart-ngritese", 80))] },
  { id: "dyer-raft-mes", name: "Dyer me raft të hapur në mes", kind: "upper", rows: [upper(one("lart-2-dyer", 80), one("lart-raft", 45), one("lart-2-dyer", 80))] },
  { id: "dyer-aspirator", name: "Dyer në dy anët e aspiratorit", kind: "upper", place: "hood", rows: [upper(one("lart-1-dere", 60)), upper(one("lart-1-dere", 60))] },
  { id: "kafe-poshte", name: "Sirtarë me raft të hapur sipër", kind: "coffee", rows: [base(one("sirtare-1-2", 90)), upper(one("lart-raft", 90))] },
  { id: "kafe-kolone", name: "Kolonë kafeje, sirtarë", kind: "coffee", rows: [base(one("kolone-furre-kafe", 60), one("sirtare-3", 90))] },
  { id: "ishull-gatimi", name: "Ishull me pllakë dhe sirtarë", kind: "island", place: "island", rows: [base(one("sirtare-3", 60), one("pllake-sirtare", 80), one("sirtare-3", 60))] },
  { id: "ishull-ruajtje", name: "Ishull me sirtarë, kabinete të cekëta dhe ulëse", kind: "island", place: "island", seats: 3, rows: [base(one("sirtare-3", 90), maybe("sirtare-3", 90)), base(one("ishull-cekt", 90), maybe("ishull-cekt", 90))] },
];
