// User-facing strings of the settings screen ("K · Cilësimet" in docs/design).

import { TERMS } from "@/lib/i18n/terms";

export const SETTINGS_LABELS = {
  title: "Cilësimet",
  subtitle: "Vendosen një herë; çdo projekt i përdor vetë",
  tabsLabel: "Seksionet e cilësimeve",
  tabs: { workshop: "Punëtoria", materials: "Materialet & çmimet", users: "Përdoruesit", quotation: "Oferta" },
  settingsMissing: "Cilësimet e punëtorisë mungojnë (migrimi nuk është bërë ende).",

  standardTitle: "Standardi i punëtorisë",
  standardHint: "Iverica 18 · lesonit 3 në kanal · lidhëse 10 cm · gola · këmbëza 10 cm",
  standardRows: {
    body: TERMS.carcass,
    fronts: TERMS.fronts,
    countertop: TERMS.countertop,
    plinth: TERMS.plinth,
    edgeBanding: TERMS.edgeBanding,
  },
  perRoom: "Zgjidhet në çdo dhomë",
  sameAsBody: `Si ${TERMS.carcass.toLowerCase()}`,
  edgeBanding: (mm: number) => `${mm} mm në skajet e dukshme`,
  unknownMaterial: "—",
  margin: "Fitimi i paracaktuar",
  labor: "Puna (për orë)",
  installation: "Montimi (për kabinet)",
  notSet: "Pa vendosur",
  editRates: "Ndrysho te Oferta ›",
  noPriceHint: 'Materialet "pa çmim" nuk llogariten në ofertë derisa t\'u vendosësh çmimin.',

  spaceTitle: "Hapësira",
  spaceHint: "Plani falas: 500 MB databaza dhe 1 GB skedarë.",
  database: "Databaza",
  files: "Skedarët (foto, renderime)",
  usage: (used: string, limit: string, percent: number) => `${used} nga ${limit} · ${percent} %`,
  spaceWarning: "Afër kufirit të planit falas. Fshi skedarët e vjetër ose kalo në një plan me pagesë.",
  spaceUnavailable: "Madhësia nuk u lexua. Funksioni i databazës mund të mos jetë instaluar ende.",

  materialsTitle: "Materialet",
  materialsHint: "Pllakat: çmimi për pllakë ose për m². Kantimi: për metër. Hekurishtet: për copë, palë ose set.",

  usersTitle: "Përdoruesit",
  usersHint: "Llogaritë e stafit. Klientët ftohen nga faqja e projektit.",
  roles: { admin: "Administrator", employee: "Punëtor" } as Record<string, string>,
  inactive: "Joaktiv",
  noUsers: "Asnjë përdorues.",

  quotationTitle: "Oferta",
  quotationHint: "Të dhënat e kompanisë, fitimi, tarifat, afati dhe kushtet që dalin në çdo ofertë.",
} as const;
