import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";
import { getCatalogObject } from "@/features/furniture/objects/catalog";
import { alternatives, hostedAppliances, missingAppliances } from "@/lib/kitchen/fittings";

import { editRow } from "../../editor/actions";
import { ADJUST_LABELS as L } from "../../labels";
import { FieldLabel } from "../wizard-ui";

const nameOf = (catalogId: string) => getCatalogObject(catalogId)?.name ?? catalogId;

/** Another model for each appliance of the selected cabinet, where there is one, and a model for each that is missing. */
export function ApplianceModels({ layout, cabinet, disabled }: { layout: LayoutDocument; cabinet: PlacedCabinet; disabled: boolean }) {
  const ctx = useLayoutEditor((s) => s.room);
  const hosted = hostedAppliances(layout).get(cabinet.id) ?? [];
  const row = (id: string, missing: boolean) => ({ id, missing, models: alternatives(id, cabinet.config.width) });
  const choices = [...hosted.map((id) => row(id, false)).filter((c) => c.models.length > 1), ...(ctx ? missingAppliances(ctx, cabinet, hosted) : []).map((id) => row(id, true))];
  if (choices.length === 0) return null;
  return (
    <div>
      <FieldLabel>{L.model}</FieldLabel>
      <div className="space-y-2">
        {choices.map(({ id, missing, models }, i) => (
          <select
            key={`${i}:${models.join()}`}
            aria-label={`${L.model}: ${nameOf(id)}`}
            value={missing ? "" : id}
            disabled={disabled}
            onChange={(e) => editRow([{ type: "appliance", id: cabinet.id, from: missing ? null : id, to: e.target.value }])}
            className="h-11 w-full rounded-lg border border-line-strong bg-card px-3 text-[15px]"
          >
            {missing && (
              <option value="" disabled>
                {L.noModel}
              </option>
            )}
            {models.map((m) => (
              <option key={m} value={m}>
                {nameOf(m)}
              </option>
            ))}
          </select>
        ))}
      </div>
    </div>
  );
}
