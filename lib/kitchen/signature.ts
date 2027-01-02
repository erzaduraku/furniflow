import { isFiller, isPanel } from "@/engines/cabinet";
import type { LayoutDocument, Placement } from "@/features/furniture/layout/types";

import { kindOf } from "./cabinets";
import { DISHWASHER_ID, EXTRACTOR_HOB, hostedAppliances, isChosenModel } from "./fittings";

/** Which cabinets stand where, in a short text: tells whether a kitchen was changed by hand after it was fitted. */

type Kitchen = Pick<LayoutDocument, "cabinets" | "objects">;

const tail = (id: string) => id.slice(-12);
const at = (p: Placement) => [p.xMm, p.yMm, p.elevationMm, ((p.rotationDeg % 360) + 360) % 360].map((n) => Math.round(n ?? 0));

/** Fillers are left out: they follow the cabinets and the walls by themselves. Panels count: somebody puts them on or takes them off. */
export function kitchenSignature(layout: Kitchen): string {
  return [
    ...layout.cabinets.filter((c) => !isFiller(c.config)).map(({ id, config: c, placement }) => [tail(id), kindOf(c), ...[c.width, c.height, c.depth].map(Math.round), ...at(placement), ...c.sections.map((s) => [s.front, s.doorCount, s.drawerCount, s.shelfCount, s.partitionCount].join(","))]),
    ...layout.cabinets.filter((c) => isPanel(c.config)).map(({ config: c, placement }) => ["panel", c.filler!.kind, c.filler!.side, ...at(placement)]),
    ...(layout.objects ?? []).filter((o) => o.catalogId === DISHWASHER_ID).map((o) => [tail(o.id), "dishwasher", ...at(o.placement)]),
    ...(layout.objects ?? []).filter((o) => isChosenModel(o.catalogId)).map((o) => [tail(o.id), o.catalogId]),
    // A hob with its own extractor comes alone; below a hood somebody chose it.
    ...[...hostedAppliances(layout)].filter(([, ids]) => ids.includes(EXTRACTOR_HOB) && ids.some((i) => i.startsWith("aspirator"))).map(([id]) => [tail(id), EXTRACTOR_HOB]),
  ]
    .map((part) => part.join(":"))
    .sort()
    .join("|");
}

/** Replacing the kitchen would lose work done by hand. Colours do not count. */
export function isEditedByHand(layout: Kitchen, signature: string | null): boolean {
  return layout.cabinets.length > 0 && kitchenSignature(layout) !== signature;
}

/** At least one cabinet of the fitted kitchen still stands: the layout was edited, not replaced somewhere else. */
export function hasCabinetsOf(layout: Pick<LayoutDocument, "cabinets">, signature: string): boolean {
  const ids = new Set(signature.split("|").map((part) => part.split(":")[0]));
  return layout.cabinets.some((c) => ids.has(tail(c.id)));
}
