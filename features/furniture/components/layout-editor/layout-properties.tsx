"use client";

import { AlertCircle, Check, Eye, EyeOff, Factory, Layers, RotateCcw, RotateCw, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CABINET_DEFINITIONS,
  isFloatingShelf,
  MATERIAL_FALLBACK,
  materialQuantities,
  resolveFinishColor,
  resolveMaterial,
  WORKSHOP_EDGE_BANDING,
  type CabinetPart,
  type MaterialSlot,
} from "@/engines/cabinet";
import { formatMm } from "@/features/rooms/format";
import { TERMS } from "@/lib/i18n/terms";
import { cn } from "@/lib/utils";

import { rememberRecentColor } from "../../editor/color-memory";
import { useLayoutEditor } from "../../editor/layout-store";
import { partName } from "../../engine-text";
import { CABINET_TYPE_LABELS, EDGE_POSITION_LABELS, EDITOR_LABELS, SLOT_LABELS } from "../../labels";
import { setFinish, updateCountertop, WHOLE_CABINET_SLOTS, type MaterialTarget } from "../../layout/ops";
import { cabinetExtents, generateCached } from "../../layout/placement";
import type { Countertop, LayoutIssue, PlacedCabinet, RoomObject } from "../../layout/types";
import { findMaterial } from "../../materials/catalog";
import { getCatalogObject, objectSize, OBJECT_CATEGORIES } from "../../objects/catalog";
import { ConfigPanel } from "../config-panel";
import { FieldGroup, NumberField } from "../config-fields";
import { CeilingExtensionPanel } from "./ceiling-extension-panel";
import { ColorPicker } from "./color-picker";
import { MaterialPicker, MaterialSwatch } from "./material-picker";

/** Order of the component list in the Materials & Colors tab. */
const SLOT_ORDER: MaterialSlot[] = ["body", "side", "front", "door", "drawerFront", "shelf", "back", "handle", "drawerBox", "drawerBottom"];
const targetLabel = (t: MaterialTarget) => (t === "edgeBanding" ? TERMS.edgeBanding : SLOT_LABELS[t]);

function Issues({ issues }: { issues: LayoutIssue[] }) {
  if (issues.length === 0) return null;
  return (
    <div role="alert" className="mx-3 mt-3 rounded-md border border-destructive/30 bg-destructive/5 p-2 text-xs">
      <p className="mb-1 flex items-center gap-1.5 font-medium text-destructive">
        <AlertCircle className="size-3.5" aria-hidden /> {issues.length === 1 ? "1 problem" : `${issues.length} probleme`} (nuk ruhet derisa të rregullohet)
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
        Emri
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
    <FieldGroup title="Pozicioni (mm)">
      <div className="grid grid-cols-2 gap-2">
        <NumberField id="pl-x" label="X (këndi prapa majtas)" value={p.xMm} disabled={disabled} onCommit={set("xMm")} />
        <NumberField id="pl-y" label="Y (këndi prapa majtas)" value={p.yMm} disabled={disabled} onCommit={set("yMm")} />
        <NumberField id="pl-elevation" label="Lartësia nga dyshemeja" value={p.elevationMm} disabled={disabled} onCommit={set("elevationMm")} />
        <NumberField id="pl-rotation" label="Rrotullimi (°, si akrepat e orës)" value={p.rotationDeg} step={0.5} disabled={disabled} onCommit={(v) => v !== null && setCabinetPlacement(cabinet.id, { rotationDeg: ((v % 360) + 360) % 360 })} />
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
          Lejo mbivendosjen me mobilie të tjera <span className="text-muted-foreground">(përjashtim i qëllimshëm; muret dhe hapjet kontrollohen gjithsesi)</span>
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
          Pamja e ndarë
        </Label>
        <input id="explode" type="range" min={0} max={1} step={0.05} value={inspect.explode} onChange={(e) => setInspect({ explode: Number(e.target.value) })} className="flex-1" />
      </div>
      <div className="flex gap-1">
        <Button type="button" size="xs" variant="ghost" onClick={() => setInspect({ hidden: [] })} disabled={inspect.hidden.length === 0}>
          Shfaq të gjitha
        </Button>
        <Button type="button" size="xs" variant="ghost" onClick={() => setInspect({ hidden: parts.filter((p) => p.group === "fronts").map((p) => p.key) })}>
          Fshih frontet
        </Button>
      </div>
      <p className="text-muted-foreground">{parts.length} pjesë · gjatësia × gjerësia × trashësia (mm) · pozicioni matet nga këndi poshtë prapa majtas i kutisë</p>
      <ul className="grid gap-1">
        {parts.map((p) => {
          const hidden = inspect.hidden.includes(p.key);
          const active = inspect.partKey === p.key;
          const material = p.materialId ? (findMaterial(catalog, p.materialId)?.name ?? p.materialId) : p.kind === "hardware" ? (p.hardwareId ?? TERMS.hardware) : EDITOR_LABELS.notSelected;
          return (
            <li key={p.key} className={cn("flex items-start gap-1 rounded-md border p-1.5", active && "border-primary bg-primary/5", hidden && "opacity-50")}>
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setInspect({ partKey: active ? null : p.key })} aria-pressed={active}>
                <span className="block truncate font-medium">{partName(p.name)}</span>
                <span className="block text-muted-foreground tabular-nums">
                  {size(p)} · ×{p.quantity} · {material}
                </span>
                {active && (
                  <span className="block text-muted-foreground tabular-nums">
                    te x {Math.round(p.position.x)}, y {Math.round(p.position.y)}, z {Math.round(p.position.z)} · prerja {Math.round(p.cutLength)} × {Math.round(p.cutWidth)}
                  </span>
                )}
              </button>
              <Button type="button" size="icon-xs" variant="ghost" aria-label={hidden ? EDITOR_LABELS.showPart(partName(p.name)) : EDITOR_LABELS.hidePart(partName(p.name))} onClick={() => toggle(p.key)}>
                {hidden ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

type PendingFinish = { materialId?: string | null; color?: string | null };

function MaterialsTab({ cabinet, disabled }: { cabinet: PlacedCabinet; disabled: boolean }) {
  const catalog = useLayoutEditor((s) => s.catalog);
  const doc = useLayoutEditor((s) => s.doc);
  const partKey = useLayoutEditor((s) => s.inspect.partKey);
  const { setCabinetFinish, setPreview } = useLayoutEditor.getState();
  const result = generateCached(cabinet.config, doc?.materialDefaults);
  const parts = result.ok ? result.cabinet.parts : [];
  const present = new Set(parts.map((p) => p.materialSlot).filter((s): s is MaterialSlot => s !== null));
  const hasFronts = present.has("door") || present.has("drawerFront") || present.has("front");
  const targets: MaterialTarget[] = [
    ...SLOT_ORDER.filter((s) => s === "body" || present.has(s) || (s === "front" && hasFronts)),
    ...(parts.some((p) => p.edges.some((e) => e.band)) ? (["edgeBanding"] as const) : []),
  ];
  const inspected = parts.find((p) => p.key === partKey)?.materialSlot;
  const [target, setTarget] = useState<MaterialTarget>(inspected && targets.includes(inspected) ? inspected : "body");
  const [scope, setScope] = useState<"component" | "cabinet">("component");
  const [pending, setPending] = useState<PendingFinish>({});
  const applyTo: MaterialTarget[] = scope === "cabinet" && target !== "edgeBanding" ? WHOLE_CABINET_SLOTS : [target];
  const hasPending = pending.materialId !== undefined || pending.color !== undefined;

  // Live preview: the proposed finish is drawn in 3D (not saved, not in history) until applied or cancelled.
  useEffect(() => {
    setPreview(hasPending && doc ? setFinish(doc, cabinet.id, applyTo, pending) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- applyTo is derived from scope/target
  }, [hasPending, pending, doc, cabinet.id, scope, target, setPreview]);
  useEffect(() => () => setPreview(null), [setPreview]);

  const slot = target === "edgeBanding" ? null : target;
  const ownMaterial = cabinet.config.materials[target];
  const ownColor = slot ? (cabinet.config.colors[slot] ?? null) : null;
  const shownColor = pending.color !== undefined ? pending.color : ownColor;
  const confirm = () => {
    if (setCabinetFinish(cabinet.id, applyTo, pending) && pending.color) rememberRecentColor(pending.color);
    setPending({});
  };
  const pendingName =
    pending.materialId !== undefined ? (pending.materialId ? (findMaterial(catalog, pending.materialId)?.name ?? pending.materialId) : "Pa material") : null;

  return (
    <div className="grid gap-3 p-3 text-xs">
      <section className="grid gap-1" aria-label="Pjesët">
        <p className="font-medium">Pjesa</p>
        <ul className="grid gap-1">
          {targets.map((t) => {
            const s = t === "edgeBanding" ? null : t;
            const effective = s ? resolveMaterial({ part: s }, cabinet.config, doc?.materialDefaults) : (cabinet.config.materials.edgeBanding ?? WORKSHOP_EDGE_BANDING);
            const color = s ? resolveFinishColor(cabinet.config, s) : null;
            const m = findMaterial(catalog, effective);
            const inherited = s && !cabinet.config.materials[s] && !cabinet.config.colors[s] && MATERIAL_FALLBACK[s];
            return (
              <li key={t}>
                <button
                  type="button"
                  onClick={() => {
                    setTarget(t);
                    setPending({});
                  }}
                  aria-pressed={target === t}
                  className={cn("flex w-full items-center gap-2 rounded-md border p-1.5 text-left hover:bg-muted", target === t && "border-primary bg-primary/5")}
                >
                  <MaterialSwatch material={m} color={color} className="size-7 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{targetLabel(t)}</span>
                    <span className="block truncate text-muted-foreground">
                      {inherited ? `Si te: ${SLOT_LABELS[inherited].toLowerCase()}` : (m?.name ?? (effective ? effective : EDITOR_LABELS.notSelected))}
                      {color && ` · ${color}`}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="text-muted-foreground">Banakët kanë materialin e vet: zgjidh banakun për ta ndryshuar.</p>
      </section>

      <section className="grid gap-1.5 rounded-md border p-2" aria-label="Vendose te">
        <p className="font-medium">Vendose te</p>
        <label className="flex items-center gap-2">
          <input type="radio" name="finish-scope" checked={scope === "component"} onChange={() => setScope("component")} />
          Pjesa e zgjedhur: {targetLabel(target)}
        </label>
        <label className={cn("flex items-start gap-2", target === "edgeBanding" && "opacity-50")}>
          <input type="radio" name="finish-scope" className="mt-0.5" disabled={target === "edgeBanding"} checked={scope === "cabinet"} onChange={() => setScope("cabinet")} />
          <span>
            E gjithë kutia <span className="text-muted-foreground">({WHOLE_CABINET_SLOTS.map((s) => SLOT_LABELS[s].toLowerCase()).join(", ")}; kutitë e sirtarëve dhe dorezat mbajnë të vetat)</span>
          </span>
        </label>
      </section>

      {hasPending && (
        <div role="status" className="grid gap-2 rounded-md border border-amber-500/50 bg-amber-500/10 p-2">
          <p>
            <span className="font-medium">Pamje paraprake në 3D:</span> {[pendingName, pending.color !== undefined && (pending.color ? `ngjyra ${pending.color}` : "ngjyra e materialit")].filter(Boolean).join(", ")} te{" "}
            {scope === "cabinet" && target !== "edgeBanding" ? "e gjithë kutia" : targetLabel(target).toLowerCase()}. Asgjë nuk ndryshon derisa ta aplikosh.
          </p>
          <div className="flex gap-1">
            <Button type="button" size="sm" disabled={disabled} onClick={confirm}>
              <Check aria-hidden /> Apliko
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setPending({})}>
              <X aria-hidden /> Anulo
            </Button>
          </div>
        </div>
      )}

      <section className="grid gap-1.5" aria-label="Materiali">
        <p className="font-medium">Materiali</p>
        <MaterialPicker
          catalog={catalog}
          value={scope === "component" ? ownMaterial : null}
          highlight={pending.materialId}
          disabled={disabled}
          onPick={(id) => setPending((p) => ({ ...p, materialId: id, color: p.color !== undefined ? p.color : null }))}
        />
      </section>

      {slot && (
        <section className="grid gap-1.5" aria-label="Ngjyra">
          <p className="font-medium">Ngjyra</p>
          <p className="text-muted-foreground">Ngjyra e zgjedhur lyhet ose llakohet mbi material dhe del në listën e prerjes.</p>
          <ColorPicker value={shownColor} disabled={disabled} onPick={(hex) => setPending((p) => ({ ...p, color: hex }))} />
        </section>
      )}
    </div>
  );
}

function ManufacturingTab({ cabinet }: { cabinet: PlacedCabinet }) {
  const catalog = useLayoutEditor((s) => s.catalog);
  const projectId = useLayoutEditor((s) => s.doc?.projectId);
  const roomMaterials = useLayoutEditor((s) => s.doc?.materialDefaults);
  const result = generateCached(cabinet.config, roomMaterials);
  if (!result.ok) return <p className="p-3 text-xs text-destructive">Konfigurimi nuk është i vlefshëm, prandaj nuk ka të dhëna prodhimi.</p>;
  const q = materialQuantities(result.cabinet);
  const name = (id: string | null) => (id ? (findMaterial(catalog, id)?.name ?? id) : EDITOR_LABELS.notSelected);
  const colors = (slot: MaterialSlot) => [...new Set(result.cabinet.parts.filter((p) => p.materialSlot === slot && p.finishColor).map((p) => p.finishColor!))];

  return (
    <div className="grid gap-3 p-3 text-xs">
      <section className="grid gap-1">
        <p className="font-medium">Pllakat (sipërfaqja neto, masat e gatshme)</p>
        <ul className="grid gap-1">
          {q.boards.map((b) => {
            const m = findMaterial(catalog, b.materialId);
            const mismatch = m?.thicknessMm != null && m.thicknessMm !== b.thickness;
            return (
              <li key={`${b.materialSlot}|${b.materialId}|${b.thickness}`} className="flex items-start gap-2 rounded-md border p-1.5">
                <MaterialSwatch material={m} color={colors(b.materialSlot)[0] ?? null} className="size-6 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">
                    {SLOT_LABELS[b.materialSlot]}: {name(b.materialId)}
                  </span>
                  <span className="block text-muted-foreground tabular-nums">
                    {b.thickness} mm · {b.parts} pjesë · {b.areaM2.toFixed(3)} m²{colors(b.materialSlot).length > 0 && ` · ngjyra ${colors(b.materialSlot).join(", ")}`}
                  </span>
                  {mismatch && <span className="block text-destructive">Trashësia në katalog është {m.thicknessMm} mm: prodhimi do ta shënojë.</span>}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
      {q.banding.length > 0 && (
        <section className="grid gap-1">
          <p className="font-medium">Kantimi</p>
          <ul className="grid gap-0.5 text-muted-foreground tabular-nums">
            {q.banding.map((b) => (
              <li key={`${b.materialId}|${b.thickness}`}>
                {name(b.materialId)} · {b.thickness} mm · {b.lengthM.toFixed(2)} m
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="rounded-md bg-muted/50 p-2 text-muted-foreground">
        <Factory className="mr-1 inline size-3.5" aria-hidden />
        Materialet dhe ngjyrat ruhen me kutinë. Lista e materialeve, planet e prerjes, kantimi, kostot dhe ofertat llogariten nga vendosja e ruajtur: pas një
        ndryshimi llogaritja e fundit e prodhimit shënohet e vjetruar dhe ofertat duan së pari rillogaritje.
        {projectId && (
          <>
            {" "}
            <Link href={`/projects/${projectId}/manufacturing`} className="underline">
              Hap prodhimin
            </Link>
          </>
        )}
      </p>
    </div>
  );
}

type Tab = "properties" | "materials" | "manufacturing" | "components";
const TAB_LABELS: Record<Tab, string> = { properties: "Vetitë", materials: "Materialet dhe ngjyrat", manufacturing: "Prodhimi", components: "Pjesët" };

export function CabinetProperties({ cabinet, issues, disabled }: { cabinet: PlacedCabinet; issues: LayoutIssue[]; disabled: boolean }) {
  const [tab, setTab] = useState<Tab>("properties");
  const { editConfig, renameCabinet } = useLayoutEditor.getState();
  const ext = cabinetExtents(cabinet.config);
  const def = CABINET_DEFINITIONS[cabinet.config.type];
  return (
    <>
      <div className="grid gap-1 border-b p-3">
        <p className="text-xs text-muted-foreground">{CABINET_TYPE_LABELS[def.id]}</p>
        <NameField key={cabinet.id} id="cab-name" value={cabinet.name} disabled={disabled} onCommit={(v) => renameCabinet(cabinet.id, v)} />
        <p className="text-xs text-muted-foreground tabular-nums">
          Gjithsej {formatMm(ext.width)} × {formatMm(ext.height)} × {formatMm(ext.depth)} (Gj × L × Th, me fronte)
        </p>
      </div>
      <Issues issues={issues} />
      <div role="tablist" aria-label="Kutia" className="flex flex-wrap gap-1 border-b px-3 py-1.5">
        {(Object.keys(TAB_LABELS) as Tab[]).map((t) => (
          <Button key={t} role="tab" type="button" size="xs" variant={tab === t ? "secondary" : "ghost"} aria-selected={tab === t} onClick={() => setTab(t)}>
            {TAB_LABELS[t]}
          </Button>
        ))}
      </div>
      {tab === "properties" && (
        <>
          <div className="px-3 pt-3">
            <PlacementFields cabinet={cabinet} disabled={disabled} />
            {def.category === "wall" && !isFloatingShelf(cabinet.config) && <CeilingExtensionPanel key={cabinet.id} cabinet={cabinet} disabled={disabled} />}
          </div>
          <ConfigPanel key={cabinet.id} config={cabinet.config} onChange={(edit) => editConfig(cabinet.id, edit)} disabled={disabled} hideMaterials />
        </>
      )}
      {tab === "materials" && <MaterialsTab cabinet={cabinet} disabled={disabled} />}
      {tab === "manufacturing" && <ManufacturingTab cabinet={cabinet} />}
      {tab === "components" && <ComponentList cabinet={cabinet} />}
    </>
  );
}

/** Countertop material with the same preview → apply/cancel flow as cabinets. */
function CountertopMaterial({ top, disabled }: { top: Countertop; disabled: boolean }) {
  const catalog = useLayoutEditor((s) => s.catalog);
  const doc = useLayoutEditor((s) => s.doc);
  const { editCountertop, setPreview } = useLayoutEditor.getState();
  const [pending, setPending] = useState<string | null | undefined>(undefined);
  useEffect(() => setPreview(pending !== undefined && doc ? updateCountertop(doc, top.id, (t) => ({ ...t, materialId: pending })) : null), [pending, doc, top.id, setPreview]);
  useEffect(() => () => setPreview(null), [setPreview]);
  return (
    <div className="grid gap-2 text-xs">
      {pending !== undefined && (
        <div role="status" className="grid gap-2 rounded-md border border-amber-500/50 bg-amber-500/10 p-2">
          <p>
            <span className="font-medium">Pamje paraprake në 3D:</span> {pending ? (findMaterial(catalog, pending)?.name ?? pending) : "Pa material"}. Asgjë nuk ndryshon derisa ta aplikosh.
          </p>
          <div className="flex gap-1">
            <Button
              type="button"
              size="sm"
              disabled={disabled}
              onClick={() => {
                editCountertop(top.id, (t) => ({ ...t, materialId: pending }));
                setPending(undefined);
              }}
            >
              <Check aria-hidden /> Apliko
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setPending(undefined)}>
              <X aria-hidden /> Anulo
            </Button>
          </div>
        </div>
      )}
      <MaterialPicker catalog={catalog} value={top.materialId} highlight={pending} disabled={disabled} onPick={setPending} />
    </div>
  );
}

export function CountertopProperties({ top, issues, disabled }: { top: Countertop; issues: LayoutIssue[]; disabled: boolean }) {
  const { editCountertop } = useLayoutEditor.getState();
  const int = (v: number | null) => (v === null ? null : Math.round(v));
  const field = (id: string, label: string, value: number, apply: (t: Countertop, v: number) => Countertop) => (
    <NumberField id={id} label={label} value={value} disabled={disabled} onCommit={(v) => int(v) !== null && editCountertop(top.id, (t) => apply(t, int(v)!))} />
  );
  return (
    <>
      <div className="grid gap-1 border-b p-3">
        <p className="text-xs text-muted-foreground">Banaku</p>
        <NameField key={top.id} id="top-name" value={top.name} disabled={disabled} onCommit={(v) => v.trim() && editCountertop(top.id, (t) => ({ ...t, name: v.trim().slice(0, 120) }))} />
      </div>
      <Issues issues={issues} />
      <div className="grid gap-3 p-3 text-sm">
        <FieldGroup title="Përmasat (mm)">
          <div className="grid grid-cols-3 gap-2">
            {field("top-length", "Gjatësia", top.lengthMm, (t, v) => ({ ...t, lengthMm: v }))}
            {field("top-depth", "Thellësia", top.depthMm, (t, v) => ({ ...t, depthMm: v }))}
            {field("top-thickness", "Trashësia", top.thicknessMm, (t, v) => ({ ...t, thicknessMm: v }))}
          </div>
        </FieldGroup>
        <FieldGroup title="Dalja jashtë (mm)">
          <div className="grid grid-cols-4 gap-2">
            {(["front", "back", "left", "right"] as const).map((side) =>
              field(`top-oh-${side}`, EDGE_POSITION_LABELS[side][0].toUpperCase() + EDGE_POSITION_LABELS[side].slice(1), top.overhang[side], (t, v) => ({ ...t, overhang: { ...t.overhang, [side]: v } })),
            )}
          </div>
        </FieldGroup>
        <FieldGroup title="Pozicioni (mm)">
          <div className="grid grid-cols-2 gap-2">
            {field("top-x", "X", top.placement.xMm, (t, v) => ({ ...t, placement: { ...t.placement, xMm: v } }))}
            {field("top-y", "Y", top.placement.yMm, (t, v) => ({ ...t, placement: { ...t.placement, yMm: v } }))}
            {field("top-elevation", "Lartësia e anës së poshtme", top.placement.elevationMm, (t, v) => ({ ...t, placement: { ...t.placement, elevationMm: v } }))}
          </div>
        </FieldGroup>
        <FieldGroup title="Materialet dhe ngjyrat">
          <CountertopMaterial top={top} disabled={disabled} />
        </FieldGroup>
      </div>
    </>
  );
}

const MOUNTING_LABELS = { floor: "Në dysheme", wall: "Në mur", ceiling: "Në tavan", "on-worktop": "Mbi banak", "built-in-niche": "Inkaso (në nishë)" } as const;

/** A fixed object: name, size from the catalog, position, rotation and the overlap exception. Not manufactured. */
export function ObjectProperties({ object, issues, disabled }: { object: RoomObject; issues: LayoutIssue[]; disabled: boolean }) {
  const { editObject, rotateSelected, deleteSelected } = useLayoutEditor.getState();
  const c = getCatalogObject(object.catalogId);
  const p = object.placement;
  const set = (key: "xMm" | "yMm" | "elevationMm") => (v: number | null) =>
    v !== null && editObject(object.id, (o) => (o.placement[key] === Math.round(v) ? o : { ...o, placement: { ...o.placement, [key]: Math.round(v) } }));
  const size = c ? objectSize(c) : null;
  return (
    <>
      <div className="grid gap-1 border-b p-3">
        <p className="text-xs text-muted-foreground">
          {c ? `${OBJECT_CATEGORIES.find((x) => x.id === c.category)?.label ?? ""} · ${MOUNTING_LABELS[c.mounting]}` : "Objekt i panjohur"}
        </p>
        <NameField key={object.id} id="object-name" value={object.name} disabled={disabled} onCommit={(v) => v.trim() && editObject(object.id, (o) => ({ ...o, name: v.trim().slice(0, 120) }))} />
        {size && (
          <p className="text-xs text-muted-foreground tabular-nums">
            {size.width} × {size.height} × {size.depth} mm
          </p>
        )}
      </div>
      <Issues issues={issues} />
      <div className="grid gap-3 p-3 text-sm">
        <FieldGroup title="Pozicioni (mm)">
          <div className="grid grid-cols-2 gap-2">
            <NumberField id="obj-x" label="X (origjina)" value={p.xMm} disabled={disabled} onCommit={set("xMm")} />
            <NumberField id="obj-y" label="Y (origjina)" value={p.yMm} disabled={disabled} onCommit={set("yMm")} />
            <NumberField id="obj-elevation" label="Lartësia e origjinës" value={p.elevationMm} disabled={disabled} onCommit={set("elevationMm")} />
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
            <input
              type="checkbox"
              className="mt-0.5"
              checked={object.allowOverlap}
              disabled={disabled}
              onChange={(e) => editObject(object.id, (o) => (o.allowOverlap === e.target.checked ? o : { ...o, allowOverlap: e.target.checked }))}
            />
            <span>
              Lejo mbivendosjen me mobilie të tjera <span className="text-muted-foreground">(përjashtim i qëllimshëm; muret dhe hapjet kontrollohen gjithsesi)</span>
            </span>
          </label>
        </FieldGroup>
        <p className="text-xs text-muted-foreground">Objekt vetëm për pamje: nuk hyn në listën e prerjes, BOM, pajisje apo ofertë.</p>
        <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={deleteSelected}>
          <X aria-hidden /> Fshi objektin
        </Button>
      </div>
    </>
  );
}
