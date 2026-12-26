"use client";

import { useState } from "react";

import { designButton } from "@/components/layout/design";
import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import type { RoomContext } from "@/features/furniture/layout/collision";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";
import { widthLimits } from "@/lib/kitchen/arrange";
import { canChangeKind, canDuplicate, editKitchen, type EditKind, type KitchenEdit } from "@/lib/kitchen/edit";
import { applyFinishes, FRONT_FINISHES } from "@/lib/kitchen/finishes";
import { moduleName } from "@/lib/kitchen/cabinets";
import type { KitchenRun, Unit } from "@/lib/kitchen/units";

import { applyLayout } from "../../apply";
import { ADJUST_LABELS as L, WIZARD_LABELS } from "../../labels";
import { FillerPanel } from "../filler-panel";
import { useWizard } from "../kitchen-wizard";
import { Choices, FieldLabel, MmField, Swatch } from "../wizard-ui";

const WIDTHS_MM = [300, 400, 450, 500, 600, 800, 900];
const COLORS = ["white", "grey", "oak", "sage"];

type Props = { ctx: RoomContext; layout: LayoutDocument; unit: Unit | null; run: KitchenRun | null; filler: PlacedCabinet | null; onSelect: (id: string | null) => void };

/** The selected cabinet (width, kind, drawers, colour) or filler. */
export function AdjustPanel({ ctx, layout, unit, run, filler, onSelect }: Props) {
  const { project } = useWizard();
  const rules = useLayoutEditor((s) => s.fillers);
  const [custom, setCustom] = useState(false);
  const [refused, setRefused] = useState(false);
  const [wholeKitchen, setWholeKitchen] = useState(false);
  const disabled = !project.canEdit;
  const edit = (change: KitchenEdit) => {
    const result = editKitchen(ctx, layout, change, undefined, rules);
    const ok = result !== null && applyLayout(result.layout);
    setRefused(!ok);
    if (ok) onSelect(result.selectId);
  };
  const refusal = refused && (
    <p role="alert" className="rounded-lg bg-attention-soft px-3 py-2 text-[13px] text-attention-foreground">
      {L.noRoom}
    </p>
  );
  if (filler)
    return (
      <>
        <FillerPanel filler={filler} disabled={disabled} onEdit={edit} />
        {refusal}
      </>
    );
  if (!unit || !run) return <p className="text-sm text-muted-foreground">{L.none}</p>;

  const cabinet = layout.cabinets.find((c) => c.id === unit.id);
  const [min, max] = widthLimits(unit.kind);
  const kind = unit.kind === "hob" || unit.kind === "dishwasher" ? "appliance" : unit.kind === "door" || unit.kind === "drawer" || unit.kind === "open" ? unit.kind : null;
  const changeKind = (next: EditKind) => edit({ type: "kind", id: unit.id, kind: next });
  const materialId = cabinet?.config.materials.front ?? layout.materialDefaults?.front ?? null;
  const color = FRONT_FINISHES.find((f) => f.materialId === materialId)?.id ?? null;
  const paint = (id: string) => {
    const finish = FRONT_FINISHES.find((f) => f.id === id)!;
    if (wholeKitchen || !cabinet) {
      applyLayout(applyFinishes(layout, { fronts: finish.id }));
      return;
    }
    useLayoutEditor.getState().setCabinetFinish(cabinet.id, ["front"], { materialId: finish.materialId });
  };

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
            {WIDTHS_MM.map((w) => (
              <button
                key={w}
                type="button"
                aria-pressed={unit.widthMm === w}
                disabled={disabled || w < min || w > max}
                onClick={() => unit.widthMm !== w && edit({ type: "resize", id: unit.id, widthMm: w })}
                className="min-h-11 rounded-lg border border-line-strong text-[15px] aria-pressed:border-2 aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-primary disabled:opacity-40"
              >
                {w / 10}
              </button>
            ))}
            <button type="button" aria-expanded={custom} disabled={disabled} onClick={() => setCustom(!custom)} className="min-h-11 rounded-lg border border-line-strong text-[15px]">
              …
            </button>
          </div>
          {custom && (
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
      {unit.kind === "drawer" && (
        <div>
          <FieldLabel>{L.drawers}</FieldLabel>
          <Choices label={L.drawers} value={cabinet?.config.sections[0]?.drawerCount ?? null} disabled={disabled} onChange={(count) => edit({ type: "count", id: unit.id, count })} options={[2, 3, 4].map((value) => ({ value, label: value }))} itemClassName="flex-1" />
        </div>
      )}
      {cabinet && (
        <div>
          <FieldLabel>{L.color}</FieldLabel>
          <Choices
            label={L.color}
            value={color}
            disabled={disabled}
            onChange={paint}
            options={FRONT_FINISHES.filter((f) => COLORS.includes(f.id)).map((f) => ({ value: f.id as string, title: f.label, label: <><Swatch color={f.color} className="size-6" /><span className="sr-only">{f.label}</span></> }))}
            itemClassName="size-11 rounded-full px-0"
          />
          <label className="mt-1 flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={wholeKitchen} onChange={(e) => setWholeKitchen(e.target.checked)} className="size-4.5 accent-primary" />
            {L.wholeKitchen}
          </label>
        </div>
      )}
      {!disabled && (
        <div className="flex gap-2">
          {canDuplicate(unit.kind) && (
            <button type="button" onClick={() => edit({ type: "duplicate", id: unit.id })} className={designButton("secondary")}>
              {L.duplicate}
            </button>
          )}
          <button type="button" onClick={() => edit({ type: "remove", id: unit.id })} className={designButton("secondary")}>
            {L.remove}
          </button>
        </div>
      )}
      {refusal}
    </>
  );
}
