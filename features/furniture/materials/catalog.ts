import { previewMaterialLabel } from "../labels";
import { PREVIEW_MATERIALS } from "../preview-materials";

/*
 * Material integration boundary for the editor. Everything the editor shows about a material (appearance, category,
 * manufacturer and product information) comes through `MaterialCatalog`; configurations store only material IDs.
 *
 * The catalog is the `materials` table (`load-catalog.ts`, RLS applies) plus the preview finishes (`preview-materials.ts`,
 * IDs `preview:*`, appearance only), which stay available so stored configurations keep resolving. A table row with a
 * preview ID replaces that preview finish. Prices come from `catalog_prices`, which only admins can read: other users get
 * no prices at all.
 */

export type CatalogMaterial = {
  id: string;
  name: string;
  category: string;
  /** Preview colour (CSS hex) and roughness for the 3D view. */
  color: string;
  roughness: number;
  textureUrl: string | null;
  manufacturer: string | null;
  productCode: string | null;
  thicknessMm: number | null;
  /** Sheet size (length × width, mm) when the catalog has one. */
  sheet: { lengthMm: number; widthMm: number } | null;
  hasGrain: boolean;
  /** Supplier prices configured in `catalog_prices` (admins only; empty for everyone else). */
  prices: { unit: string; unitCost: number; currency: string }[];
  source: "preview" | "database";
};

export type MaterialCatalog = {
  materials: CatalogMaterial[];
  /** Material groups shown in the picker (`MATERIAL_GROUPS`). */
  categories: { id: MaterialGroup; label: string }[];
  /** False while the materials table has no rows (only preview finishes). */
  isComplete: boolean;
};

export const MATERIAL_GROUPS = [
  { id: "mdf", label: "MDF" },
  { id: "melamine", label: "Melaminë" },
  { id: "laminate", label: "Laminat" },
  { id: "wood", label: "Dru" },
  { id: "veneer", label: "Rimeso druri natyral" },
  { id: "gloss", label: "Me shkëlqim" },
  { id: "matte", label: "Mat" },
  { id: "acrylic", label: "Akrilik" },
  { id: "glass", label: "Xham" },
  { id: "metal", label: "Metal" },
  { id: "stone", label: "Gur" },
  { id: "countertop", label: "Materiale për banak" },
  { id: "other", label: "Të tjera" },
] as const;

export type MaterialGroup = (typeof MATERIAL_GROUPS)[number]["id"];

/** Catalog category (free text in the materials table) → picker group. */
const CATEGORY_GROUP: Record<string, MaterialGroup> = {
  mdf: "mdf",
  hdf: "mdf",
  melamine: "melamine",
  chipboard: "melamine",
  particleboard: "melamine",
  laminate: "laminate",
  hpl: "laminate",
  wood: "wood",
  solid_wood: "wood",
  decor: "wood",
  veneer: "veneer",
  gloss: "gloss",
  high_gloss: "gloss",
  matte: "matte",
  acrylic: "acrylic",
  glass: "glass",
  metal: "metal",
  aluminium: "metal",
  steel: "metal",
  stone: "stone",
  quartz: "stone",
  granite: "stone",
  marble: "stone",
  ceramic: "stone",
  worktop: "countertop",
  countertop: "countertop",
  compact: "countertop",
};

/** Lacquer has no gloss level of its own: the catalog roughness decides between high gloss and matte. */
export function groupOf(m: Pick<CatalogMaterial, "category" | "roughness">): MaterialGroup {
  const category = m.category.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (category === "lacquer") return m.roughness < 0.3 ? "gloss" : "matte";
  return CATEGORY_GROUP[category] ?? "other";
}

const GROUP_OPTIONS = MATERIAL_GROUPS.map((g) => ({ id: g.id as MaterialGroup, label: g.label }));

export const PREVIEW_CATALOG: MaterialCatalog = {
  materials: PREVIEW_MATERIALS.map((m) => ({
    id: m.id,
    name: previewMaterialLabel(m),
    category: m.category,
    color: m.color,
    roughness: m.roughness,
    textureUrl: m.textureUrl ?? null,
    manufacturer: null,
    productCode: null,
    thicknessMm: m.thicknessMm ?? null,
    sheet: null,
    hasGrain: false,
    prices: [],
    source: "preview" as const,
  })),
  categories: GROUP_OPTIONS,
  isComplete: false,
};

/** Database materials first (sorted by name), then the preview finishes they do not replace. */
export function buildCatalog(database: CatalogMaterial[]): MaterialCatalog {
  const ids = new Set(database.map((m) => m.id));
  return {
    materials: [...[...database].sort((a, b) => a.name.localeCompare(b.name)), ...PREVIEW_CATALOG.materials.filter((m) => !ids.has(m.id))],
    categories: GROUP_OPTIONS,
    isComplete: database.length > 0,
  };
}

export function findMaterial(catalog: MaterialCatalog, id: string | null): CatalogMaterial | null {
  return id ? (catalog.materials.find((m) => m.id === id) ?? null) : null;
}

/** Case-insensitive search in name, manufacturer, product code and colour, optionally within one group. */
export function searchMaterials(catalog: MaterialCatalog, query: string, group: MaterialGroup | null): CatalogMaterial[] {
  const q = query.trim().toLowerCase();
  return catalog.materials.filter(
    (m) => (!group || groupOf(m) === group) && (!q || [m.name, m.manufacturer, m.productCode, m.color].some((field) => field?.toLowerCase().includes(q))),
  );
}

/** Every material ID referenced by a configuration must exist in the catalog (null = not selected). */
export function unknownMaterialIds(catalog: MaterialCatalog, ids: (string | null)[]): string[] {
  const known = new Set(catalog.materials.map((m) => m.id));
  return [...new Set(ids.filter((id): id is string => id !== null && !known.has(id)))];
}
