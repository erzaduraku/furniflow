import type { SupabaseClient } from "@supabase/supabase-js";

import type { CatalogPrice } from "@/features/quotations/pricing/engine";
import { PRICE_CATEGORIES, PRICE_UNITS, type PriceAttrs, type PriceItem } from "@/lib/hardware/price-item";
import { readHardwareRules } from "@/lib/hardware/rules";
import type { Database } from "@/types/database";

/*
 * Supplier list and hardware rules. Until the prompt 3 migration is applied its tables are not in `types/database.ts`,
 * so these queries use an untyped view of the client and treat a missing table or function as "nothing configured".
 */

type Client = SupabaseClient<Database>;

export const untyped = (supabase: Client) => supabase as unknown as SupabaseClient;

export const isNotMigrated = (code: string | undefined) => code === "PGRST205" || code === "PGRST202" || code === "42P01" || code === "42883";

export type PriceList = { id: string; supplier: string; name: string; importedAt: string; active: boolean };
export type ActivePriceList = PriceList & { items: PriceItem[] };

type ListRow = { id: string; supplier: string; name: string; imported_at: string; active: boolean };
type ItemRow = { code: string; name: string; category: string; unit: string; price: number | string | null; attrs: PriceAttrs | null };

export const toPriceList = (r: ListRow): PriceList => ({ id: r.id, supplier: r.supplier, name: r.name, importedAt: r.imported_at, active: r.active });

export async function loadPriceItems(supabase: Client, listId: string): Promise<PriceItem[]> {
  const rows: ItemRow[] = [];
  // PostgREST returns at most 1000 rows per request.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await untyped(supabase)
      .from("supplier_price_items")
      .select("code, name, category, unit, price, attrs")
      .eq("list_id", listId)
      .order("code")
      .range(from, from + 999);
    if (error) throw new Error("Failed to load the supplier price list", { cause: error });
    rows.push(...(data as ItemRow[]));
    if (data.length < 1000) break;
  }
  return rows.map((r) => ({
    code: r.code,
    name: r.name,
    category: PRICE_CATEGORIES.find((c) => c === r.category) ?? "tjeter",
    unit: PRICE_UNITS.find((u) => u === r.unit) ?? "pcs",
    price: r.price === null ? null : String(r.price),
    attrs: r.attrs ?? {},
  }));
}

/** Null when no list is active (or the tables are not there yet). Clients never see one (RLS). */
export async function loadActivePriceList(supabase: Client): Promise<ActivePriceList | null> {
  const { data, error } = await untyped(supabase).from("supplier_price_lists").select("id, supplier, name, imported_at, active").eq("active", true).maybeSingle();
  if (error) {
    if (isNotMigrated(error.code)) return null;
    throw new Error("Failed to load the active price list", { cause: error });
  }
  if (!data) return null;
  return { ...toPriceList(data as ListRow), items: await loadPriceItems(supabase, (data as ListRow).id) };
}

export async function loadHardwareRules(supabase: Client) {
  const { data, error } = await untyped(supabase).rpc("workshop_hardware_rules");
  if (error && !isNotMigrated(error.code)) throw new Error("Failed to load the hardware rules", { cause: error });
  return readHardwareRules(error ? null : data);
}

/** The active list for the price list screen, with the codes the list before it did not have. */
export async function loadPriceListView(supabase: Client) {
  const list = await loadActivePriceList(supabase);
  if (!list) return null;
  const previous = await untyped(supabase)
    .from("supplier_price_lists")
    .select("id")
    .neq("id", list.id)
    .lte("imported_at", list.importedAt)
    .order("imported_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (previous.error) throw new Error("Failed to load the previous price list", { cause: previous.error });
  const before = previous.data ? new Set((await loadPriceItems(supabase, (previous.data as { id: string }).id)).map((i) => i.code)) : null;
  return {
    supplier: list.supplier,
    date: new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Belgrade" }).format(new Date(list.importedAt)),
    ageDays: Math.floor((Date.now() - Date.parse(list.importedAt)) / 86_400_000),
    items: list.items,
    newCodes: before ? list.items.filter((i) => !before.has(i.code)).map((i) => i.code) : [],
  };
}
