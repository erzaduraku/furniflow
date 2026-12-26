"use client";

import { useState } from "react";
import { ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { resolveMaterial, type RoomMaterialKey } from "@/engines/cabinet";
import { cn } from "@/lib/utils";

import { useLayoutEditor } from "../../editor/layout-store";
import { canApplyTo, partRoleOfSlot } from "../../layout/material-picks";
import { generateCached } from "../../layout/placement";
import type { LayoutDocument, MaterialPick } from "../../layout/types";
import { findMaterial, type CatalogMaterial, type MaterialCatalog } from "../../materials/catalog";
import { PICKER_TABS, isMaterialValidFor, pickerTabOf, thicknessMismatch, type PickerTabId } from "../../materials/validity";
import { MaterialSwatch } from "./material-picker";

const ROOM_ROWS: { key: RoomMaterialKey; label: string }[] = [
  { key: "front", label: "Frontet" },
  { key: "body", label: "Korpusi" },
  { key: "countertop", label: "Banaku" },
  { key: "handle", label: "Dorezat" },
  { key: "plinth", label: "Bazamenti" },
  { key: "wall", label: "Muri" },
  { key: "floor", label: "Dyshemeja" },
];

/**
 * Material grid with the tabs Iverica/MDF, Banaku, Pllaka (Evora), Metal. Only materials `accepts` allows are shown,
 * and tabs without any are hidden; a catalog thickness different from the board's is flagged (existing rule).
 */
export function MaterialChooser({
  catalog,
  accepts,
  value,
  boardThicknessMm = null,
  onPick,
  onClear,
}: {
  catalog: MaterialCatalog;
  accepts: (material: CatalogMaterial) => boolean;
  value: string | null;
  boardThicknessMm?: number | null;
  onPick: (materialId: string) => void;
  onClear?: () => void;
}) {
  const valid = catalog.materials.filter(accepts);
  const tabs = PICKER_TABS.filter((tab) => valid.some((m) => pickerTabOf(m) === tab.id));
  const current = findMaterial(catalog, value);
  const [tab, setTab] = useState<PickerTabId | null>(() => (current && pickerTabOf(current)) || tabs[0]?.id || null);
  const active = tabs.some((t) => t.id === tab) ? tab : (tabs[0]?.id ?? null);
  const shown = valid.filter((m) => pickerTabOf(m) === active);

  if (tabs.length === 0) return <p className="px-4 text-sm text-muted-foreground">Asnjë material i përshtatshëm për këtë zgjedhje.</p>;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-4">
      <div role="tablist" aria-label="Llojet e materialeve" className="flex border-b">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={t.id === active}
            onClick={() => setTab(t.id)}
            className={cn(
              "min-h-11 flex-1 border-b-2 px-2 text-sm font-semibold",
              t.id === active ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <ul role="tabpanel" className="grid min-h-0 grid-cols-3 gap-2.5 overflow-y-auto">
        {shown.map((m) => {
          const selected = m.id === value;
          const mismatch = thicknessMismatch(m, boardThicknessMm);
          return (
            <li key={m.id}>
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onPick(m.id)}
                className={cn(
                  "flex w-full flex-col gap-1 rounded-xl border bg-card p-1 text-left hover:border-primary",
                  selected && "border-primary ring-[3px] ring-primary",
                )}
              >
                <MaterialSwatch material={m} className="h-16 w-full rounded-lg" />
                <span className="line-clamp-2 px-0.5 text-xs font-medium">{m.name}</span>
                <span className={cn("px-0.5 text-[11px] tabular-nums", mismatch ? "font-semibold text-attention-foreground" : "text-muted-foreground")}>
                  {m.thicknessMm ? `${m.thicknessMm} mm` : "—"}
                  {mismatch && <span className="sr-only"> (ndryshon nga trashësia e pllakës)</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {boardThicknessMm != null && shown.some((m) => thicknessMismatch(m, boardThicknessMm)) && (
        <p className="text-xs text-attention-foreground">Trashësia e shënuar ndryshon nga pllaka ({boardThicknessMm} mm): prodhimi do ta shënojë.</p>
      )}
      {onClear && value && (
        <Button type="button" variant="outline" className="h-11 rounded-lg" onClick={onClear}>
          Hiq zgjedhjen
        </Button>
      )}
    </div>
  );
}

/** "Materialet e kuzhinës": room-wide defaults; a cabinet or part with its own material keeps it. */
export function KitchenMaterials({ doc, disabled }: { doc: LayoutDocument; disabled: boolean }) {
  const catalog = useLayoutEditor((s) => s.catalog);
  const setRoomMaterial = useLayoutEditor((s) => s.setRoomMaterial);
  const [open, setOpen] = useState<RoomMaterialKey | null>(null);
  const defaults = doc.materialDefaults ?? {};
  const row = ROOM_ROWS.find((r) => r.key === open);

  return (
    <section aria-labelledby="kitchen-materials" className="grid gap-2">
      <h2 id="kitchen-materials" className="text-sm font-semibold">
        Materialet e kuzhinës
      </h2>
      <ul className="grid gap-1">
        {ROOM_ROWS.map(({ key, label }) => {
          // What the room shows today: the room default, else the workshop board (body) or nothing chosen yet.
          const effective = defaults[key] ?? (key === "body" ? resolveMaterial({ part: "body" }, null, defaults) : null);
          const material = findMaterial(catalog, effective);
          return (
            <li key={key}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => setOpen(key)}
                className="flex min-h-11 w-full items-center gap-3 rounded-lg border bg-card px-2 text-left hover:bg-muted disabled:opacity-60"
              >
                <MaterialSwatch material={material} className="size-8 shrink-0 rounded-md" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{label}</span>
                  <span className="block truncate text-xs text-muted-foreground">{material?.name ?? "Pa zgjedhur"}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">Vlen për gjithë dhomën. Kabinetet ose pjesët me materialin e tyre e mbajnë atë.</p>

      <Sheet open={open !== null} onOpenChange={(next) => !next && setOpen(null)}>
        <SheetContent className="w-full gap-3 sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{row ? `${row.label} · gjithë dhoma` : "Materiali"}</SheetTitle>
            <SheetDescription>Zgjidh materialin; shfaqen vetëm ato që i përshtaten kësaj pjese.</SheetDescription>
          </SheetHeader>
          {open && (
            <MaterialChooser
              key={open}
              catalog={catalog}
              accepts={(m) => isMaterialValidFor(open, m)}
              value={defaults[open] ?? null}
              onPick={(id) => {
                setRoomMaterial(open, id);
                setOpen(null);
              }}
              onClear={() => {
                setRoomMaterial(open, null);
                setOpen(null);
              }}
            />
          )}
        </SheetContent>
      </Sheet>
    </section>
  );
}

/** Board thickness the picks share (countertops, or the generated front/body boards), for the thickness rule. */
function sharedThickness(doc: LayoutDocument, picks: MaterialPick[]): number | null {
  const values = new Set<number>();
  for (const pick of picks) {
    if (pick.kind === "countertop") {
      const top = doc.countertops.find((t) => t.id === pick.id);
      if (top) values.add(top.thicknessMm);
      continue;
    }
    const cabinet = doc.cabinets.find((c) => c.id === pick.id);
    const result = cabinet ? generateCached(cabinet.config, doc.materialDefaults) : null;
    if (!result?.ok) continue;
    for (const part of result.cabinet.parts) {
      const role = partRoleOfSlot(part.materialSlot);
      if (role && (pick.kind === "cabinet" || role === pick.part)) values.add(part.thickness);
    }
  }
  return values.size === 1 ? [...values][0]! : null;
}

/** Bottom bar of the canvas: "N të zgjedhura · Zgjidh materialin · Pastro" while something is picked. */
export function MaterialSelectionBar() {
  const doc = useLayoutEditor((s) => s.doc);
  const catalog = useLayoutEditor((s) => s.catalog);
  const picks = useLayoutEditor((s) => s.materialSelection);
  const canEdit = useLayoutEditor((s) => s.canEdit);
  const [open, setOpen] = useState(false);
  if (!doc || picks.length === 0) return null;

  const pick = (materialId: string) => {
    const s = useLayoutEditor.getState();
    const { applied, skipped } = s.applyMaterialToSelection(materialId);
    const name = findMaterial(catalog, materialId)?.name ?? materialId;
    if (applied > 0) s.setNotice(skipped > 0 ? `${name} u vendos te ${applied}; ${skipped} nuk e pranojnë këtë material.` : `${name} u vendos te ${applied} të zgjedhura.`);
    setOpen(false);
  };

  return (
    <>
      <div className="pointer-events-auto absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-xl border bg-background/95 p-2 pl-4 shadow-lg">
        <span className="text-sm font-semibold" aria-live="polite">
          {picks.length} të zgjedhura
        </span>
        <span className="hidden text-xs text-muted-foreground lg:inline">· Ctrl + klik shto / hiq · Shift + klik gjithë kabineti · Esc pastro</span>
        <Button type="button" className="h-11 rounded-lg" disabled={!canEdit} onClick={() => setOpen(true)}>
          Zgjidh materialin
        </Button>
        <Button type="button" variant="outline" className="h-11 rounded-lg" onClick={() => useLayoutEditor.getState().clearMaterialSelection()}>
          Pastro
        </Button>
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full gap-3 sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Zgjidh materialin</SheetTitle>
            <SheetDescription>Vendoset vetëm te {picks.length} të zgjedhurat; pjesa tjetër e dhomës mbetet si është.</SheetDescription>
          </SheetHeader>
          {open && (
            <MaterialChooser catalog={catalog} accepts={(m) => picks.every((p) => canApplyTo(p, m))} value={null} boardThicknessMm={sharedThickness(doc, picks)} onPick={pick} />
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
