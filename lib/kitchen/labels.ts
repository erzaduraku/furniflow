/** Every Albanian string of the kitchen flow (logic messages and screens). Walls are passed as their letter. */

const m2 = (mm: number) => (mm / 1000).toFixed(2);

export const KITCHEN_WORDS = {
  kinds: {
    corner: "Kënd",
    sink: "Lavaman",
    dishwasher: "Pjatalarëse",
    hob: "Sobë",
    cooktop: "Sobë",
    drawer: "Sirtarë",
    door: "Dyer",
    open: "Raft",
    fridge: "Frigorifer",
    oven: "Kolonë furre",
    tall: "Kolonë",
    upper: "Lart",
  },
  worktop: (n: number) => `Banaku ${n}`,
} as const;

type FillerName = { wall: string; upper: boolean; place: "wall" | "corner" | "between"; widthMm: number };

const FILLER_PLACES = { wall: "", corner: "në qoshe ", between: "mes kutive " } as const;

export const FILLER_LABELS = {
  /** "Mbushës te muri A · 55 mm" (width on the saw list). */
  name: ({ wall, upper, place, widthMm }: FillerName) => `Mbushës ${upper ? "lart " : ""}${FILLER_PLACES[place]}te muri ${wall} · ${widthMm} mm`,
  gap: (mm: number, wall: string, corner: boolean) => `Mbeten ${mm} mm bosh ${corner ? "në qoshe te muri" : "pranë murit"} ${wall}.`,
  small: "Fugë e vogël: zhvendos kutitë ose mbuloje me profil.",
  wide: "Më mirë një kuti 15/20 cm ose raft.",
  addFiller: "Shto mbushës",
  addCabinet: "Shto kuti",
  warning: "KUJDES",
  heading: "Mbushësi i zgjedhur",
  width: "Gjerësia (mm)",
  scribe: (cutMm: number, scribeMm: number) => `Në prerje ${cutMm} mm: ${scribeMm} mm më shumë, priten sipas murit.`,
  side: "Ana",
  sides: { left: "Majtas", right: "Djathtas", between: "Mes kutive" },
  kind: "Lloji",
  kinds: { wall: "Mbushës te muri", corner: "Mbushës në qoshe", between: "Mbushës mes kutive" },
  follows: "Lartësia dhe materiali merren nga fronti i kutisë ngjitur.",
  remove: "Fshi",
  refit: "Përshtate mbushësin",
  noRoom: "Nuk ka vend për këtë ndryshim.",
  upgraded: (n: number) => (n === 1 ? "Hapësira bosh u bë mbushës. Kthehet me Zhbëj." : `${n} hapësira bosh u bënë mbushës. Kthehen me Zhbëj.`),
} as const;

export const PANEL_LABELS = {
  /** "Panel anësor lart majtas te muri A" */
  endName: ({ wall, upper, side }: { wall: string | null; upper: boolean; side: "left" | "right" | "front" }) => `Panel anësor ${upper ? "lart " : ""}${side === "left" ? "majtas" : "djathtas"} ${wall ? `te muri ${wall}` : "te ishulli"}`,
  frontName: (wall: string | null) => `Fronti i pjatalarëses ${wall ? `te muri ${wall}` : "te ishulli"}`,
  heading: "Paneli i zgjedhur",
  title: "Panel anësor",
  front: "Front si kutitë",
  sides: { left: "Majtas", right: "Djathtas" },
  follows: "Masat dhe materiali merren nga kutia ngjitur.",
} as const;

export const FIT_LABELS = {
  hobOnIsland: "Nuk hyn: soba e kësaj kuzhine qëndron në ishull.",
  pinsApart: "Nuk hyn: kjo kuzhinë nuk arrin te të gjitha muret që zgjodhe.",
  widthTitle: (name: string, from: number, to: number) => `${name}: ${to / 10} cm (ishte ${from / 10})`,
  widthReason: (wall: string) => `që kuzhina të mbushë murin ${wall} deri në cep.`,
  revertLost: "e kishe kthyer, por me lavamanin në këtë vend nuk hyn më.",
  besideReason: "gjerësia ndryshoi kur ktheve një ndryshim ngjitur.",
  addedTitle: (name: string) => `U shtua: ${name}`,
  addedReason: (wall: string) => `muri ${wall} është më i gjatë se shablloni.`,
  droppedTitle: (name: string) => `U hoq: ${name}`,
  droppedReason: (wall: string) => `muri ${wall} nuk ka vend për të.`,
  fillerTitle: (mm: number, wall: string, corner: boolean, upper: boolean) => `U shtua mbushës ${mm} mm ${upper ? "lart " : ""}${corner ? "në qoshe " : ""}te muri ${wall}`,
  fillerReason: "që dyert të hapen lirshëm pranë murit.",
  cornerReason: "që dyert dhe sirtarët të mos preken në qoshe.",
  sinkWindow: "Lavamani nën dritare",
  sinkMoved: (wall: string) => `Lavamani te uji · muri ${wall}`,
  sinkReason: "aty është uji; pjatalarësja ngjitur me të.",
  sinkReasonAlone: "aty është uji.",
  hobMoved: (wall: string) => `Soba te muri ${wall}`,
  hobReason: "që të ketë banak në të dy anët.",
  fridgeMoved: (wall: string) => `Frigoriferi në fund të murit ${wall}`,
  fridgeReason: "larg sobës dhe pa zënë derën a dritaren.",
  uppersTitle: "Asnjë kuti lart para dritares",
  uppersReason: (removed: number, left: number) => `${removed === 1 ? "u hoq 1 kuti" : `u hoqën ${removed} kuti`}; mbetën ${left} kuti lart.`,
  lowTitle: (mm: number) => `Kutitë poshtë u ulën ${mm} mm`,
  lowReason: "që banaku të hyjë nën dritare.",
  adapted: (from: number, to: number) => `Përshtatet: ${m2(from)} → ${m2(to)} m`,
  adaptedSide: (side: "left" | "right", from: number, to: number) => `Përshtatet: krahu i ${side === "left" ? "majtë" : "djathtë"} ${m2(from)} → ${m2(to)} m`,
  adaptedOther: (count: number) => (count === 1 ? "Përshtatet: 1 ndryshim" : `Përshtatet: ${count} ndryshime`),
  exact: "Hyn pa ndryshime",
  noWall: "Nuk hyn: dhoma nuk ka mure për këtë formë",
  noRoomFor: (wall: string, need: number, have: number) => `Nuk hyn: muri ${wall} kërkon ${m2(need)} m, ka ${m2(have)} m`,
  noCorner: "Nuk hyn: këndi është i zënë nga dera ose dritarja",
  noIsland: (need: number, direction: "width" | "depth") => `Nuk hyn: ishulli kërkon ${m2(need)} m ${direction === "width" ? "gjerësi" : "thellësi"}`,
  noWalkway: (need: number) => `Nuk hyn: duhen ${m2(need)} m mes krahëve`,
  noTall: "Nuk hyn: frigoriferi zë derën ose dritaren",
  noPlace: "Nuk hyn në këtë dhomë",
} as const;

export const ADVICE_LABELS = {
  dishwasherGood: "Pjatalarësja është ngjitur me lavamanin: tubat janë të shkurtër.",
  dishwasherFar: "Pjatalarësja është larg lavamanit. Afroje që tubat të jenë të shkurtër.",
  hobGood: "Soba ka banak pune në të dy anët.",
  hobWall: "Soba është ngjitur me murin. Lër të paktën 300 mm hapësirë pune anash saj.",
  hobTall: "Soba është ngjitur me një kolonë të lartë. Lër të paktën 300 mm banak mes tyre.",
  hobEnd: "Soba është në fund të banakut. Lër të paktën 300 mm hapësirë pune anash saj.",
  fridgeOven: "Frigoriferi është ngjitur me furrën. Lër një kabinet mes tyre.",
  sinkWater: (mm: number) => `Lavamani është ${(mm / 1000).toFixed(1)} m larg ujit. Afroje te lidhja.`,
  doorClear: "Para derës ka më pak se 900 mm hapësirë të lirë.",
  walkway: (mm: number) => `Mes kabineteve ka vetëm ${mm} mm kalim. Duhen të paktën 900 mm.`,
  gap: (mm: number, wall: string) => `Mbetën ${mm} mm bosh te muri ${wall}.`,
  ceiling: "Kabinetet e sipërme mund të shkojnë deri në tavan: më shumë vend për ruajtje.",
  problem: "Një kabinet zë derën, dritaren ose një kabinet tjetër. Zhvendose ose fshije.",
} as const;

const cm = (mm: number) => String(mm / 10).replace(".", ",");

/** Why a change is not possible, and where a dragged cabinet lands. */
export const DIRECT_LABELS = {
  tooNarrow: (mm: number) => `Më e ngushta që bëhet është ${cm(mm)} cm.`,
  tooWide: (mm: number) => `Më e gjera që bëhet është ${cm(mm)} cm.`,
  fixedWidth: (mm: number) => `Ky kabinet bëhet vetëm ${cm(mm)} cm.`,
  onlyWidths: (mm: readonly number[]) => `Bëhet vetëm ${mm.map(cm).join(", ")} cm.`,
  noRoomHere: "Nuk hyn këtu. Provo një gjerësi më të vogël ose një vend tjetër.",
  secondAbove: "Mbi këtë kabinet qëndron rreshti i dytë. Hiqe atë më parë.",
  noSecondRow: "Rreshti i dytë duhet një rresht poshtë tij dhe vend deri në tavan.",
  noWidth: "Nuk ka vend: kabinetet ngjitur nuk ngushtohen më.",
  corner: "Kabineti i këndit qëndron në kënd.",
  rowEnd: "Këtu mbaron rreshti.",
  noPlace: "Nuk hyn aty: vendin e zë dera, dritarja, aspiratori ose këndi.",
  noCopyKind: "Ky kabinet nuk dyfishohet.",
  noCopy: "Nuk ka vend për një kopje.",
  tooLow: (mm: number) => `Duhen të paktën ${cm(mm)} cm mbi banak.`,
  ceiling: "Kabinetet e sipërme prekin tavanin.",
  noHeight: "Në këtë lartësi pengon dritarja ose diçka tjetër në mur.",
  other: "Nuk ka vend për këtë ndryshim.",
  besideUnit: (name: string) => `ngjitur me ${name}`,
  besideWall: "ngjitur me murin",
  cm: (mm: number) => `${cm(mm)} cm`,
  overWorktop: (mm: number) => `${cm(mm)} cm mbi banak`,
} as const;

/** What "Shto" says when something does not fit, or only partly. */
export const LIBRARY_LABELS = {
  noRoom: (name: string) => `S’ka vend të lirë për “${name}”. Provo një gjerësi më të vogël ose liro një mur.`,
  noIsland: "Dhoma s’ka vend për ishull: duhen 90 cm kalim rreth tij.",
  oneIsland: "Kuzhina ka tashmë një ishull. Shtoji kabinetet te ai, ose fshije më parë.",
  needsCabinet: "Pjatalarësja duhet një kabinet në të njëjtin mur. Shto më parë lavamanin.",
  needsHood: "Ky grup duhet një aspirator në mur. Shto më parë furrën ose pllakën e gatimit.",
  needsUppers: "Rreshti i dytë duhet një rresht të sipërm poshtë tij dhe 36 cm deri në tavan.",
  seats: (n: number) => `${n} ulëse`,
  dropped: (names: readonly string[]) => `U la jashtë, s’kishte vend: ${names.join(", ")}.`,
} as const;
