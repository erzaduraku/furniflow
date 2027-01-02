"use client";

import { designButton } from "@/components/layout/design";
import { FILLER_WIDTH_RANGE, isPanel } from "@/engines/cabinet";
import type { PlacedCabinet } from "@/features/furniture/layout/types";
import type { KitchenEdit } from "@/lib/kitchen/edit";
import { fillerCutWidth } from "@/lib/kitchen/fillers";
import { FILLER_LABELS as L, PANEL_LABELS } from "@/lib/kitchen/labels";

import { MmField } from "./wizard-ui";

/** The selected filler, in the wizard and in the furniture editor. */
export function FillerPanel({ filler, disabled, onEdit }: { filler: PlacedCabinet; disabled: boolean; onEdit: (edit: KitchenEdit) => void }) {
  const strip = filler.config.filler;
  if (!strip) return null;
  const panel = isPanel(filler.config);
  const { width } = filler.config;
  const cutMm = fillerCutWidth(filler.config);
  const rows = panel ? [] : [
    [L.side, L.sides[strip.side]],
    [L.kind, L.kinds[strip.kind === "corner" ? "corner" : strip.side === "between" ? "between" : "wall"]],
  ];
  return (
    <>
      <div>
        <p className="text-[13px] text-muted-foreground">{panel ? PANEL_LABELS.heading : L.heading}</p>
        <h2 className="text-lg font-semibold">{filler.name}</h2>
      </div>
      {!panel && <div>
        <MmField key={filler.id} label={L.width} value={width} min={FILLER_WIDTH_RANGE[0]} max={FILLER_WIDTH_RANGE[1]} disabled={disabled} onChange={(widthMm) => onEdit({ type: "resize", id: filler.id, widthMm })} />
        {cutMm > width && <p className="mt-1 text-[13px] text-muted-foreground">{L.scribe(cutMm, cutMm - width)}</p>}
      </div>}
      {rows.length > 0 && <dl className="grid gap-1 text-sm">
        {rows.map(([term, value]) => (
          <div key={term} className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{term}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>}
      <p className="text-[13px] text-muted-foreground">{panel ? PANEL_LABELS.follows : L.follows}</p>
      {!disabled && (
        <button type="button" onClick={() => onEdit({ type: "remove", id: filler.id })} className={designButton("secondary", "self-start justify-self-start")}>
          {L.remove}
        </button>
      )}
    </>
  );
}
