// Workshop materials of the settings screen: what may be saved and how an Excel list is read. Pure.

import { z } from "zod";

import { plain } from "@/lib/hardware/price-item";
import { EDGING_MAX_MM, LEG_RANGE_MM } from "@/lib/kitchen/new-cabinets";

import { SETTINGS_LABELS } from "./labels";

const L = SETTINGS_LABELS.materials;

export const MATERIAL_CATEGORIES = ["melamine", "mdf", "hdf", "plywood", "solid_wood", "worktop", "edge_banding", "other"] as const;
export type MaterialCategory = (typeof MATERIAL_CATEGORIES)[number];

const sheetSide = z.number().int().min(1).max(10000).nullable();

export const materialSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    category: z.enum(MATERIAL_CATEGORIES),
    lengthMm: sheetSide,
    widthMm: sheetSide,
    thicknessMm: z.number().positive().max(1000).nullable(),
    hasGrain: z.boolean(),
  })
  .refine((m) => (m.lengthMm === null) === (m.widthMm === null));
export type NewMaterial = z.infer<typeof materialSchema>;

/** Boards need a thickness and a sheet size for the cutting plan; worktops are ordered to size. */
export function isMaterialReady(m: Pick<NewMaterial, "lengthMm" | "thicknessMm"> & { category: string }): boolean {
  if (m.category === "other") return true;
  if (m.thicknessMm === null) return false;
  return m.category === "worktop" || m.category === "edge_banding" || m.lengthMm !== null;
}

/** Edging a cabinet can be given: its thickness goes into the cut list. */
export const isEdging = (m: { category: string; thicknessMm: number | null }) => m.category === "edge_banding" && m.thicknessMm !== null && m.thicknessMm > 0 && m.thicknessMm <= EDGING_MAX_MM;

/** Kinds of the materials table, in its order. The stored categories are finer and stay as they are. */
export const MATERIAL_KINDS = ["board", "back", "worktop", "edging", "profile", "other"] as const;
export type MaterialKind = (typeof MATERIAL_KINDS)[number];

export function materialKind(m: { name: string; category: string }): MaterialKind {
  if (m.category === "hdf") return "back";
  if (m.category === "worktop") return "worktop";
  if (m.category === "edge_banding") return "edging";
  if (m.category === "other") return /\b(profil|gola)/.test(plain(m.name)) ? "profile" : "other";
  return "board";
}

/** Boards first, then by name; "18 mm" stands after "3 mm". */
export const byKindAndName = (a: { name: string; category: string }, b: { name: string; category: string }) =>
  MATERIAL_KINDS.indexOf(materialKind(a)) - MATERIAL_KINDS.indexOf(materialKind(b)) || a.name.localeCompare(b.name, "sq", { numeric: true });

export const standardSchema = z.object({ edgeBandingId: z.string().min(1).max(100), legHeightMm: z.number().int().min(LEG_RANGE_MM.min).max(LEG_RANGE_MM.max) });

const HEADERS = {
  name: /^(emri|emertimi|materiali|artikulli|name)/,
  category: /^(lloji|kategoria|type|category)/,
  size: /^(madhesia|masat|permasat|size)/,
  length: /^(gjatesia|length)/,
  width: /^(gjeresia|width)/,
  thickness: /^(trashesia|thickness)/,
} as const;

const CATEGORY_WORDS: [RegExp, MaterialCategory][] = [
  [/kant|abs/, "edge_banding"],
  [/banak|worktop/, "worktop"],
  [/lesonit|hdf|shpin/, "hdf"],
  [/mediapan|mdf/, "mdf"],
  [/kompensat|plywood/, "plywood"],
  [/masiv/, "solid_wood"],
  [/iveric|melamin|pllak/, "melamine"],
];
const categoryOf = (text: string) => CATEGORY_WORDS.find(([words]) => words.test(plain(text)))?.[1];

/** Wood decors. The list has no grain column, and turning a part across the grain is the mistake that costs a board. */
const GRAIN_WORDS = /\b(lis|lisi|arre|arra|ah|ahu|dru|druri|fije|oak|walnut|wood)\b/;

/** "18 mm", "18,5" or 18; undefined when it is not a number. */
function millimetres(value: unknown): number | null | undefined {
  const text = String(value ?? "").replace(/mm|\s/gi, "").replace(",", ".");
  if (text === "" || text === "-" || text === "—") return null;
  return /^\d+(\.\d+)?$/.test(text) ? Number(text) : undefined;
}

export type MaterialImport = { materials: NewMaterial[]; known: number; errors: { row: number; message: string }[] };

/** Rows of an Excel list with a header row. Materials whose name exists already are left as they are. */
export function readMaterialRows(rows: readonly unknown[][], existing: readonly string[]): MaterialImport | null {
  const header = (rows[0] ?? []).map((cell) => plain(String(cell ?? "")));
  const column = Object.fromEntries(Object.entries(HEADERS).map(([key, words]) => [key, header.findIndex((h) => words.test(h))])) as Record<keyof typeof HEADERS, number>;
  if (column.name < 0) return null;
  const seen = new Set(existing.map((name) => plain(name)));
  const result: MaterialImport = { materials: [], known: 0, errors: [] };
  rows.slice(1).forEach((cells, i) => {
    const cell = (key: keyof typeof HEADERS) => (column[key] < 0 ? "" : (cells[column[key]] ?? ""));
    const name = String(cell("name")).trim();
    if (!name) return;
    if (seen.has(plain(name))) return void result.known++;
    const type = String(cell("category")).trim();
    const [length, width] = column.size >= 0 ? String(cell("size")).split(/[x×*]/i) : [cell("length"), cell("width")];
    const parsed = materialSchema.safeParse({
      name,
      // "Pllakë" says nothing about the material, its name often does.
      category: categoryOf(name) ?? categoryOf(type) ?? "other",
      lengthMm: millimetres(length),
      widthMm: millimetres(width),
      thicknessMm: millimetres(cell("thickness")),
      hasGrain: GRAIN_WORDS.test(plain(name)),
    });
    if (!parsed.success) return void result.errors.push({ row: i + 2, message: L.badRow });
    seen.add(plain(name));
    result.materials.push(parsed.data);
  });
  return result;
}
