"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { applyHardware } from "@/lib/hardware/apply";
import { handleChoiceOf } from "@/lib/hardware/choose";
import type { HandleStyle } from "@/lib/hardware/options";
import { cn } from "@/lib/utils";

import { picksOfGroup, type MaterialGroup } from "../../editor/design-changes";
import { useLayoutEditor } from "../../editor/layout-store";
import type { LayoutDocument, MaterialPick } from "../../layout/types";
import { isMaterialValidFor } from "../../materials/validity";
import { MaterialChooser } from "./kitchen-materials";

const GROUPS: { id: MaterialGroup; label: string }[] = [
  { id: "fronts", label: "Të gjitha frontet" },
  { id: "drawers", label: "Vetëm sirtarët" },
  { id: "upper", label: "Vetëm lart" },
  { id: "worktop", label: "Banaku" },
];

/** Boards chosen for the whole room at once, not picked in 3D. */
const BOARD_ROWS = {
  sides: { label: "Anësoret e dukshme", hint: "Zgjidh materialin e anësoreve të kutive.", role: "body" },
  plinth: { label: "Bazamenti", hint: "Zgjidh materialin e bazamentit.", role: "plinth" },
} as const;

const HANDLE_CHIPS: { style: HandleStyle; label: string }[] = [
  { style: "gola", label: "Gola" },
  { style: "bar", label: "Shufër" },
  { style: "knob", label: "Pullë" },
];

function pickName(doc: LayoutDocument, pick: MaterialPick) {
  if (pick.kind === "countertop") return doc.countertops.find((t) => t.id === pick.id)?.name ?? "Banaku";
  const name = doc.cabinets.find((c) => c.id === pick.id)?.name ?? "Kutia";
  return pick.kind === "part" ? `${name} · ${pick.part === "front" ? "frontet" : "trupi"}` : name;
}

/** "Zgjidh shpejt": a whole group of parts selected at once; the bottom bar then applies the material. */
export function MaterialGroups({ doc, disabled }: { doc: LayoutDocument; disabled: boolean }) {
  const catalog = useLayoutEditor((s) => s.catalog);
  const setMaterialSelection = useLayoutEditor((s) => s.setMaterialSelection);
  const setRoomMaterial = useLayoutEditor((s) => s.setRoomMaterial);
  const picks = useLayoutEditor((s) => s.materialSelection);
  const [board, setBoard] = useState<keyof typeof BOARD_ROWS | null>(null);
  const row = board ? BOARD_ROWS[board] : null;
  const applyBoard = (materialId: string) => {
    if (board === "plinth") setRoomMaterial("plinth", materialId);
    else
      useLayoutEditor.getState().apply((d) => ({
        ...d,
        cabinets: d.cabinets.map((c) => ({ ...c, config: { ...c.config, materials: { ...c.config.materials, side: materialId } } })),
      }));
    setBoard(null);
  };
  const handled = doc.cabinets.find((c) => handleChoiceOf({ config: c.config }));
  const handle = (handled && handleChoiceOf({ config: handled.config })) ?? null;

  return (
    <>
      {picks.length > 0 && (
        <section aria-label="Të zgjedhura" className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Të zgjedhura</h2>
            <Button type="button" variant="ghost" className="h-11" onClick={() => useLayoutEditor.getState().clearMaterialSelection()}>
              Pastro
            </Button>
          </div>
          <ul className="flex flex-wrap gap-1.5">
            {picks.map((p) => (
              <li key={`${p.kind}:${p.id}:${p.kind === "part" ? p.part : ""}`} className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-primary">
                {pickName(doc, p)}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Zgjidh shpejt" className="grid gap-2">
        <h2 className="text-sm font-semibold">Zgjidh shpejt</h2>
        <div className="grid grid-cols-2 gap-1.5">
          {GROUPS.map((g) => (
            <Button key={g.id} type="button" variant="outline" className="h-11 rounded-xl" disabled={disabled} onClick={() => setMaterialSelection(picksOfGroup(doc, g.id))}>
              {g.label}
            </Button>
          ))}
          {(Object.keys(BOARD_ROWS) as (keyof typeof BOARD_ROWS)[]).map((key) => (
            <Button key={key} type="button" variant="outline" className="h-11 rounded-xl" disabled={disabled} onClick={() => setBoard(key)}>
              {BOARD_ROWS[key].label}
            </Button>
          ))}
        </div>
      </section>

      <section aria-label="Dorezat" className="grid gap-2">
        <h2 className="text-sm font-semibold">Dorezat</h2>
        <div className="flex flex-wrap gap-1.5">
          {HANDLE_CHIPS.map((c) => (
            <button
              key={c.style}
              type="button"
              aria-pressed={handle?.style === c.style}
              disabled={disabled}
              onClick={() => useLayoutEditor.getState().apply((d) => applyHardware(d, { handle: { style: c.style } }))}
              className={cn("min-h-11 rounded-full border px-4 text-sm font-semibold disabled:opacity-50", handle?.style === c.style && "border-2 border-primary bg-accent text-primary")}
            >
              {c.label}
            </button>
          ))}
        </div>
      </section>

      <Sheet open={board !== null} onOpenChange={(open) => !open && setBoard(null)}>
        <SheetContent className="w-full gap-3 sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{row?.label} · gjithë dhoma</SheetTitle>
            <SheetDescription>{row?.hint}</SheetDescription>
          </SheetHeader>
          {row && (
            <MaterialChooser
              key={board}
              catalog={catalog}
              accepts={(m) => isMaterialValidFor(row.role, m)}
              value={board === "plinth" ? (doc.materialDefaults?.plinth ?? null) : (doc.cabinets[0]?.config.materials.side ?? null)}
              onPick={applyBoard}
            />
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
