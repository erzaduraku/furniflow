// User-facing strings of the manufacturing page, its print view and the CSV exports.

import type { CsvDocument, ManufacturingStatus } from "@/engines/manufacturing";
import { TERMS } from "@/lib/i18n/terms";

export const MANUFACTURING_LABELS = {
  title: "Të dhënat e prodhimit",
  bom: "Lista e materialeve",
  cuttingList: "Lista e prerjes",
  edgeBanding: TERMS.edgeBanding,
  hardware: TERMS.hardware,
  layouts: "Planet e prerjes",
  validation: "Kontrolli",
  regenerate: "Krijo përsëri",
  alongLength: "për së gjati",
  noGrain: "pa fije",
  notSelected: "Pa zgjedhur",
  issues: (errors: number, warnings: number) => `${errors} ${errors === 1 ? "gabim" : "gabime"}, ${warnings} vërejtje`,
  errors: {
    notAllowed: "Nuk ke leje të krijosh të dhëna prodhimi për këtë projekt.",
    unknownProject: "Projekti nuk u gjet.",
    archived: "Projekti është i arkivuar.",
    sawSettings: "Kontrollo cilësimet e sharrës.",
    notSetUp: "Ruajtja e të dhënave të prodhimit nuk është gati ende (mungon migrimi i bazës së të dhënave).",
    saveFailed: "Të dhënat e prodhimit nuk u ruajtën. Provo përsëri.",
  },
} as const;

export const STATUS_LABELS: Record<ManufacturingStatus, string> = {
  blocked: "I bllokuar: rregullo gabimet",
  review: "Duhet kontrolluar: ka vërejtje",
  ready: "Gati për prodhim",
};

export const CSV_LABELS: Record<CsvDocument, string> = {
  summary: "Përmbledhja",
  bom: MANUFACTURING_LABELS.bom,
  "cutting-list": MANUFACTURING_LABELS.cuttingList,
  "edge-banding": MANUFACTURING_LABELS.edgeBanding,
  hardware: MANUFACTURING_LABELS.hardware,
  "cutting-layouts": MANUFACTURING_LABELS.layouts,
};

/** Codes stored in a result: statuses, severities, kinds, categories and units. */
const CODES: Record<string, string> = {
  ...STATUS_LABELS,
  error: "Gabim",
  warning: "Vërejtje",
  info: "Shënim",
  board: "Pllakë",
  edge_banding: "Kantim",
  hardware: TERMS.hardware,
  melamine: "Iverica",
  mdf: "MDF",
  hdf: "HDF",
  plywood: "Kompensatë",
  solid_wood: "Dru masiv",
  worktop: TERMS.countertop,
  unknown: "I panjohur",
  hinge: "Mentesha",
  runner: TERMS.runners,
  handle: "Doreza",
  legs: TERMS.legs,
  lift: "Mekanizëm ngritës",
  pullout: "Mekanizëm nxjerrës",
  connector: "Lidhëse",
  screw: "Vida",
  shelf_support: "Mbajtëse raftesh",
  other: "Tjetër",
  sheet: "pllakë",
  m2: "m²",
  m: "m",
  pcs: "copë",
  pair: "palë",
  set: "set",
};
export const codeLabel = (code: string) => CODES[code] ?? code;
