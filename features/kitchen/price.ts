import { generateCabinet } from "@/engines/cabinet";
import { DEFAULT_MANUFACTURING_SETTINGS, generateManufacturing, type ManufacturingCatalog, type ManufacturingResult, type ManufacturingSettings } from "@/engines/manufacturing";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import type { PriceItem } from "@/lib/hardware/price-item";
import type { ChoiceRules } from "@/lib/hardware/rules";
import type { FillerRules } from "@/lib/kitchen/filler-rules";

/*
 * Hardware of a kitchen that need not be saved, by the same engine and supplier list as the cut list.
 */

export type KitchenPricing = {
  catalog: ManufacturingCatalog;
  /** Articles and rules of the active supplier list; missing when there is none. */
  priceList?: PriceItem[];
  choice?: ChoiceRules;
  hinges?: ManufacturingSettings["hardware"]["hinges"];
  /** Workshop rules for fillers; missing when the workshop uses the defaults. */
  fillers?: FillerRules;
  /** The project's offer, or the form that creates it. Admins only. */
  offerHref?: string;
};

/** Handles, runners, hinges, legs and other hardware of the layout. */
export function kitchenHardware(layout: LayoutDocument, pricing: KitchenPricing): ManufacturingResult["bom"] {
  const roomMaterials = layout.materialDefaults ?? {};
  const made = generateManufacturing({
    project: { id: layout.projectId, name: layout.projectId, code: null, version: null },
    cabinets: layout.cabinets.flatMap((c) => {
      const cabinet = generateCabinet(c.config);
      return cabinet.ok ? [{ instanceId: c.id, name: c.name, config: cabinet.cabinet.config, engineVersion: cabinet.cabinet.engineVersion, roomMaterials }] : [];
    }),
    countertops: layout.countertops.map((t) => ({ id: t.id, name: t.name, lengthMm: t.lengthMm, depthMm: t.depthMm, thicknessMm: t.thicknessMm, overhang: t.overhang, materialId: t.materialId, roomMaterials })),
    catalog: pricing.catalog,
    settings: {
      ...DEFAULT_MANUFACTURING_SETTINGS,
      hardware: { ...DEFAULT_MANUFACTURING_SETTINGS.hardware, ...(pricing.hinges ? { hinges: pricing.hinges } : {}), ...(pricing.choice ? { choice: pricing.choice } : {}), ...(pricing.fillers ? { fillerScrews: { quantity: pricing.fillers.screws } } : {}) },
    },
    ...(pricing.priceList ? { priceList: pricing.priceList } : {}),
  });
  return made.bom.filter((b) => b.kind === "hardware");
}
