"use client";

import { Check, Search } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { findMaterial, searchMaterials, type MaterialCatalog } from "../../materials/catalog";

/** Search, category filter and swatches of the material catalog; `onPick(null)` clears the selection. */
export function MaterialPicker({ catalog, value, onPick, disabled }: { catalog: MaterialCatalog; value: string | null; onPick: (id: string | null) => void; disabled: boolean }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const results = searchMaterials(catalog, query, category);
  const current = findMaterial(catalog, value);

  return (
    <div className="grid gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute top-2 left-2 size-4 text-muted-foreground" aria-hidden />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search materials" aria-label="Search materials" className="h-8 pl-8" />
      </div>
      <div role="group" aria-label="Material category" className="flex flex-wrap gap-1">
        <Button type="button" size="xs" variant={category === null ? "secondary" : "ghost"} aria-pressed={category === null} onClick={() => setCategory(null)}>
          All
        </Button>
        {catalog.categories.map((c) => (
          <Button key={c.id} type="button" size="xs" variant={category === c.id ? "secondary" : "ghost"} aria-pressed={category === c.id} onClick={() => setCategory(c.id)}>
            {c.label}
          </Button>
        ))}
      </div>
      <ul className="grid max-h-56 gap-1 overflow-y-auto" aria-label="Materials">
        <li>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onPick(null)}
            className={cn("flex w-full items-center gap-2 rounded-md border p-1.5 text-left text-xs hover:bg-muted disabled:opacity-50", value === null && "border-primary")}
          >
            <span className="size-7 shrink-0 rounded border bg-[repeating-linear-gradient(45deg,#e5e7eb,#e5e7eb_4px,#fff_4px,#fff_8px)]" aria-hidden />
            <span className="flex-1">Not selected (preview colour)</span>
            {value === null && <Check className="size-3.5" aria-hidden />}
          </button>
        </li>
        {results.map((m) => (
          <li key={m.id}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPick(m.id)}
              className={cn("flex w-full items-center gap-2 rounded-md border p-1.5 text-left text-xs hover:bg-muted disabled:opacity-50", value === m.id && "border-primary")}
            >
              <span
                className="size-7 shrink-0 rounded border"
                style={m.textureUrl ? { backgroundImage: `url(${m.textureUrl})`, backgroundSize: "cover" } : { backgroundColor: m.color }}
                aria-hidden
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{m.name}</span>
                <span className="block truncate text-muted-foreground">
                  {[catalog.categories.find((c) => c.id === m.category)?.label, m.manufacturer, m.productCode].filter(Boolean).join(" · ")}
                </span>
              </span>
              {value === m.id && <Check className="size-3.5" aria-hidden />}
            </button>
          </li>
        ))}
        {results.length === 0 && <li className="p-2 text-xs text-muted-foreground">No material matches.</li>}
      </ul>
      {current && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 rounded-md bg-muted/50 p-2 text-xs">
          <dt className="text-muted-foreground">Selected</dt>
          <dd className="font-medium">{current.name}</dd>
          <dt className="text-muted-foreground">Manufacturer</dt>
          <dd>{current.manufacturer ?? "—"}</dd>
          <dt className="text-muted-foreground">Product code</dt>
          <dd>{current.productCode ?? "—"}</dd>
          <dt className="text-muted-foreground">Colour</dt>
          <dd className="font-mono">{current.color}</dd>
        </dl>
      )}
      {!catalog.isComplete && (
        <p className="text-xs text-muted-foreground">Preview finishes only: the materials module (manufacturer, products, textures) is not available yet.</p>
      )}
    </div>
  );
}
