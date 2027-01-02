// User-facing strings of "E · Punëtoria" and "Si ta bësh" 1-3 (docs/design).

import type { CuttingListRow, HardwareLine } from "@/engines/manufacturing";
import type { EdgePosition } from "@/engines/cabinet";
import { itemName } from "@/features/manufacturing/engine-text";
import { TERMS } from "@/lib/i18n/terms";
import { KITCHEN_WORDS } from "@/lib/kitchen/labels";

export const BOARD_LABELS = {
  title: "Punëtoria",
  hint: "Çdo kartë është një porosi. Kliko \"Kalo te hapi tjetër\" kur të mbarojë një fazë.",
  filter: "Filtri",
  all: "Të gjitha",
  mine: "Vetëm të miat",
  list: "Lista e porosive",
  board: "← Tabela e punëtorisë",
  next: "Kalo te hapi tjetër →",
  finishTitle: "Ta përfundoj porosinë?",
  finishText: (order: string) => `${order}: porosia mbyllet dhe del nga tabela. Ky hap nuk kthehet mbrapsht.`,
  finish: "Përfundo porosinë",
  cancel: "Anulo",
  failed: "Hapi nuk u ndryshua. Hap porosinë dhe kontrollo lejet, detyrat dhe kontrollin para prodhimit.",
  isNew: "e re",
  today: "sot",
  due: (date: string) => `afati ${date}`,
  installation: (date: string) => `montim ${date}`,
  todayAt: (time: string) => `sot ${time}`,
  noDate: "pa afat",
  late: "vonesë",
  stage: (label: string, percent: number) => `${label} · ${percent}%`,
  empty: "Asnjë porosi",
} as const;

const HARDWARE_NAMES: Record<HardwareLine["category"], string> = {
  hinge: "Mentesha",
  runner: "Shina",
  handle: "Doreza",
  legs: "Këmbë",
  lift: "Mekanizëm ngritës",
  pullout: "Mekanizëm nxjerrës",
  connector: "Lidhëse",
  screw: "Vida",
  shelf_support: "Mbajtëse raftesh",
  other: "Hekurishte të tjera",
};

/** The product's name; without a known product the engine only has an English or technical name, so the kind is shown. */
export const hardwareName = (line: Pick<HardwareLine, "category" | "hardwareId" | "name">) =>
  line.hardwareId && line.name !== line.hardwareId && !line.name.endsWith("(not selected)") ? line.name : HARDWARE_NAMES[line.category];

type CabinetGroup = "base" | "wall" | "tall";
const KINDS = KITCHEN_WORDS.kinds;
const CABINET_NAMES: Record<string, Partial<Record<CabinetGroup, string>>> = {
  [KINDS.door]: { base: "Kutia poshtë me derë", wall: "Kutia lart me derë" },
  [KINDS.drawer]: { base: "Kutia me sirtarë" },
  [KINDS.open]: { base: "Kutia poshtë me rafte", wall: "Kutia lart me rafte" },
  [KINDS.corner]: { base: "Kutia e këndit", wall: "Kutia lart e këndit" },
  [KINDS.sink]: { base: "Kutia e lavamanit" },
  [KINDS.hob]: { base: "Kutia e sobës" },
  [KINDS.upper]: { wall: "Kutia lart" },
  [KINDS.fridge]: { tall: "Kolona e frigoriferit" },
  [KINDS.oven]: { tall: "Kolona e furrës" },
};

/** "Dyer 40" → "Kutia poshtë me derë 40"; names typed by the user stay. */
export function cabinetName(name: string, group: CabinetGroup): string {
  const [, kind, width] = /^(.+?)( \d+)?$/.exec(name) ?? [];
  const long = kind && CABINET_NAMES[kind]?.[group];
  return long ? `${long}${width ?? ""}` : name;
}

export const PART_NAMES: Record<Exclude<CuttingListRow["partType"], "leg" | "handle">, string> = {
  side_left: "Anësore majtas",
  side_right: "Anësore djathtas",
  bottom: "Fundi",
  top: "Tavani",
  rail_front: "Shina sipër, para",
  rail_back: "Shina sipër, prapa",
  divider: "Ndarëse e shtrirë",
  partition: "Ndarëse në këmbë",
  shelf: "Rafti",
  back: "Shpina",
  door: "Dera",
  flap: "Dera ngritëse",
  blind_panel: "Paneli i verbër",
  drawer_front: "Fronti i sirtarit",
  drawer_side: "Anësore sirtari",
  drawer_box_front: "Para e kutisë së sirtarit",
  drawer_box_back: "Prapa e kutisë së sirtarit",
  drawer_bottom: "Fundi i sirtarit",
  plinth: TERMS.plinth,
  filler: "Mbushësi",
  filler_batten: "Listelë mbajtëse",
  end_panel: "Paneli anësor",
  dishwasher_front: "Fronti i pjatalarëses",
  floating_shelf: "Dërrasë e raftit të varur",
  countertop: TERMS.countertop,
};

const POSITIONS: Record<EdgePosition, string> = { front: "para", back: "prapa", left: "majtas", right: "djathtas", top: "sipër", bottom: "poshtë" };

/** "1 anë (para) · 1 mm", "4 anë · 2 mm", "—". */
export function edgeText(edges: { position: EdgePosition; thicknessMm: number }[]): string {
  if (!edges.length) return "—";
  const where = edges.length === 4 ? "" : ` (${edges.map((e) => POSITIONS[e.position]).join(", ")})`;
  return `${edges.length} anë${where} · ${[...new Set(edges.map((e) => e.thicknessMm))].join(" / ")} mm`;
}

/** A thickness in the material's name is replaced by the real one, so it is never written twice. */
export const materialText = (name: string | null, thickness: number) =>
  name ? `${itemName(name).replace(/\s*\b\d+(?:[.,]\d+)?\s*mm\b/, "").trim()} ${thickness} mm` : "Pa material";

export const HOWTO_LABELS = {
  pageTitle: "Si ta bësh",
  back: (number: string, project: string) => `← Porosia ${number} · ${project}`,
  title: (code: string, name: string) => `${code} · ${name}`,
  dims: (w: number, h: number, d: number) => `${w} × ${h} × ${d} mm`,
  carcass: (material: string) => `korpusi ${material}`,
  front: (material: string) => `fronti ${material}`,
  pieces: (n: number) => `${n} pjesë`,
  position: (n: number, total: number) => `Komponenti ${n} nga ${total}`,
  steps: { pjeset: "Pjesët dhe masat", prerja: "Prerja", montimi: "Montimi" },
  components: "Komponentët e porosisë",
  componentsHint: "Zgjidh një komponent. Pjesët, prerja dhe montimi dalin vetë nga dizajni i miratuar.",
  status: { done: "Gati", now: "Në punë", todo: "Pa filluar" },
  noSnapshot: "Të dhënat e prodhimit nuk janë të qasshme për ty.",
  noComponents: "Kjo porosi nuk ka komponentë.",
  designChanged: "Dizajni i kësaj kutie ndryshoi pas porosisë. Masat janë ato të porosisë; vizatimi nuk shfaqet që të mos ngatërrojë.",
  noDrawing: "Vizatimi nuk është i disponueshëm.",
  loadingDrawing: "Vizatimi po përgatitet…",
} as const;

export const PARTS_LABELS = {
  drawing: "Pjesët e kutisë",
  fillerDrawing: "Pjesët e mbushësit",
  panelDrawing: "Paneli",
  shelfDrawing: "Rafti i varur",
  drawingHint: "numrat = rreshtat në tabelë",
  drawingAlt: (code: string, n: number) => `Kutia ${code} e shpërbërë në ${n} pjesë, me numra`,
  hardware: TERMS.hardware,
  noHardware: "Nuk ka hekurishte për këtë komponent.",
  cutList: "Lista e prerjes",
  cutListHint: "masat në mm · gjatësi × gjerësi × trashësi",
  columns: { nr: "Nr", part: "Pjesa", size: "Masat", material: "Materiali", grain: "Fija", edges: "Kantimi", quantity: "Copë" },
  grain: { locked: "për së gjati", free: "—" },
  banding: "Kantimi për këtë kuti",
  bandingName: (name: string | null, thickness: number) => materialText(name ?? "Kant", thickness),
  meters: (m: number) => `${(Math.round(m * 10) / 10).toFixed(1)} m`,
  noBanding: "Pa kantim.",
  groove: (width: number, depth: number, setback: number, top: boolean) =>
    `Kanali i shpinës: ${width} mm i gjerë, ${depth} mm i thellë, ${setback} mm nga buza prapa (anësoret${top ? ", fundi dhe tavani" : " dhe fundi"}).`,
  printLabels: "Printo etiketat e pjesëve",
  next: "Vazhdo te prerja →",
} as const;

export const CUT_LABELS = {
  plan: "Plani i pllakave për gjithë porosinë",
  planHint: "Pjesët e të gjithë komponentëve priten bashkë, që të mbetet sa më pak material.",
  computing: "Plani po llogaritet…",
  failed: "Plani nuk u llogarit. Rifresko faqen.",
  empty: "Nuk ka pjesë për prerje.",
  sheet: (nr: number) => `Pllaka ${nr}`,
  partsOf: (n: number, code: string) => (n ? `${n} pjesë të ${code}` : `pa pjesë të ${code}`),
  sheetLine: (nr: number, length: number, width: number, material: string) => `Pllaka ${nr} · ${length} × ${width} mm · ${material}`,
  usage: (percent: number, kerf: number, trim: number) => `Shfrytëzimi ${Math.round(percent)}% · sharra ${kerf} mm · buzët ${trim} mm`,
  zoom: "Zmadho pllakën",
  close: "Mbyll",
  standardSize: (length: number, width: number) => `Madhësia e pllakës nuk është në katalog: plani përdor pllakën standarde ${length} × ${width} mm.`,
  svg: (nr: number) => `Plani i prerjes së pllakës ${nr} me pjesët e vendosura`,
  legend: { own: (code: string) => `${code} · ky komponent`, others: "Komponentë të tjerë të porosisë", edge: "Buza me kantim", waste: "Mbetje" },
  order: (nr: number) => `Radha e prerjeve · pllaka ${nr}`,
  orderHint: "Fillimisht prit rripat në gjatësi, pastaj çdo rrip në copa.",
  orderHintCross: "Fillimisht prit pllakën tërthor, pastaj çdo copë në pjesë.",
  strip: { rip: (nr: number, size: number) => `${nr}. Rrip ${size} mm`, cross: (nr: number, size: number) => `${nr}. Copë tërthore ${size} mm` },
  now: "Tani",
  cutTo: (list: string) => `Prit: ${list}.`,
  split: (panel: string, list: string) => `Pastaj ndaj ${panel}: ${list}.`,
  offcut: "mbetje",
  shorten: (list: string) => `Pastaj shkurto ${list}.`,
  shortenTo: (label: string, size: number) => `${label} në ${size}`,
  totals: "Gjithsej për porosinë",
  sheets: (n: number) => `${n} ${n === 1 ? "pllakë" : "pllaka"}`,
  waste: "Mbetja",
  wasteValue: (area: number, percent: number) => `${area.toFixed(2)} m² · ${percent}%`,
  worktops: "Banakët porositen me masë dhe nuk janë në plan.",
  unplaced: (list: string) => `Nuk zënë vend në pllakë: ${list}.`,
  labelNotice: (code: string) => `Ngjit etiketën me numër te çdo pjesë menjëherë pas prerjes. Pjesët e ${code} kanë ngjyrë në plan.`,
  print: "Printo planin",
  next: "Vazhdo te montimi →",
} as const;

export const ASSEMBLY_LABELS = {
  summary: (steps: number, minutes: number) => `${steps} hapa · rreth ${minutes} min`,
  step: (n: number, total: number, title: string) => `Hapi ${n} nga ${total} · ${title}`,
  stepShort: (n: number) => `Hapi ${n}`,
  done: "U krye",
  now: "Tani",
  colored: "pjesa e re ka ngjyrë",
  needs: (list: string) => `Të duhen: ${list}`,
  noScrews: "asnjë vidë",
  tool: (name: string) => `Vegla: ${name}`,
  previous: (n: number) => `← Hapi ${n}`,
  next: (n: number) => `U krye · Hapi ${n} →`,
  finish: "U krye · Komponenti gati",
  nextComponent: (code: string) => `Vazhdo te ${code} →`,
  worktop: "Banaku vendoset te klienti pasi kutitë poshtë të jenë niveluar. Nuk ka hapa montimi në punëtori.",
} as const;

export const PRINT_LABELS = {
  labels: "Etiketat e pjesëve",
  plan: "Plani i pllakave",
  print: "Printo",
  order: (number: string, project: string) => `Porosia ${number} · ${project}`,
  edges: (text: string) => `Kantimi: ${text}`,
  copy: (n: number, total: number) => (total > 1 ? ` (${n}/${total})` : ""),
} as const;
