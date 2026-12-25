import { PRICE_LABELS as L } from "../labels";
import type { KitchenEstimate } from "../price";

export function priceText(estimate: KitchenEstimate): string {
  if (!estimate.total) return L.none;
  return estimate.missing > 0 ? L.partial(estimate.total, estimate.missing) : L.estimate(estimate.total);
}
