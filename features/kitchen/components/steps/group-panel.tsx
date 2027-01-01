"use client";

import type { LayoutDocument } from "@/features/furniture/layout/types";
import { canDuplicate } from "@/lib/kitchen/edit";
import { frontMaterial, hasFront } from "@/lib/kitchen/paint";
import type { Unit } from "@/lib/kitchen/units";

import { paint } from "../../editor/actions";
import { ADJUST_LABELS, TOOL_LABELS as L } from "../../labels";
import { FieldLabel } from "../wizard-ui";
import { AddToSelection, ColorChoice, CopyAndRemove, PanelMessage, PlaceButtons } from "./panel-parts";
import { SaveComponent } from "./save-component";

/** Several cabinets selected at once. */
export function GroupPanel({ layout, units, disabled }: { layout: LayoutDocument; units: readonly Unit[]; disabled: boolean }) {
  const ids = units.map((u) => u.id);
  const fronts = layout.cabinets.filter((c) => ids.includes(c.id) && hasFront(c));
  const materials = new Set(fronts.map((c) => frontMaterial(layout, c)));
  return (
    <>
      <div>
        <p className="text-[13px] text-muted-foreground">{L.groupTitle}</p>
        <h2 className="text-[22px] font-semibold">{L.group(units.length)}</h2>
      </div>
      {fronts.length > 0 && (
        <div>
          <FieldLabel>{ADJUST_LABELS.color}</FieldLabel>
          <ColorChoice value={materials.size === 1 ? [...materials][0] : null} disabled={disabled} onChange={(materialId) => paint(ids, materialId)} />
        </div>
      )}
      {!disabled && (
        <>
          <PlaceButtons ids={ids} />
          <CopyAndRemove ids={ids} copyable={units.every((u) => canDuplicate(u))} />
          <SaveComponent key={ids.join()} layout={layout} ids={ids} name={null} />
          <AddToSelection />
        </>
      )}
      <PanelMessage />
    </>
  );
}
