import { PREVIEW_MATERIALS } from "../preview-materials";

/*
 * Material integration boundary for the editor. Everything the editor shows about a material (appearance, category,
 * manufacturer and product information) comes through `MaterialCatalog`; configurations store only material IDs.
 *
 * Missing dependency: there is no materials table in Supabase yet. Until the materials module exists, the catalog is
 * backed by the preview finishes (`preview-materials.ts`, IDs `preview:*`), which carry appearance only: no
 * manufacturer, product code, texture or price. When the table exists, implement `MaterialCatalog` from its rows
 * (loaded in a Server Component, RLS applies) and pass it to the editor; no editor component needs to change.
 * Prices are never part of the catalog shown in the editor.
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
  source: "preview" | "database";
};

export type MaterialCatalog = {
  materials: CatalogMaterial[];
  categories: { id: string; label: string }[];
  /** False while only preview finishes are available. */
  isComplete: boolean;
};

const CATEGORY_LABELS: Record<string, string> = { melamine: "Melamine", decor: "Wood decor", lacquer: "Lacquer", hdf: "HDF / back panels" };

export const PREVIEW_CATALOG: MaterialCatalog = {
  materials: PREVIEW_MATERIALS.map((m) => ({
    id: m.id,
    name: m.name,
    category: m.category,
    color: m.color,
    roughness: m.roughness,
    textureUrl: null,
    manufacturer: null,
    productCode: null,
    thicknessMm: null,
    source: "preview",
  })),
  categories: Object.entries(CATEGORY_LABELS).map(([id, label]) => ({ id, label })),
  isComplete: false,
};

export function findMaterial(catalog: MaterialCatalog, id: string | null): CatalogMaterial | null {
  return id ? (catalog.materials.find((m) => m.id === id) ?? null) : null;
}

/** Case-insensitive search in name, manufacturer and product code, optionally within one category. */
export function searchMaterials(catalog: MaterialCatalog, query: string, category: string | null): CatalogMaterial[] {
  const q = query.trim().toLowerCase();
  return catalog.materials.filter(
    (m) =>
      (!category || m.category === category) &&
      (!q || [m.name, m.manufacturer, m.productCode].some((field) => field?.toLowerCase().includes(q))),
  );
}

/** Every material ID referenced by a configuration must exist in the catalog (null = not selected). */
export function unknownMaterialIds(catalog: MaterialCatalog, ids: (string | null)[]): string[] {
  const known = new Set(catalog.materials.map((m) => m.id));
  return [...new Set(ids.filter((id): id is string => id !== null && !known.has(id)))];
}
