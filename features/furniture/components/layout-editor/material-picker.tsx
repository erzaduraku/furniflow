"use client";

import { Check, Search } from "lucide-react";
import { useState } from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { findMaterial, groupOf, searchMaterials, type CatalogMaterial, type MaterialCatalog, type MaterialGroup } from "../../materials/catalog";
import { surfaceOfCategory, type SurfaceType } from "../../visualization/finishes";

const SURFACE_LABELS: Record<SurfaceType, string> = {
  melamine: "Melamine surface",
  wood: "Wood grain",
  mdf: "Matte board",
  lacquer: "Lacquered",
  stone: "Stone",
  glass: "Glass (transparent)",
  metal: "Metal",
  ceramic: "Ceramic",
};

/**
 * Thumbnail of a catalog material: its texture image when the catalog has one, otherwise its catalog colour (labelled
 * as colour only). Glass is drawn over a checkerboard to show its transparency.
 */
export function MaterialSwatch({ material, color, className }: { material: CatalogMaterial | null; color?: string | null; className?: string }) {
  if (!material && !color) {
    return <span className={cn("block rounded border bg-[repeating-linear-gradient(45deg,#e5e7eb,#e5e7eb_4px,#fff_4px,#fff_8px)]", className)} aria-hidden />;
  }
  const glass = material && surfaceOfCategory(material.category) === "glass";
  const fill = color ?? material!.color;
  return (
    <span
      className={cn("relative block overflow-hidden rounded border", glass && "bg-[conic-gradient(#d4d4d4_25%,#fff_0_50%,#d4d4d4_0_75%,#fff_0)] bg-[length:10px_10px]", className)}
      aria-hidden
    >
      <span
        className="absolute inset-0"
        style={
          material?.textureUrl
            ? { backgroundImage: `url(${material.textureUrl})`, backgroundSize: "cover", ...(color ? { backgroundColor: color, backgroundBlendMode: "multiply" } : {}) }
            : { backgroundColor: fill, opacity: glass ? 0.45 : 1 }
        }
      />
    </span>
  );
}

function money(value: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

export function MaterialDetails({ catalog, material }: { catalog: MaterialCatalog; material: CatalogMaterial }) {
  const group = catalog.categories.find((c) => c.id === groupOf(material))?.label;
  const rows: [string, string][] = [
    ["Manufacturer", material.manufacturer ?? "—"],
    ["Product code", material.productCode ?? "—"],
    ["Group", `${group ?? "—"} (${material.category})`],
    ["Colour", material.textureUrl ? "From texture image" : material.color],
    ["Finish", `${SURFACE_LABELS[surfaceOfCategory(material.category)]}, roughness ${material.roughness.toFixed(2)}`],
    ["Thickness", material.thicknessMm ? `${material.thicknessMm} mm` : "—"],
    ["Sheet size", material.sheet ? `${material.sheet.lengthMm} × ${material.sheet.widthMm} mm${material.hasGrain ? ", with grain" : ""}` : "—"],
    ["Texture", material.textureUrl ? "Supplier image" : "None in catalog (3D uses a generic surface pattern)"],
  ];
  if (material.prices.length > 0) rows.push(["Price", material.prices.map((p) => `${money(p.unitCost, p.currency)} / ${p.unit}`).join(", ")]);
  return (
    <div className="grid gap-2 rounded-md bg-muted/50 p-2 text-xs">
      <div className="flex items-center gap-2">
        <MaterialSwatch material={material} className="size-12 shrink-0" />
        <div className="min-w-0">
          <p className="truncate font-medium">{material.name}</p>
          {material.source === "preview" && <p className="text-muted-foreground">Preview finish: appearance only, not a catalog product.</p>}
        </div>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="min-w-0 break-words">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * Visual material browser: search, groups with counts, thumbnail grid. `value` is the applied material, `highlight`
 * the one being previewed; `onPick(null)` clears the selection.
 */
export function MaterialPicker({
  catalog,
  value,
  highlight,
  onPick,
  disabled,
  allowNone = true,
}: {
  catalog: MaterialCatalog;
  value: string | null;
  highlight?: string | null;
  onPick: (id: string | null) => void;
  disabled: boolean;
  allowNone?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<MaterialGroup | null>(null);
  const results = searchMaterials(catalog, query, group);
  const counts = new Map<MaterialGroup, number>();
  for (const m of catalog.materials) counts.set(groupOf(m), (counts.get(groupOf(m)) ?? 0) + 1);
  const shown = findMaterial(catalog, highlight === undefined ? value : highlight);

  const tile = (id: string | null, label: string, material: CatalogMaterial | null) => {
    const applied = value === id;
    const previewed = highlight !== undefined && highlight === id && !applied;
    return (
      <li key={id ?? "none"}>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onPick(id)}
          aria-pressed={applied}
          title={label}
          className={cn(
            "group relative grid w-full gap-1 rounded-md border p-1 text-left text-[11px] leading-tight hover:bg-muted disabled:opacity-50",
            applied && "border-primary",
            previewed && "border-amber-500 ring-2 ring-amber-500/40",
          )}
        >
          <MaterialSwatch material={material} className="aspect-square w-full" />
          <span className="line-clamp-2 min-h-[2lh]">{label}</span>
          {applied && (
            <span className="absolute top-1.5 right-1.5 rounded-full bg-primary p-0.5 text-primary-foreground">
              <Check className="size-3" aria-hidden />
            </span>
          )}
        </button>
      </li>
    );
  };

  return (
    <div className="grid gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute top-2 left-2 size-4 text-muted-foreground" aria-hidden />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, manufacturer, code" aria-label="Search materials" className="h-8 pl-8" />
      </div>
      <div role="group" aria-label="Material group" className="flex flex-wrap gap-1">
        {[{ id: null, label: "All", n: catalog.materials.length }, ...catalog.categories.map((c) => ({ ...c, n: counts.get(c.id) ?? 0 }))]
          .filter((c) => c.id !== "other" || c.n > 0)
          .map((c) => (
            <button
              key={c.id ?? "all"}
              type="button"
              aria-pressed={group === c.id}
              disabled={c.n === 0}
              onClick={() => setGroup(c.id)}
              className={cn(
                "rounded-full border px-2 py-0.5 text-[11px] hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40",
                group === c.id && "border-primary bg-primary/10 font-medium",
              )}
            >
              {c.label} <span className="text-muted-foreground tabular-nums">{c.n}</span>
            </button>
          ))}
      </div>
      <ul className="grid max-h-72 grid-cols-3 gap-1.5 overflow-y-auto pr-0.5" aria-label="Materials">
        {allowNone && !query && !group && tile(null, "Not selected", null)}
        {results.map((m) => tile(m.id, m.name, m))}
        {results.length === 0 && <li className="col-span-3 p-2 text-xs text-muted-foreground">No material matches.</li>}
      </ul>
      {shown && <MaterialDetails catalog={catalog} material={shown} />}
      {!catalog.isComplete && (
        <p className="text-xs text-muted-foreground">
          The materials catalog has no products yet, so only the preview finishes are listed. Add rows to the materials table to show manufacturers, codes,
          textures and prices here.
        </p>
      )}
    </div>
  );
}
