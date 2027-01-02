// User-facing strings of the settings screen ("K · Cilësimet" in docs/design).

import { TERMS } from "@/lib/i18n/terms";
import { LEG_RANGE_MM } from "@/lib/kitchen/leg-limits";

export const SETTINGS_LABELS = {
  title: "Cilësimet",
  subtitle: "Vendosen një herë; çdo projekt i përdor vetë",
  tabsLabel: "Seksionet e cilësimeve",
  tabs: { workshop: "Punëtoria", materials: "Materialet", users: "Përdoruesit", quotation: "Oferta" },
  settingsMissing: "Cilësimet e punëtorisë mungojnë (migrimi nuk është bërë ende).",

  standard: {
    title: "Standardi i punëtorisë",
    summary: (legsMm: number) => `Iverica 18 · lesonit 3 në kanal · lidhëse 10 cm · gola · këmbëza ${String(legsMm / 10).replace(".", ",")} cm`,
    edging: "Kantimi standard",
    edgingOption: (name: string) => `${name.replace(/^kant\s+/i, "")}, buzët e dukshme`,
    noEdging: "Zgjidh kantimin",
    legs: "Lartësia e këmbëve",
    onlyNew: "Vlen për kabinetet e reja. Kabinetet e ruajtura mbeten siç janë.",
    noAutoPrice: "Çmimin e ofertës e shkruan admini për çdo projekt. FurniFlow nuk llogarit çmime.",
    noPriceHint: 'Materialet "pa çmim" nuk llogariten në ofertë derisa t\'u vendosësh çmimin.',
    save: "Ruaj",
    saving: "Po ruhet…",
    saved: "U ruajt.",
    errors: {
      notAllowed: "Vetëm administratori mund ta ndryshojë standardin.",
      legs: `Lartësia e këmbëve është nga ${LEG_RANGE_MM.min} deri në ${LEG_RANGE_MM.max} mm.`,
      edging: "Zgjidh një material kantimi me trashësi.",
      failed: "Standardi nuk u ruajt. Provo përsëri.",
    },
  },

  partsTitle: "Materialet standarde",
  partsHint: "Me këto nis çdo projekt i ri.",
  standardRows: {
    body: TERMS.carcass,
    fronts: TERMS.fronts,
    countertop: TERMS.countertop,
    plinth: TERMS.plinth,
  },
  perRoom: "Zgjidhet në çdo dhomë",
  sameAsBody: `Si ${TERMS.carcass.toLowerCase()}`,
  unknownMaterial: "—",

  spaceTitle: "Hapësira",
  spaceHint: "Plani falas: 500 MB databaza dhe 1 GB skedarë.",
  database: "Databaza",
  files: "Skedarët (foto, renderime)",
  usage: (used: string, limit: string, percent: number) => `${used} nga ${limit} · ${percent} %`,
  spaceWarning: "Afër kufirit të planit falas. Fshi skedarët e vjetër ose kalo në një plan me pagesë.",
  spaceUnavailable: "Madhësia nuk u lexua. Rifresko faqen.",

  creditsTitle: "Modelet 3D",
  credits: {
    before: "Stolat, karriget, tavolinat, llambat, vazot dhe saksitë e dekorit vijnë nga ",
    source: { label: "Amazon Berkeley Objects", url: "https://amazon-berkeley-objects.s3.amazonaws.com/index.html" },
    between: ", autor: Amazon.com, licenca ",
    licence: { label: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
    after: ". Modelet janë ndryshuar: më pak detaje, tekstura më të vogla dhe kordona më të shkurtër.",
  },

  materialsTitle: "Çmimet e materialeve",
  materialsHint: "Pllakat: çmimi për pllakë ose për m². Kantimi: për metër. Hekurishtet: për copë, palë ose set.",

  hardwareTitle: "Hekurishtet",
  hardwareHint: "Mentesha, shina, këmbë dhe doreza për listën e prerjes zgjidhen nga lista e furnitorit.",

  materials: {
    title: "Materialet",
    import: "Importo nga Excel",
    add: "Shto material",
    columns: { name: "Emri", category: "Lloji", size: "Madhësia", thickness: "Trashësia", state: "Gjendja" },
    kinds: { board: "Pllakë", back: "Shpinë", worktop: TERMS.countertop, edging: "Kantim", profile: "Profil", other: "Tjetër" },
    length: "Gjatësia e pllakës (mm)",
    width: "Gjerësia e pllakës (mm)",
    thickness: "Trashësia (mm)",
    grain: "Ka fije: pjesët nuk rrotullohen",
    withGrain: "me fije",
    size: (length: number | null, width: number | null) => (length && width ? `${length} × ${width}` : "—"),
    mm: (value: number | null) => (value === null ? "—" : `${String(value).replace(".", ",")} mm`),
    ready: "gati",
    incomplete: "mungojnë masat",
    empty: "Ende nuk ka materiale.",
    save: "Ruaj materialin",
    saving: "Po ruhet…",
    cancel: "Anulo",
    found: (added: number, known: number) => `${added} materiale të reja${known ? ` · ${known} ekzistojnë dhe mbeten siç janë` : ""}`,
    importAll: "Shto materialet",
    badRow: "Masat nuk lexohen",
    badRows: (rows: number[]) => `Pa u lexuar, kontrollo masat: rreshti ${rows.slice(0, 10).join(", ")}${rows.length > 10 ? " …" : ""}.`,
    noNameColumn: "Rreshti i parë duhet të ketë titujt: Emri, Lloji, Madhësia, Trashësia.",
    unreadable: "Skedari nuk u lexua. Përdor një skedar .xlsx ose .csv.",
    errors: {
      notAllowed: "Vetëm administratori mund të shtojë materiale.",
      invalid: "Kontrollo emrin dhe masat: gjatësia dhe gjerësia shkruhen bashkë.",
      failed: "Materialet nuk u ruajtën. Provo përsëri.",
    },
  },

  usersTitle: "Përdoruesit",
  usersHint: "Llogaritë e stafit. Klientët ftohen nga faqja e projektit.",
  roles: { admin: "Administrator", employee: "Punëtor" } as Record<string, string>,
  inactive: "Joaktiv",
  noUsers: "Asnjë përdorues.",

  quotationTitle: "Oferta",
  quotationHint: "Të dhënat e kompanisë, TVSH-ja, afati dhe kushtet që dalin në çdo ofertë.",
  quotationHintAuto: "Të dhënat e kompanisë, fitimi, tarifat, afati dhe kushtet që dalin në çdo ofertë.",
} as const;
