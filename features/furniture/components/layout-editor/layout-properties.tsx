"use client";

import { AlertCircle, Eye, EyeOff, Layers, RotateCcw, RotateCw, Wand2 } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CABINET_DEFINITIONS, MATERIAL_SLOT_LABELS, type CabinetPart, type MaterialSlot } from "@/engines/cabinet";
import { formatMm } from "@/features/rooms/format";
import { cn } from "@/lib/utils";

import { useLayoutEditor } from "../../editor/layout-store";
import { issuesOf, validateLayout } from "../../layout/collision";
import type { MaterialTarget } from "../../layout/ops";
import { cabinetExtents, generateCached } from "../../layout/placement";
import type { Countertop, LayoutIssue, PlacedCabinet } from "../../layout/types";
import { findMaterial } from "../../materials/catalog";
import { ConfigPanel } from "../config-panel";
import { FieldGroup, NumberField } from "../config-fields";
import { CeilingExtensionPanel } from "./ceiling-extension-panel";
import { MaterialPicker } from "./material-picker";

const MATERIAL_TARGETS: { id: MaterialTarget; label: string }[] = [
  ...(Object.keys(MATERIAL_SLOT_LABELS) as MaterialSlot[]).map((slot) => ({ id: slot, label: MATERIAL_SLOT_LABELS[slot] })),
  { id: "edgeBanding", label: "Edge banding" },
];

function Issues({ issues }: { issues: LayoutIssue[] }) {
  if (issues.length === 0) return null;
  return (
    <div role="alert" className="mx-3 mt-3 rounded-md border border-destructive/30 bg-destructive/5 p-2 text-xs">
      <p className="mb-1 flex items-center gap-1.5 font-medium text-destructive">
        <AlertCircle className="size-3.5" aria-hidden /> {issues.length === 1 ? "1 problem" : `${issues.length} problems`} (not saved until fixed)
      </p>
      <ul className="list-disc space-y-0.5 pl-4 text-muted-foreground">
        {issues.slice(0, 8).map((i) => (
          <li key={i.key}>{i.message}</li>
        ))}
      </ul>
    </div>
  );
}

function NameField({ id, value, onCommit, disabled }: { id: string; value: string; onCommit: (v: string) => void; disabled: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="grid gap-1">
      <Label htmlFor={id} className="text-xs">
        Name
      </Label>
      <Input
        id={id}
        className="h-8"
        maxLength={120}
        disabled={disabled}
        value={draft ?? value}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft !== null) onCommit(draft);
          setDraft(null);
        }}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      />
    </div>
  );
}

function PlacementFields({ cabinet, disabled }: { cabinet: PlacedCabinet; disabled: boolean }) {
  const { setCabinetPlacement, rotateSelected, setAllowOverlap } = useLayoutEditor.getState();
  const p = cabinet.placement;
  const set = (key: keyof typeof p) => (v: number | null) => v !== null && setCabinetPlacement(cabinet.id, { [key]: v });
  return (
    <FieldGroup title="Position (mm)">
      <div className="grid grid-cols-2 gap-2">
        <NumberField id="pl-x" label="X (rear-left corner)" value={p.xMm} disabled={disabled} onCommit={set("xMm")} />
        <NumberField id="pl-y" label="Y (rear-left corner)" value={p.yMm} disabled={disabled} onCommit={set("yMm")} />
        <NumberField id="pl-elevation" label="Height above floor" value={p.elevationMm} disabled={disabled} onCommit={set("elevationMm")} />
        <NumberField id="pl-rotation" label="Rotation (°, clockwise)" value={p.rotationDeg} step={0.5} disabled={disabled} onCommit={(v) => v !== null && setCabinetPlacement(cabinet.id, { rotationDeg: ((v % 360) + 360) % 360 })} />
      </div>
      <div className="flex gap-1">
        <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => rotateSelected(-90)}>
          <RotateCcw aria-hidden /> 90°
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => rotateSelected(90)}>
          <RotateCw aria-hidden /> 90°
        </Button>
      </div>
      <label className="flex items-start gap-2 text-xs">
        <input type="checkbox" className="mt-0.5" checked={cabinet.allowOverlap} disabled={disabled} onChange={(e) => setAllowOverlap(cabinet.id, e.target.checked)} />
        <span>
          Allow overlapping other furniture <span className="text-muted-foreground">(intentional exception; walls and openings are still checked)</span>
        </span>
      </label>
    </FieldGroup>
  );
}

function ComponentList({ cabinet }: { cabinet: PlacedCabinet }) {
  const catalog = useLayoutEditor((s) => s.catalog);
  const inspect = useLayoutEditor((s) => s.inspect);
  const setInspect = useLayoutEditor((s) => s.setInspect);
  const result = generateCached(cabinet.config);
  if (!result.ok) return null;
  const parts = result.cabinet.parts;
  const toggle = (key: string) => setInspect({ hidden: inspect.hidden.includes(key) ? inspect.hidden.filter((k) => k !== key) : [...inspect.hidden, key] });
  const size = (p: CabinetPart) => `${Math.round(p.length)} × ${Math.round(p.width)} × ${p.thickness}`;

  return (
    <div className="grid gap-2 p-3 text-xs">
      <div className="flex items-center gap-2">
        <Layers className="size-4 text-muted-foreground" aria-hidden />
        <Label htmlFor="explode" className="text-xs">
          Exploded view
        </Label>
        <input id="explode" type="range" min={0} max={1} step={0.05} value={inspect.explode} onChange={(e) => setInspect({ explode: Number(e.target.value) })} className="flex-1" />
      </div>
      <div className="flex gap-1">
        <Button type="button" size="xs" variant="ghost" onClick={() => setInspect({ hidden: [] })} disabled={inspect.hidden.length === 0}>
          Show all
        </Button>
        <Button type="button" size="xs" variant="ghost" onClick={() => setInspect({ hidden: parts.filter((p) => p.group === "fronts").map((p) => p.key) })}>
          Hide fronts
        </Button>
      </div>
      <p className="text-muted-foreground">{parts.length} components · length × width × thickness (mm) · position = min corner in cabinet space</p>
      <ul className="grid gap-1">
        {parts.map((p) => {
          const hidden = inspect.hidden.includes(p.key);
          const active = inspect.partKey === p.key;
          const material = p.materialId ? (findMaterial(catalog, p.materialId)?.name ?? p.materialId) : p.kind === "hardware" ? (p.hardwareId ?? "Hardware") : "Not selected";
          return (
            <li key={p.key} className={cn("flex items-start gap-1 rounded-md border p-1.5", active && "border-primary bg-primary/5", hidden && "opacity-50")}>
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setInspect({ partKey: active ? null : p.key })} aria-pressed={active}>
                <span className="block truncate font-medium">{p.name}</span>
                <span className="block text-muted-foreground tabular-nums">
                  {size(p)} · ×{p.quantity} · {material}
                </span>
                {active && (
                  <span className="block text-muted-foreground tabular-nums">
                    at x {Math.round(p.position.x)}, y {Math.round(p.position.y)}, z {Math.round(p.position.z)} · cut {Math.round(p.cutLength)} × {Math.round(p.cutWidth)}
                  </span>
                )}
              </button>
              <Button type="button" size="icon-xs" variant="ghost" aria-label={hidden ? `Show ${p.name}` : `Hide ${p.name}`} onClick={() => toggle(p.key)}>
                {hidden ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function MaterialsTab({ cabinet, disabled }: { cabinet: PlacedCabinet; disabled: boolean }) {
  const catalog = useLayoutEditor((s) => s.catalog);
  const setCabinetMaterial = useLayoutEditor((s) => s.setCabinetMaterial);
  const [target, setTarget] = useState<MaterialTarget>("body");
  return (
    <div className="grid gap-3 p-3 text-xs">
      <ul className="grid gap-1" aria-label="Material slots">
        {MATERIAL_TARGETS.map((t) => {
          const m = findMaterial(catalog, cabinet.config.materials[t.id]);
          return (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => setTarget(t.id)}
                aria-pressed={target === t.id}
                className={cn("flex w-full items-center gap-2 rounded-md border p-1.5 text-left hover:bg-muted", target === t.id && "border-primary bg-primary/5")}
              >
                <span className="size-5 shrink-0 rounded border" style={{ backgroundColor: m?.color ?? "transparent" }} aria-hidden />
                <span className="flex-1 font-medium">{t.label}</span>
                <span className="truncate text-muted-foreground">{m?.name ?? "Not selected"}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-muted-foreground">Doors and drawer fronts share the fronts material. Shelves and drawer boxes without their own material use the body material.</p>
      <MaterialPicker catalog={catalog} value={cabinet.config.materials[target]} disabled={disabled} onPick={(id) => setCabinetMaterial(cabinet.id, target, id)} />
    </div>
  );
}

type Tab = "properties" | "materials" | "components";

function CabinetProperties({ cabinet, issues, disabled }: { cabinet: PlacedCabinet; issues: LayoutIssue[]; disabled: boolean }) {
  const [tab, setTab] = useState<Tab>("properties");
  const { editConfig, renameCabinet } = useLayoutEditor.getState();
  const ext = cabinetExtents(cabinet.config);
  const def = CABINET_DEFINITIONS[cabinet.config.type];
  return (
    <>
      <div className="grid gap-1 border-b p-3">
        <p className="text-xs text-muted-foreground">{def.label}</p>
        <NameField key={cabinet.id} id="cab-name" value={cabinet.name} disabled={disabled} onCommit={(v) => renameCabinet(cabinet.id, v)} />
        <p className="text-xs text-muted-foreground tabular-nums">
          Overall {formatMm(ext.width)} × {formatMm(ext.height)} × {formatMm(ext.depth)} (W × H × D, fronts included)
        </p>
      </div>
      <Issues issues={issues} />
      <div role="tablist" aria-label="Cabinet" className="flex gap-1 border-b px-3 py-1.5">
        {(["properties", "materials", "components"] as Tab[]).map((t) => (
          <Button key={t} role="tab" type="button" size="xs" variant={tab === t ? "secondary" : "ghost"} aria-selected={tab === t} onClick={() => setTab(t)}>
            {t[0].toUpperCase() + t.slice(1)}
          </Button>
        ))}
      </div>
      {tab === "properties" && (
        <>
          <div className="px-3 pt-3">
            <PlacementFields cabinet={cabinet} disabled={disabled} />
            {def.category === "wall" && <CeilingExtensionPanel key={cabinet.id} cabinet={cabinet} disabled={disabled} />}
          </div>
          <ConfigPanel key={cabinet.id} config={cabinet.config} onChange={(edit) => editConfig(cabinet.id, edit)} disabled={disabled} hideMaterials />
        </>
      )}
      {tab === "materials" && <MaterialsTab cabinet={cabinet} disabled={disabled} />}
      {tab === "components" && <ComponentList cabinet={cabinet} />}
    </>
  );
}

function CountertopProperties({ top, issues, disabled }: { top: Countertop; issues: LayoutIssue[]; disabled: boolean }) {
  const catalog = useLayoutEditor((s) => s.catalog);
  const { editCountertop } = useLayoutEditor.getState();
  const int = (v: number | null) => (v === null ? null : Math.round(v));
  const field = (id: string, label: string, value: number, apply: (t: Countertop, v: number) => Countertop) => (
    <NumberField id={id} label={label} value={value} disabled={disabled} onCommit={(v) => int(v) !== null && editCountertop(top.id, (t) => apply(t, int(v)!))} />
  );
  return (
    <>
      <div className="grid gap-1 border-b p-3">
        <p className="text-xs text-muted-foreground">Countertop</p>
        <NameField key={top.id} id="top-name" value={top.name} disabled={disabled} onCommit={(v) => v.trim() && editCountertop(top.id, (t) => ({ ...t, name: v.trim().slice(0, 120) }))} />
      </div>
      <Issues issues={issues} />
      <div className="grid gap-3 p-3 text-sm">
        <FieldGroup title="Size (mm)">
          <div className="grid grid-cols-3 gap-2">
            {field("top-length", "Length", top.lengthMm, (t, v) => ({ ...t, lengthMm: v }))}
            {field("top-depth", "Depth", top.depthMm, (t, v) => ({ ...t, depthMm: v }))}
            {field("top-thickness", "Thickness", top.thicknessMm, (t, v) => ({ ...t, thicknessMm: v }))}
          </div>
        </FieldGroup>
        <FieldGroup title="Overhang (mm)">
          <div className="grid grid-cols-4 gap-2">
            {(["front", "back", "left", "right"] as const).map((side) =>
              field(`top-oh-${side}`, side[0].toUpperCase() + side.slice(1), top.overhang[side], (t, v) => ({ ...t, overhang: { ...t.overhang, [side]: v } })),
            )}
          </div>
        </FieldGroup>
        <FieldGroup title="Position (mm)">
          <div className="grid grid-cols-2 gap-2">
            {field("top-x", "X", top.placement.xMm, (t, v) => ({ ...t, placement: { ...t.placement, xMm: v } }))}
            {field("top-y", "Y", top.placement.yMm, (t, v) => ({ ...t, placement: { ...t.placement, yMm: v } }))}
            {field("top-elevation", "Underside height", top.placement.elevationMm, (t, v) => ({ ...t, placement: { ...t.placement, elevationMm: v } }))}
          </div>
        </FieldGroup>
        <FieldGroup title="Material">
          <MaterialPicker catalog={catalog} value={top.materialId} disabled={disabled} onPick={(id) => editCountertop(top.id, (t) => ({ ...t, materialId: id }))} />
        </FieldGroup>
      </div>
    </>
  );
}

function Overview({ issues, disabled }: { issues: LayoutIssue[]; disabled: boolean }) {
  const doc = useLayoutEditor((s) => s.doc);
  const snap = useLayoutEditor((s) => s.settings.snap);
  const { regenerateCountertops, updateSettings } = useLayoutEditor.getState();
  if (!doc) return null;
  return (
    <>
      <div className="border-b p-3 text-xs text-muted-foreground">
        {doc.cabinets.length} cabinet{doc.cabinets.length === 1 ? "" : "s"}, {doc.countertops.length} countertop{doc.countertops.length === 1 ? "" : "s"}. Select a cabinet to edit it.
      </div>
      <Issues issues={issues} />
      <div className="grid gap-3 p-3 text-sm">
        <FieldGroup title="Countertops">
          <p className="text-xs text-muted-foreground">One countertop per straight run of touching base cabinets. Settings of existing countertops over the same cabinets are kept.</p>
          <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={regenerateCountertops}>
            <Wand2 aria-hidden /> Generate from base cabinets
          </Button>
        </FieldGroup>
        <FieldGroup title="Snapping">
          <div className="grid grid-cols-2 gap-2">
            <NumberField id="snap-spacing" label="Cabinet spacing" value={snap.spacingMm} onCommit={(v) => v !== null && v >= 0 && updateSettings({ snap: { spacingMm: Math.round(v) } })} />
            <NumberField id="snap-threshold" label="Snap distance" value={snap.thresholdMm} onCommit={(v) => v !== null && v >= 0 && updateSettings({ snap: { thresholdMm: Math.round(v) } })} />
          </div>
        </FieldGroup>
      </div>
    </>
  );
}

export function LayoutProperties() {
  const doc = useLayoutEditor((s) => s.doc);
  const room = useLayoutEditor((s) => s.room);
  const selection = useLayoutEditor((s) => s.selection);
  const canEdit = useLayoutEditor((s) => s.canEdit);
  const issues = useMemo(() => (doc && room ? validateLayout(room, doc) : []), [doc, room]);
  if (!doc) return null;
  const cabinet = selection?.kind === "cabinet" ? doc.cabinets.find((c) => c.id === selection.id) : undefined;
  const top = selection?.kind === "countertop" ? doc.countertops.find((t) => t.id === selection.id) : undefined;

  return (
    <aside aria-label="Properties" className="w-80 shrink-0 overflow-y-auto border-l bg-background">
      {cabinet ? (
        <CabinetProperties key={cabinet.id} cabinet={cabinet} issues={issuesOf(issues, cabinet.id)} disabled={!canEdit} />
      ) : top ? (
        <CountertopProperties key={top.id} top={top} issues={issuesOf(issues, top.id)} disabled={!canEdit} />
      ) : (
        <Overview issues={issues} disabled={!canEdit} />
      )}
    </aside>
  );
}
