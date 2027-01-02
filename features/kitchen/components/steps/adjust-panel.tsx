"use client";

import { useState } from "react";

import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";
import { canBeWide, limitsOf } from "@/lib/kitchen/arrange";
import { canChangeKind, canDuplicate, hasDrawerCount, type EditKind, type KitchenEdit } from "@/lib/kitchen/edit";
import { sameCabinets } from "@/lib/kitchen/edit-many";
import { HANDLE_FINISHES, handleOf } from "@/lib/kitchen/finishes";
import { moduleName } from "@/lib/kitchen/cabinets";
import { inUpperRow } from "@/lib/kitchen/library-item";
import { frontMaterial, hasFront, setHandles } from "@/lib/kitchen/paint";
import { isCornerUnit, type Unit } from "@/lib/kitchen/units";

import { changeLook, editRow, paint } from "../../editor/actions";
import { ADJUST_LABELS as L, TOOL_LABELS, WIZARD_LABELS } from "../../labels";
import { FillerPanel } from "../filler-panel";
import { useWizard } from "../kitchen-wizard";
import { Choices, FieldLabel, MmField } from "../wizard-ui";
import { ApplianceModels } from "./appliance-models";
import { PanelToggles } from "./panel-toggles";
import { AddToSelection, ColorChoice, CopyAndRemove, PanelMessage, PlaceButtons, RowHeight } from "./panel-parts";
import { SaveComponent } from "./save-component";

const WIDTHS_MM = [300, 400, 450, 500, 600, 800, 900];

type Props = { layout: LayoutDocument; unit: Unit | null; filler: PlacedCabinet | null };

/** The selected cabinet (width, kind, drawers, handle, colour, place) or filler. */
export function AdjustPanel({ layout, unit, filler }: Props) {
  const { project } = useWizard();
  const [custom, setCustom] = useState(false);
  const [wholeKitchen, setWholeKitchen] = useState(false);
  const [alike, setAlike] = useState(false);
  const disabled = !project.canEdit;
  const edit = (change: KitchenEdit) => editRow([change]);
  if (filler)
    return (
      <>
        <FillerPanel filler={filler} disabled={disabled} onEdit={edit} />
        <PanelMessage />
      </>
    );
  if (!unit) return <p className="text-sm text-muted-foreground">{L.none}</p>;

  const cabinet = layout.cabinets.find((c) => c.id === unit.id);
  const [min, max] = limitsOf(unit);
  const kind = unit.kind === "hob" || unit.kind === "dishwasher" ? "appliance" : unit.kind === "door" || unit.kind === "drawer" || unit.kind === "open" ? unit.kind : null;
  const changeKind = (next: EditKind) => edit({ type: "kind", id: unit.id, kind: next });
  const same = cabinet ? sameCabinets(layout, cabinet.id) : [];
  const drawersOf = (id: string) => layout.cabinets.find((c) => c.id === id)?.config.sections[0]?.drawerCount ?? null;
  // The cabinets a change of drawers, handle or colour goes to.
  const targets = !cabinet ? [] : alike ? same : [cabinet.id];

  return (
    <>
      <div>
        <p className="text-[13px] text-muted-foreground">{L.selected}</p>
        <h2 className="text-[22px] font-semibold">{L.heading(cabinet?.name.replace(/ \d+$/, "") ?? moduleName("dishwasher", unit.widthMm).replace(/ \d+$/, ""), unit.widthMm)}</h2>
      </div>
      {min !== max && (
        <div>
          <FieldLabel>{L.width}</FieldLabel>
          <div className="grid grid-cols-4 gap-2">
            {(unit.widths ?? WIDTHS_MM).map((w) => (
              <button
                key={w}
                type="button"
                aria-pressed={unit.widthMm === w}
                disabled={disabled || !canBeWide(unit, w)}
                onClick={() => unit.widthMm !== w && edit({ type: "resize", id: unit.id, widthMm: w })}
                className="min-h-11 rounded-lg border border-line-strong text-[15px] aria-pressed:border-2 aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-primary disabled:opacity-40"
              >
                {w / 10}
              </button>
            ))}
            {!unit.widths && (
              <button type="button" aria-expanded={custom} disabled={disabled} onClick={() => setCustom(!custom)} className="min-h-11 rounded-lg border border-line-strong text-[15px]">
                …
              </button>
            )}
          </div>
          {custom && !unit.widths && (
            <div className="mt-2">
              <MmField key={unit.id} label={WIZARD_LABELS.mm} value={unit.widthMm} min={min} max={max} disabled={disabled} onChange={(widthMm) => widthMm % 50 === 0 && widthMm !== unit.widthMm && edit({ type: "resize", id: unit.id, widthMm })} />
            </div>
          )}
        </div>
      )}
      {canChangeKind(unit.kind) && (
        <div>
          <FieldLabel>{L.kind}</FieldLabel>
          <div className="grid grid-cols-2 gap-2">
            {(["door", "drawer", "open", "appliance"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={kind === value}
                disabled={disabled}
                onClick={() => kind !== value && changeKind(value === "appliance" ? "hob" : value)}
                className="min-h-11 rounded-lg border border-line-strong text-[15px] aria-pressed:border-2 aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-primary"
              >
                {L.kinds[value]}
              </button>
            ))}
          </div>
          {kind === "appliance" && (
            <div className="mt-2">
              <FieldLabel>{L.appliance}</FieldLabel>
              <Choices label={L.appliance} value={unit.kind as "hob" | "dishwasher"} disabled={disabled} onChange={changeKind} options={(["hob", "dishwasher"] as const).map((value) => ({ value, label: L.appliances[value] }))} />
            </div>
          )}
        </div>
      )}
      {cabinet && <ApplianceModels layout={layout} cabinet={cabinet} disabled={disabled} />}
      <PanelToggles layout={layout} id={unit.id} disabled={disabled} />
      {unit.kind === "drawer" && cabinet && hasDrawerCount(cabinet.config) && (
        <div>
          <FieldLabel>{L.drawers}</FieldLabel>
          <Choices label={L.drawers} value={drawersOf(unit.id)} disabled={disabled} onChange={(count) => editRow(targets.filter((id) => drawersOf(id) !== count).map((id) => ({ type: "count", id, count })), [unit.id])} options={[2, 3, 4].map((value) => ({ value, label: value }))} itemClassName="flex-1" />
        </div>
      )}
      {unit.kind === "upper" && cabinet && inUpperRow(cabinet) && <RowHeight key={cabinet.placement.elevationMm} id={unit.id} layout={layout} disabled={disabled} />}
      {cabinet && cabinet.config.handle.type !== "none" && (
        <div>
          <FieldLabel>{TOOL_LABELS.handle}</FieldLabel>
          <Choices
            label={TOOL_LABELS.handle}
            value={handleOf(cabinet.config)}
            disabled={disabled}
            onChange={(handle) => changeLook((l) => setHandles(l, targets, handle))}
            options={HANDLE_FINISHES.map((h) => ({ value: h.id, label: h.label }))}
            itemClassName="flex-1 px-1.5 text-[13px]"
          />
        </div>
      )}
      {cabinet && hasFront(cabinet) && (
        <div>
          <FieldLabel>{L.color}</FieldLabel>
          <ColorChoice value={frontMaterial(layout, cabinet)} disabled={disabled} onChange={(materialId) => paint(wholeKitchen ? layout.cabinets.map((c) => c.id) : targets, materialId)} />
          <label className="mt-1 flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={wholeKitchen} onChange={(e) => setWholeKitchen(e.target.checked)} className="size-4.5 accent-primary" />
            {L.wholeKitchen}
          </label>
        </div>
      )}
      {same.length > 1 && !disabled && (
        <div className="-mt-4">
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={alike} onChange={(e) => setAlike(e.target.checked)} className="size-4.5 accent-primary" />
            {TOOL_LABELS.alike(same.length)}
          </label>
          {alike && <p className="text-[13px] text-muted-foreground">{TOOL_LABELS.alikeHint}</p>}
        </div>
      )}
      {!disabled && (
        <>
          {!isCornerUnit(unit) && <PlaceButtons ids={[unit.id]} />}
          <CopyAndRemove ids={[unit.id]} copyable={canDuplicate(unit)} />
          {cabinet && <SaveComponent layout={layout} ids={[unit.id]} name={cabinet.name} />}
          <AddToSelection />
        </>
      )}
      <PanelMessage />
    </>
  );
}
