"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { Chip, designButton, Hint } from "@/components/layout/design";
import { Input } from "@/components/ui/input";
import { codeLabel } from "@/features/manufacturing/labels";
import { readRows } from "@/lib/import/read-rows";
import { cn } from "@/lib/utils";

import { addMaterials } from "../actions";
import { SETTINGS_LABELS } from "../labels";
import { isMaterialReady, MATERIAL_CATEGORIES, materialKind, readMaterialRows, type MaterialImport, type NewMaterial } from "../materials";
import type { SettingsMaterial } from "../queries";
import { Field, FIELD } from "./settings-cards";

const L = SETTINGS_LABELS.materials;
const CELL = "px-1.5 py-3 first:pl-4.5 last:pr-4.5";

/** The firm's materials with "+ Shto material" and "Importo nga Excel". */
export function MaterialsCard({ materials }: { materials: SettingsMaterial[] }) {
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [adding, setAdding] = useState(false);
  const [found, setFound] = useState<MaterialImport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = (list: NewMaterial[], done: () => void) =>
    startTransition(async () => {
      setError(null);
      const result = await addMaterials(list);
      if (!result.ok) return setError(result.error);
      done();
      router.refresh();
    });

  const choose = async (chosen: File | undefined) => {
    setError(null);
    setFound(null);
    if (!chosen) return;
    try {
      const read = readMaterialRows(await readRows(chosen), materials.map((m) => m.name));
      if (read) setFound(read);
      else setError(L.noNameColumn);
    } catch {
      setError(L.unreadable);
    }
  };

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const number = (key: string) => (data.get(key) ? Number(String(data.get(key)).replace(",", ".")) : null);
    save(
      [
        {
          name: String(data.get("name")),
          category: String(data.get("category")) as NewMaterial["category"],
          lengthMm: number("length"),
          widthMm: number("width"),
          thicknessMm: number("thickness"),
          hasGrain: data.get("grain") === "on",
        },
      ],
      () => setAdding(false),
    );
  };

  return (
    <section className="min-w-0 overflow-hidden rounded-card border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-4.5 py-3.5">
        <h2 className="font-bold">{L.title}</h2>
        <div className="flex flex-wrap gap-2">
          <input ref={file} type="file" accept=".xlsx,.csv" className="hidden" aria-label={L.import} onChange={(e) => (void choose(e.target.files?.[0]), (e.target.value = ""))} />
          <button type="button" className={designButton("secondary")} onClick={() => file.current?.click()}>
            {L.import}
          </button>
          <button type="button" aria-expanded={adding} className={designButton("primary", "gap-1.5")} onClick={() => setAdding(!adding)}>
            <Plus aria-hidden className="size-4" />
            {L.add}
          </button>
        </div>
      </div>

      {adding && (
        <form onSubmit={submit} className="mx-4.5 mb-4 grid gap-3 rounded-lg bg-surface-2/60 p-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={L.columns.name}>
            <Input name="name" required maxLength={200} className={FIELD} />
          </Field>
          <Field label={L.columns.category}>
            <select name="category" className={`${FIELD} w-full border`}>
              {MATERIAL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {codeLabel(c)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={L.thickness}>
            <Input name="thickness" inputMode="decimal" pattern="\d+([.,]\d+)?" className={FIELD} />
          </Field>
          <Field label={L.length}>
            <Input name="length" type="number" min={1} max={10000} step={1} className={FIELD} />
          </Field>
          <Field label={L.width}>
            <Input name="width" type="number" min={1} max={10000} step={1} className={FIELD} />
          </Field>
          <label className="flex min-h-11 items-center gap-2.5 self-end text-sm font-semibold text-ink-2">
            <input type="checkbox" name="grain" className="size-5 accent-primary" />
            {L.grain}
          </label>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
            <button type="submit" disabled={pending} className={designButton()}>
              {pending ? L.saving : L.save}
            </button>
            <button type="button" onClick={() => setAdding(false)} className={designButton("secondary")}>
              {L.cancel}
            </button>
          </div>
        </form>
      )}

      {found && (
        <div className="mx-4.5 mb-4 space-y-3 rounded-lg bg-surface-2/60 p-4 text-sm">
          <p className="font-semibold">{L.found(found.materials.length, found.known)}</p>
          <ul className="divide-y divide-line-soft">
            {found.materials.slice(0, 8).map((m) => (
              <li key={m.name} className="flex flex-wrap justify-between gap-x-4 py-1.5">
                <span>{m.name}</span>
                <span className="text-muted-foreground">{[codeLabel(m.category), L.size(m.lengthMm, m.widthMm), L.mm(m.thicknessMm), ...(m.hasGrain ? [L.withGrain] : [])].join(" · ")}</span>
              </li>
            ))}
          </ul>
          {found.errors.length > 0 && <p className="text-attention-foreground">{L.badRows(found.errors.map((e) => e.row))}</p>}
          <div className="flex gap-2">
            <button type="button" disabled={pending || found.materials.length === 0} onClick={() => save(found.materials, () => setFound(null))} className={designButton()}>
              {pending ? L.saving : L.importAll}
            </button>
            <button type="button" onClick={() => setFound(null)} className={designButton("secondary")}>
              {L.cancel}
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="px-4.5 pb-4 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] table-fixed text-left text-sm">
          <thead className="text-xs tracking-[0.03em] text-muted-foreground uppercase">
            <tr>
              {Object.entries(L.columns).map(([key, label]) => (
                <th key={key} scope="col" className={cn(CELL, "py-2 font-semibold", key === "name" && "w-[36%]", key === "state" && "w-[146px]")}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {materials.map((m) => {
              const ready = isMaterialReady(m);
              return (
                <tr key={m.id} className="border-t border-line-soft">
                  <td className={cn(CELL, "font-bold")}>{m.name}</td>
                  <td className={CELL}>{L.kinds[materialKind(m)]}</td>
                  <td className={cn(CELL, "whitespace-nowrap text-muted-foreground tabular-nums")}>{L.size(m.lengthMm, m.widthMm)}</td>
                  <td className={cn(CELL, "whitespace-nowrap tabular-nums")}>{L.mm(m.thicknessMm)}</td>
                  <td className={CELL}>
                    <Chip tone={ready ? "success" : "attention"}>{ready ? L.ready : L.incomplete}</Chip>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {materials.length === 0 && <Hint className="border-t border-line-soft px-4.5 py-3">{L.empty}</Hint>}
      </div>
    </section>
  );
}
