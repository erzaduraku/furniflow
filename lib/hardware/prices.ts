import type { CatalogPrice } from "@/features/quotations/pricing/engine";
import { listHardwareId } from "@/engines/manufacturing";

import type { PriceItem } from "./price-item";

/**
 * The quotation's price rows with the active supplier list on top: one row per priced article, and the list price
 * replacing the manual one for a catalog product with the same code. Supplier prices are in the workshop's currency.
 */
export function withListPrices(
  prices: readonly CatalogPrice[],
  items: readonly PriceItem[],
  products: readonly { id: string; productCode: string | null; unit: string }[],
  currency: string,
): CatalogPrice[] {
  const byCode = new Map(items.map((i) => [i.code, i]));
  // An article sold in another unit than the product cannot price it; the manual price then stays.
  const matches = (p: (typeof products)[number]) => {
    const item = p.productCode ? byCode.get(p.productCode) : undefined;
    return !!item && (item.price === null || item.unit === p.unit);
  };
  const covered = new Set(products.filter(matches).map((p) => p.id));
  const row = (hardwareId: string, item: PriceItem): CatalogPrice[] =>
    item.price === null
      ? []
      : [{ id: hardwareId.slice(0, 100), materialId: null, hardwareId, unit: item.unit, unitCost: item.price, currency }];
  return [
    ...prices.filter((p) => !p.hardwareId || !covered.has(p.hardwareId)),
    ...items.flatMap((i) => row(listHardwareId(i.code, i.name), i)),
    ...products.flatMap((p) => (covered.has(p.id) ? row(p.id, byCode.get(p.productCode!)!) : [])),
  ];
}
