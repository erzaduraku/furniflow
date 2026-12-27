// User-facing strings of the staff quotation screen ("D · Oferta" in docs/design).

import { TERMS } from "@/lib/i18n/terms";
import { dec, toFixed } from "@/lib/money/decimal";

import type { QuotationCategory } from "./status";

export const OFFER_LABELS = {
  pageTitle: "Oferta",
  title: (number: string, version: number) => `Oferta ${number} · versioni ${version}`,
  hint: "E krijuar vetë nga dizajni. Ndrysho vetëm atë që duhet.",
  archived: "e arkivuar",
  superseded: "Ky version është zëvendësuar.",
  openVersion: (n: number) => `Hap versionin ${n}`,
  pricesMissing: "Disa rreshta nuk kanë çmim. Totali nuk është i plotë dhe oferta nuk mund të dërgohet ose shkarkohet derisa çdo rresht të ketë çmim.",
  designChanged: (reason: string) => `Dizajni ndryshoi pasi u krijuan këta rreshta: ${reason} Rillogarit para se ta dërgosh ofertën.`,
  approvedBy: (who: string, when: string) => `Miratuar nga ${who} më ${when}`,
  acceptedOn: (when: string) => ` · pranuar më ${when}`,
  rejectedOn: (when: string) => ` · refuzuar më ${when}`,
  sharedWithClient: " · e ndarë me klientin",

  lines: "Rreshtat e ofertës",
  fromDesign: "nga dizajni",
  manual: "manual",
  noLines: "Ende nuk ka rreshta. Rillogarit nga dizajni ose shto një rresht.",
  addLine: "+ Shto rresht",
  showParts: "Shiko çdo pjesë (Profesional)",
  hideParts: "Fshih pjesët",
  recalc: "Rillogarit nga dizajni",
  recalculated: "Rreshtat u rillogaritën nga dizajni. Ruaje që të mbeten.",
  noPrice: "pa çmim",
  units: (n: number) => `${n} ${n === 1 ? "rresht" : "rreshta"}`,
  laborHint: "llogaritur nga numri i pjesëve dhe kabineteve",

  total: "Totali",
  cost: "Kosto (vetëm ti e sheh)",
  costIncomplete: "jo e plotë",
  profit: "Fitimi",
  discount: "Zbritje",
  vat: "TVSH",
  clientTotal: "Totali për klientin",
  validFor: (days: number, until: string) => `Vlen ${days} ditë · deri më ${until}`,
  validUntil: (until: string) => `Vlen deri më ${until}`,
  noValidity: "Afati i vlefshmërisë nuk është caktuar",
  send: "Dërgoja klientit",
  downloadPdf: "Shkarko PDF",
  pdfNeedsPrices: "Çdo rresht duhet të ketë çmim",
  pdfNeedsSave: "Ruaj ndryshimet fillimisht",
  sendTitle: "T’ia dërgojmë ofertën klientit?",
  sendBody: "Oferta mbyllet pasi dërgohet: ndryshimet e mëvonshme krijojnë version të ri. Klienti e sheh në portal; asgjë nuk dërgohet me email.",
  sendConfirm: "Dërgo",
  cancel: "Anulo",
  fixValues: "Rregullo vlerat e shënuara që të shohësh totalin.",
  missingPrices: (n: number) => `${n} ${n === 1 ? "rresht pa çmim" : "rreshta pa çmim"}: oferta nuk mund të dërgohet.`,

  partsTitle: "Çdo pjesë",
  colDescription: "Përshkrimi",
  colCategory: "Kategoria",
  colQty: "Sasia",
  colUnit: "Njësia",
  colUnitCost: "Kosto/njësi",
  colUnitPrice: "Çmimi/njësi",
  colMargin: "Marzha",
  colTotal: "Totali",
  colActions: "Veprimet",
  internalOnly: "E brendshme, klienti nuk e sheh kurrë",
  missing: "Mungon",
  priceMissing: "Pa çmim",
  remove: (what: string) => `Hiq ${what || "rreshtin"}`,
  notSet: "Pa vlerë",

  pricingTitle: "Llogaritja (e brendshme)",
  laborRate: (c: string) => `Puna për orë (${c})`,
  laborPerPart: "Minuta pune për pjesë",
  laborPerCabinet: "Minuta pune për kabinet",
  includeInstallation: "Përfshi montimin",
  perCabinet: (c: string) => `Për kabinet (${c})`,
  perCountertop: (c: string) => `Për banak (${c})`,
  includeTransport: "Përfshi transportin",
  transportCost: (c: string) => `Kosto e transportit (${c})`,
  extras: "Shpenzime shtesë (kosto)",
  extraDescription: "Përshkrimi i shpenzimit",
  extraAmount: "Shuma e shpenzimit",
  removeExtra: "Hiq shpenzimin",
  addExtra: "Shto shpenzim",
  pricingNote: "Ndryshimet e llogaritjes vlejnë për rreshtat nga dizajni pas “Rillogarit nga dizajni”.",
  internalNotes: "Shënime të brendshme (klienti nuk i sheh)",

  termsTitle: "Kushtet për klientin",
  discountType: "Lloji i zbritjes",
  discountNone: "Pa zbritje",
  discountPercent: "Përqindje",
  discountAmount: (c: string) => `Shumë (${c})`,
  validUntilField: "Vlen deri më",
  notes: "Shënime për klientin",
  terms: "Kushtet",

  save: "Ruaj draftin",
  saved: "U ruajt.",
  unsaved: "Ndryshime të paruajtura",

  moreActions: "Veprime të tjera",
  versions: "Versionet",
  history: "Historia",
} as const;

/** The offer with a typed price (automatic pricing off). */
export const MANUAL_LABELS = {
  hint: "Çka përfshihet vjen nga dizajni. Çmimin e shkruan ti.",
  included: "Çka përfshihet",
  noIncluded: "Ende bosh. Merri nga dizajni.",
  refresh: "Rifresko nga dizajni",
  refreshed: "Lista u mor nga dizajni. Ruaje që të mbetet.",
  total: "Çmimi total (€)",
  extras: "Rreshta shtesë (i shtohen çmimit)",
  extraText: "Përshkrimi",
  extraAmount: "Shuma",
  addExtra: "+ Shto rresht",
  removeExtra: "Hiq rreshtin",
  totalRequired: "Shkruaj çmimin total para se ta dërgosh ose ta shkarkosh ofertën.",
  backToDraft: "Kjo ofertë është llogaritur automatikisht. Ktheje në draft dhe shkruaj çmimin total.",
  extraIncomplete: "Çdo rresht shtesë ka nevojë për përshkrim dhe shumë.",
  breakdown: (price: string, extras: string) => `Çmimi ${price} · shtesë ${extras}`,
} as const;

export const ACTION_LABELS = {
  requestApproval: "Kërko miratim",
  backToDraft: "Kthe në draft",
  approveAndSend: "Mirato dhe shëno si të dërguar",
  markSent: "Shëno si të dërguar",
  mark: (status: string) => `Shëno: ${status.toLowerCase()}`,
  pdfNeedsPrices: "Çdo rresht duhet të ketë çmim",
  newVersion: "Version i ri",
  duplicate: "Kopjo",
  share: "Ndaje me klientin",
  unshare: "Ndalo ndarjen me klientin",
  restore: "Rikthe",
  archive: "Arkivo",
  working: "Duke punuar",
  confirmSentTitle: "Ta shënojmë ofertën si të dërguar?",
  confirmStatusTitle: (status: string) => `Ta shënojmë si ${status.toLowerCase()}?`,
  confirmSentBody: "Oferta mbyllet pasi dërgohet: ndryshimet e mëvonshme krijojnë version të ri. Asgjë nuk dërgohet me email; shkarko PDF-në për ta dërguar vetë.",
  confirmFinalBody: "Ky status është përfundimtar për këtë version.",
  keepStatus: "Mbaje statusin",
  confirm: "Konfirmo",
  revisionTitle: "Të krijojmë version të ri?",
  revisionBody: "Versioni aktual mbetet i pandryshuar me çmimet e tij. Versioni i ri fillon si draft me të njëjtat rreshta.",
  revisionReason: "Arsyeja e versionit të ri",
  revisionPlaceholder: "Arsyeja (opsionale), p.sh. klienti kërkoi banak tjetër",
  cancel: "Anulo",
  createVersion: "Krijo versionin",
} as const;

export const HISTORY_LABELS = {
  version: (n: number) => `Versioni ${n}`,
  thisVersion: (n: number) => `Versioni ${n} (ky)`,
  reason: (r: string) => `Arsyeja: ${r}`,
  changes: "Ndryshimet nga versioni i mëparshëm",
  noChanges: "Asnjë ndryshim në rreshta.",
  added: (d: string) => `+ Shtuar: ${d}`,
  removed: (d: string) => `− Hequr: ${d}`,
  noHistory: "Ende nuk ka histori.",
  fields: { quantity: "sasia", "unit price": "çmimi për njësi" },
  totalChange: (from: string, to: string) => ` (totali ${from} → ${to})`,
  events: {
    created: "U krijua",
    revised: "U krijua version i ri",
    duplicated: "U krijua si kopje",
    updated: "Ndryshuan çmimet ose afati",
    status_changed: "Ndryshoi statusi",
    shared: "U nda me klientin",
    unshared: "U ndal ndarja me klientin",
    archived: "U arkivua",
    restored: "U rikthye",
  } as Record<string, string>,
} as const;

/** Summary rows of the offer: categories grouped the way the workshop talks about a kitchen. */
export const LINE_GROUPS: readonly { key: string; label: string; categories: readonly QuotationCategory[] }[] = [
  { key: "cabinets", label: "Kabinetet", categories: ["boards", "panels"] },
  { key: "countertops", label: TERMS.countertop, categories: ["countertops"] },
  { key: "hardware", label: "Kantimi dhe hekurishtet", categories: ["edge_banding", "hardware", "handles", "hinges", "drawer_systems", "accessories"] },
  { key: "labor", label: "Puna dhe montimi", categories: ["labor", "installation"] },
  { key: "transport", label: "Transporti", categories: ["transport"] },
  { key: "other", label: "Tjetër", categories: ["other"] },
];

/** "1.234,50 €" (Albanian grouping, symbol after the amount). */
export function moneySq(value: string | null | undefined, currency: string): string {
  if (value === null || value === undefined || value === "") return "—";
  const fixed = toFixed(dec(value), 2);
  const negative = fixed.startsWith("-");
  const [whole, fraction] = (negative ? fixed.slice(1) : fixed).split(".");
  const symbol = currency === "EUR" ? "€" : currency;
  return `${negative ? "-" : ""}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${fraction} ${symbol}`;
}

/** Errors of the quotation actions and the PDF download. */
export const ACTION_ERRORS = {
  notAllowed: "Vetëm administratori mund t’i menaxhojë ofertat.",
  notFound: "Kjo ofertë nuk ekziston më.",
  conflict: "Ofertën e ndryshoi dikush tjetër. Rifresko faqen për të parë versionin e fundit.",
  totals: "Totalet nuk u vërtetuan. Rifresko faqen dhe provo përsëri.",
  invalid: "Disa vlera nuk janë të vlefshme.",
  saveFailed: "Oferta nuk u ruajt. Provo përsëri.",
  unknownProject: "Projekti nuk u gjet.",
  archived: "Projekti është i arkivuar.",
  noSettings: "Mungojnë cilësimet e çmimeve të punëtorisë.",
  noManufacturing: "Të dhënat e prodhimit mungojnë.",
  checkQuotation: "Kontrollo ofertën.",
  onlyDrafts: "Vetëm draftet mund të ndryshohen. Krijo një version të ri.",
  checkPricing: "Kontrollo cilësimet e llogaritjes.",
  unknownStatus: "Status i panjohur.",
  statusNotAllowed: "Ky ndryshim i statusit nuk lejohet.",
  pricesMissing: "Çdo rresht duhet të ketë çmim para se të dërgohet oferta.",
  validity: "Cakto fillimisht një afat vlefshmërie në të ardhmen.",
  outdated: (reason: string | null) => `Të dhënat e prodhimit janë të vjetruara: ${reason ?? ""} Rillogarit rreshtat fillimisht.`,
  notShareable: "Me klientin mund të ndahen vetëm ofertat e dërguara ose të vendosura.",
  newerVersion: "Ka tashmë një version më të ri.",
  draftsDirect: "Drafti ndryshohet drejtpërdrejt.",
  pdfPrices: "Çdo rresht duhet të ketë çmim para se të krijohet PDF-ja.",
} as const;

export const LIST_LABELS = {
  title: "Ofertat",
  new: "Ofertë e re",
} as const;

/** Prices and rates in Cilësimet. */
export const PRICING_LABELS = {
  fields: {
    companyName: "Emri i kompanisë",
    companyEmail: "Email",
    companyPhone: "Telefoni",
    companyTaxId: "Numri fiskal / TVSH",
    companyAddress: "Adresa",
    currency: "Valuta (kodi ISO)",
    defaultMarginPct: "Fitimi i paracaktuar %",
    defaultTaxRate: "TVSH % (bosh = pa TVSH)",
    laborHourlyRate: "Puna (për orë)",
    laborMinutesPerPart: "Minuta pune për pjesë (prerje, kantim, shpim)",
    laborMinutesPerCabinet: "Minuta pune për kabinet (montim në punëtori)",
    installationPerCabinet: "Montimi (për kabinet)",
    installationPerCountertop: "Montimi (për banak)",
    transportCost: "Transporti për punë",
    quotationValidityDays: "Vlefshmëria e ofertës (ditë)",
    quotationTerms: "Kushtet e ofertës",
  },
  save: "Ruaj",
  saved: "U ruajt.",
  empty: "Nuk ka ende materiale ose hekurishte aktive në katalog.",
  columns: { item: "Emri", category: "Lloji", size: "Madhësia", unit: "Njësia", cost: (currency: string) => `Çmimi (${currency})`, supplier: "Furnitori", state: "Gjendja" },
  ready: "gati",
  noPrice: "pa çmim",
  costOf: (name: string, unit: string) => `Çmimi për ${unit}: ${name}`,
  supplierOf: (name: string) => `Furnitori: ${name}`,
  errors: {
    notAllowed: "Vetëm administratori mund t'i ndryshojë çmimet.",
    saveFailed: "Çmimi nuk u ruajt.",
    settingsFailed: "Cilësimet nuk u ruajtën. Provo përsëri.",
    invalidField: (label: string) => `Vlera nuk është e vlefshme: ${label}.`,
    invalidPrice: "Shkruaj një çmim të vlefshëm, p.sh. 12.50.",
    unknownPrice: "Ky çmim nuk u gjet.",
    removeFailed: "Çmimi nuk u fshi.",
  },
} as const;
