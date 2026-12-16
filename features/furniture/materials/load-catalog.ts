import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

import { buildCatalog, type CatalogMaterial, type MaterialCatalog } from "./catalog";

type Client = SupabaseClient<Database>;

const MATERIAL_COLUMNS = "id, name, category, manufacturer, product_code, color, roughness, texture_url, thickness_mm, sheet_length_mm, sheet_width_mm, has_grain";

/** Neutral appearance for a row without a colour: shown as such, never presented as the material's real colour. */
const NO_COLOR = "#d4d4d4";

/**
 * Editor catalog: active `materials` rows (RLS: staff read) merged with the preview finishes. Prices come from
 * `catalog_prices`; RLS returns rows to admins only, so other users simply get none.
 */
export async function loadMaterialCatalog(supabase: Client): Promise<MaterialCatalog> {
  const [materials, prices] = await Promise.all([
    supabase.from("materials").select(MATERIAL_COLUMNS).eq("is_active", true),
    supabase.from("catalog_prices").select("material_id, unit, unit_cost, currency").not("material_id", "is", null),
  ]);
  if (materials.error) throw new Error("Failed to load the material catalog", { cause: materials.error });

  const priceBy = new Map<string, CatalogMaterial["prices"]>();
  for (const p of prices.error ? [] : (prices.data ?? [])) {
    if (!p.material_id) continue;
    priceBy.set(p.material_id, [...(priceBy.get(p.material_id) ?? []), { unit: p.unit, unitCost: Number(p.unit_cost), currency: p.currency }]);
  }

  return buildCatalog(
    (materials.data ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
      color: r.color && /^#[0-9a-f]{6}$/i.test(r.color) ? r.color.toLowerCase() : NO_COLOR,
      roughness: r.roughness ?? 0.6,
      textureUrl: r.texture_url,
      manufacturer: r.manufacturer,
      productCode: r.product_code,
      thicknessMm: r.thickness_mm,
      sheet: r.sheet_length_mm && r.sheet_width_mm ? { lengthMm: r.sheet_length_mm, widthMm: r.sheet_width_mm } : null,
      hasGrain: r.has_grain,
      prices: priceBy.get(r.id) ?? [],
      source: "database" as const,
    })),
  );
}
