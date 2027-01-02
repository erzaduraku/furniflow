"use client";

import { AlertCircle, AlertTriangle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { isFloatingShelf } from "@/engines/cabinet";
import { formatMm } from "@/features/rooms/format";

import { useLayoutEditor } from "../../editor/layout-store";
import { planCeilingExtension, restoreCeilingExtension, type CeilingExtensionTarget } from "../../layout/ceiling-extension";
import { categoryOf } from "../../layout/placement";
import type { PlacedCabinet } from "../../layout/types";
import { FieldGroup, NumberField } from "../config-fields";

function TargetSummary({ t }: { t: CeilingExtensionTarget }) {
  return (
    <div className="grid gap-1 rounded-md border p-2 text-xs">
      <p className="font-medium">{t.name}</p>
      <dl className="grid grid-cols-2 gap-x-2 tabular-nums text-muted-foreground">
        <dt>Tavani</dt>
        <dd>{formatMm(t.ceilingHeightMm)}</dd>
        <dt>Fundi i kutisë</dt>
        <dd>{formatMm(t.bottomMm)}</dd>
        <dt>Lartësia tani</dt>
        <dd>{formatMm(t.currentHeightMm)}</dd>
        <dt>Lartësia e re</dt>
        <dd className="text-foreground">{t.newHeightMm > 0 ? formatMm(t.newHeightMm) : "–"}</dd>
        <dt>Shtesa</dt>
        <dd className="text-foreground">{t.additionalMm > 0 ? `+${formatMm(t.additionalMm)}` : "–"}</dd>
      </dl>
      {t.sectionChanges.map((c) => (
        <p key={c.index} className="text-muted-foreground">
          Seksioni {c.index + 1} (lartësi e caktuar): {formatMm(c.fromMm)} → {formatMm(c.toMm)}
        </p>
      ))}
      {t.doorChange && (
        <p className="text-muted-foreground">
          {t.doorChange.count === 1 ? "Dera" : `${t.doorChange.count} dyer`}: {formatMm(t.doorChange.fromHeightMm)} → {formatMm(t.doorChange.toHeightMm)}, nga {t.doorChange.hingesTo} mentesha
        </p>
      )}
      {t.warnings.map((w) => (
        <p key={w} className="flex gap-1 text-amber-700 dark:text-amber-400">
          <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden /> {w}
        </p>
      ))}
      {t.errors.map((e) => (
        <p key={e} role="alert" className="flex gap-1 text-destructive">
          <AlertCircle className="mt-0.5 size-3 shrink-0" aria-hidden /> {e}
        </p>
      ))}
    </div>
  );
}

/** "Extend to ceiling" for wall cabinets: calculate, preview in 3D, apply or cancel; unticking restores the original. */
export function CeilingExtensionPanel({ cabinet, disabled }: { cabinet: PlacedCabinet; disabled: boolean }) {
  const room = useLayoutEditor((s) => s.room);
  const doc = useLayoutEditor((s) => s.doc);
  const { apply, setPreview, setNotice } = useLayoutEditor.getState();
  const extension = cabinet.config.ceilingExtension ?? null;
  const [open, setOpen] = useState(false);
  const [ids, setIds] = useState<string[]>([cabinet.id]);
  const [clearance, setClearance] = useState(extension?.clearance ?? 0);

  const wallCabinets = useMemo(() => doc?.cabinets.filter((c) => categoryOf(c.config) === "wall" && !c.config.filler && !isFloatingShelf(c.config)) ?? [], [doc]);
  const plan = useMemo(() => (open && room && doc ? planCeilingExtension(room, doc, ids, clearance) : null), [open, room, doc, ids, clearance]);

  useEffect(() => {
    setPreview(plan?.layout ?? null);
  }, [plan, setPreview]);
  useEffect(() => () => setPreview(null), [setPreview]);

  const onApply = () => {
    if (!room) return;
    const applied = apply((d) => {
      const p = planCeilingExtension(room, d, ids, clearance);
      return p.ok && p.layout ? p.layout : d;
    });
    if (applied) setOpen(false);
  };

  const onToggle = (checked: boolean) => {
    if (checked) return setOpen(true);
    if (open) return setOpen(false);
    if (!doc || !extension) return;
    const { errors } = restoreCeilingExtension(doc, [cabinet.id]);
    if (errors.length) return setNotice(errors[0]);
    apply((d) => restoreCeilingExtension(d, [cabinet.id]).layout);
  };

  const toggleId = (id: string, on: boolean) => setIds((prev) => (on ? [...prev, id] : prev.filter((x) => x !== id)));

  return (
    <FieldGroup title="Zgjate deri në tavan">
      <label className="flex items-start gap-2 text-xs">
        <input type="checkbox" className="mt-0.5" checked={open || extension !== null} disabled={disabled} onChange={(e) => onToggle(e.target.checked)} />
        <span>
          Zgjate deri në tavan{" "}
          <span className="text-muted-foreground">
            {extension ? `(e zgjatur; lartësia fillestare ${formatMm(extension.originalHeight)}, hiq shenjën për ta kthyer)` : "(lartësia del nga tavani i dhomës dhe lartësia e montimit të kutisë)"}
          </span>
        </span>
      </label>
      {extension && !open && (
        <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => setOpen(true)}>
          Rillogarit
        </Button>
      )}
      {open && (
        <>
          <NumberField id="ceiling-clearance" label="Hapësira sipër (mm)" value={clearance} disabled={disabled} onCommit={(v) => v !== null && setClearance(v)} />
          {wallCabinets.length > 1 && (
            <div className="grid gap-1 text-xs">
              <p className="text-muted-foreground">Kutitë lart që zgjaten</p>
              {wallCabinets.map((c) => (
                <label key={c.id} className="flex items-center gap-2">
                  <input type="checkbox" checked={ids.includes(c.id)} disabled={disabled} onChange={(e) => toggleId(c.id, e.target.checked)} />
                  {c.name}
                </label>
              ))}
            </div>
          )}
          {plan?.errors.map((e) => (
            <p key={e} role="alert" className="text-xs text-destructive">
              {e}
            </p>
          ))}
          {plan?.targets.map((t) => <TargetSummary key={t.cabinetId} t={t} />)}
          {plan?.layout && <p className="text-xs text-muted-foreground">Pamja paraprake shfaqet në 3D{plan.ok ? "." : " për kutitë që mund të zgjaten."}</p>}
          <div className="flex gap-1">
            <Button type="button" size="sm" disabled={disabled || !plan?.ok} onClick={onApply}>
              Apliko
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setOpen(false)}>
              Anulo
            </Button>
          </div>
        </>
      )}
    </FieldGroup>
  );
}
