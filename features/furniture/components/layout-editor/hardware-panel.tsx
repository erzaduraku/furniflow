"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { Chip, designButton, Hint } from "@/components/layout/design";
import { estimateKitchen, type KitchenEstimate, type KitchenPricing } from "@/features/kitchen/price";
import { lineTotal } from "@/features/quotations/pricing/engine";
import { applyHardware, choicesOf, type HardwarePatch } from "@/lib/hardware/apply";
import { handleChoiceOf } from "@/lib/hardware/choose";
import {
  HANDLE_FINISH_IDS, HANDLE_FINISH_OPTIONS, HANDLE_OPTIONS, HANDLE_STYLES,
  HINGE_OPTIONS, HINGE_TYPES, LEG_OPTIONS, LEG_TYPES, PLINTH_FINISHES, PLINTH_OPTIONS, RUNNER_LOADS, RUNNER_OPTIONS, RUNNER_TYPES,
  type HardwareStyle,
} from "@/lib/hardware/options";
import { UNIT_LABELS, type PriceUnit } from "@/lib/hardware/price-item";
import { add, dec, formatMoney, formatQuantity, toFixed } from "@/lib/money/decimal";
import { cn } from "@/lib/utils";

import { useLayoutEditor } from "../../editor/layout-store";
import type { LayoutDocument } from "../../layout/types";
import { HandlePreview } from "./handle-preview";

type Slot = "handle" | "runner" | "hinge" | "legs";

const TABS: { id: Slot; label: string; category: string }[] = [
  { id: "handle", label: "Doreza", category: "handle" },
  { id: "runner", label: "Shina", category: "runner" },
  { id: "hinge", label: "Mentesha", category: "hinge" },
  { id: "legs", label: "Këmbë", category: "legs" },
];

/** Customer total of one hardware category (or all hardware); null when any line has no price. */
function hardwareTotal(estimate: KitchenEstimate, category?: string): string | null {
  const keys = new Set(estimate.hardware.filter((b) => !category || b.category === category).map((b) => `bom:${b.key}`));
  const lines = estimate.lines.filter((l) => keys.has(l.sourceReference));
  const totals = lines.map((l) => lineTotal(l.quantity, l.unitPrice));
  if (!totals.length || totals.some((t) => t === null)) return null;
  return toFixed(add(...totals.map((t) => dec(t!))), 2);
}

/** The choices shown as active: those of the first cabinet in scope that has handles. */
function currentChoices(doc: LayoutDocument, only: ReadonlySet<string> | null = null) {
  const scope = doc.cabinets.filter((c) => !only || only.has(c.id));
  const shown = scope.find((c) => handleChoiceOf({ config: c.config })) ?? scope[0] ?? doc.cabinets[0];
  const chosen = (key: keyof HardwareStyle) => scope.find((c) => c.config.hardwareStyle?.[key]) ?? shown;
  return {
    handle: choicesOf(shown.config).handle,
    runner: choicesOf(chosen("runner").config).runner,
    hinge: choicesOf(chosen("hinge").config).hinge,
    legs: choicesOf(chosen("legs").config).legs,
  };
}

function useScope() {
  const doc = useLayoutEditor((s) => s.doc);
  const picks = useLayoutEditor((s) => s.materialSelection);
  const picked = useMemo(() => new Set(picks.filter((p) => p.kind !== "countertop").map((p) => p.id)), [picks]);
  return { doc, picked };
}

const Pill = ({ on, className, ...props }: React.ComponentProps<"button"> & { on: boolean }) => (
  <button
    type="button"
    aria-pressed={on}
    className={cn("flex min-h-11 items-center gap-2 rounded-full border border-line-strong bg-card px-3.5 text-sm font-semibold disabled:opacity-50", on && "border-2 border-primary bg-accent text-primary", className)}
    {...props}
  />
);

const Switch = ({ label, on, disabled, onChange }: { label: string; on: boolean; disabled: boolean; onChange: (on: boolean) => void }) => (
  <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-semibold">
    {label}
    <input type="checkbox" role="switch" className="size-5 accent-primary" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
  </label>
);

/** Title, scope and front preview above the 3D view ("6c · Hekurishtet"). */
export function HardwareHeader({ onlyPicked, setOnlyPicked, onClose }: { onlyPicked: boolean; setOnlyPicked: (v: boolean) => void; onClose: () => void }) {
  const { doc, picked } = useScope();
  if (!doc?.cabinets.length) return null;
  const choice = currentChoices(doc, onlyPicked && picked.size ? picked : null).handle;
  const shown = picked.size && onlyPicked ? doc.cabinets.filter((c) => picked.has(c.id)) : doc.cabinets.filter((c) => c.config.sections.some((s) => s.front !== "open"));

  return (
    <div className="space-y-3 border-b bg-background px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Hekurishtet</h1>
          <Hint>Zgjidhni një herë për gjithë kuzhinën. Sasitë dalin vetë; me Ctrl + klik ndryshoni vetëm disa kuti.</Hint>
        </div>
        <button type="button" className={designButton("secondary")} onClick={onClose}>Mbaro</button>
      </div>
      <div role="group" aria-label="Ku vlen" className="flex flex-wrap gap-2">
        <Pill on={!onlyPicked} onClick={() => setOnlyPicked(false)}>Gjithë kuzhina</Pill>
        <Pill on={onlyPicked} disabled={!picked.size} onClick={() => setOnlyPicked(true)}>Vetëm {picked.size} të zgjedhurat</Pill>
      </div>
      <figure className="rounded-card border bg-card p-3">
        <figcaption className="flex justify-between gap-3 text-sm">
          <span className="font-bold">{HANDLE_OPTIONS[choice.style].label} · {HANDLE_FINISH_OPTIONS[choice.finish].label.toLowerCase()}</span>
          <span className="text-muted-foreground">nga para · shkallë reale</span>
        </figcaption>
        <HandlePreview doc={doc} cabinets={shown} />
      </figure>
    </div>
  );
}

/** "Për gjithë kuzhinën · N kuti" over the 3D view. */
export function HardwareSummary({ pricing }: { pricing: KitchenPricing }) {
  const doc = useLayoutEditor((s) => s.doc);
  const estimate = useMemo(() => (doc ? estimateKitchen(doc, pricing) : null), [doc, pricing]);
  if (!doc || !estimate) return null;
  const total = hardwareTotal(estimate);
  const currency = pricing.offer?.config.currency ?? "EUR";

  return (
    <section className="absolute right-3 bottom-3 z-20 max-h-[60%] w-80 overflow-y-auto rounded-card border bg-card/95 p-4 text-sm shadow-lg">
      <h2 className="font-bold">Për gjithë kuzhinën · {doc.cabinets.length} kuti</h2>
      <ul className="divide-y divide-line-soft">
        {estimate.hardware.map((b) => (
          <li key={b.key} className="flex justify-between gap-3 py-1.5">
            <span>{b.name}</span>
            <span className="shrink-0 tabular-nums">{formatQuantity(String(b.quantity))} {UNIT_LABELS[b.unit as PriceUnit] ?? b.unit}</span>
          </li>
        ))}
      </ul>
      {pricing.offer && (
        <p className="flex justify-between gap-3 pt-2 font-bold">
          <span>{pricing.listLabel ? `Çmimet nga lista ${pricing.listLabel}` : "Pa listë aktive"}</span>
          <span>{total === null ? "pa çmim" : formatMoney(total, currency)}</span>
        </p>
      )}
    </section>
  );
}

/** Right column: the four tabs with their option cards. A click changes the whole scope in one undo step. */
export function HardwareAside({ pricing, onlyPicked, offerHref }: { pricing: KitchenPricing; onlyPicked: boolean; offerHref: string }) {
  const { doc, picked } = useScope();
  const disabled = !useLayoutEditor((s) => s.canEdit);
  const [tab, setTab] = useState<Slot>("handle");
  // With nothing picked, "only the picked ones" changes nothing rather than the whole kitchen.
  const only = onlyPicked ? picked : null;
  const category = TABS.find((t) => t.id === tab)!.category;

  const prices = useMemo(() => {
    const out = new Map<string, string | null>();
    if (!doc || !pricing.offer) return out;
    const ids: readonly string[] = tab === "handle" ? HANDLE_STYLES : tab === "runner" ? RUNNER_TYPES : tab === "hinge" ? HINGE_TYPES : LEG_TYPES;
    for (const id of ids) {
      const patch = { [tab]: { [tab === "handle" ? "style" : "type"]: id } } as HardwarePatch;
      out.set(id, hardwareTotal(estimateKitchen(applyHardware(doc, patch, only), pricing), category));
    }
    return out;
  }, [doc, pricing, tab, only, category]);

  if (!doc?.cabinets.length) return null;
  const now = currentChoices(doc, only);
  const choose = (patch: HardwarePatch) => useLayoutEditor.getState().apply((d) => applyHardware(d, patch, only));
  const currency = pricing.offer?.config.currency ?? "EUR";

  const card = (id: string, on: boolean, label: string, description: string, onClick: () => void, recommended?: boolean) => (
    <button
      key={id}
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={cn("grid w-full gap-0.5 rounded-[12px] border border-line-strong bg-card p-3 text-left disabled:opacity-60", on && "border-2 border-primary text-primary")}
    >
      <span className="flex items-center justify-between gap-2 font-semibold">
        {label}
        {recommended && <Chip tone="info">Rekomandim</Chip>}
      </span>
      <span className="text-[13px] text-muted-foreground">{description}</span>
      {pricing.offer && <span className="text-[13px] font-semibold">{prices.get(id) ? formatMoney(prices.get(id)!, currency) : "pa çmim"}</span>}
    </button>
  );

  return (
    <aside aria-label="Hekurishtet" className="flex w-95 shrink-0 flex-col border-l bg-background">
      <div role="group" aria-label="Lloji" className="m-3 grid grid-cols-4 rounded-lg bg-muted p-0.5">
        {TABS.map((t) => (
          <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => setTab(t.id)} className={cn("min-h-11 rounded-md text-sm font-semibold text-muted-foreground", tab === t.id && "bg-card text-primary shadow-sm")}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 pb-3">
        {tab === "handle" && (
          <>
            {HANDLE_STYLES.map((s) => card(s, now.handle.style === s, HANDLE_OPTIONS[s].label, HANDLE_OPTIONS[s].description, () => choose({ handle: { style: s } })))}
            <h3 className="text-sm font-bold">Ngjyra</h3>
            <div className="flex flex-wrap gap-2">
              {HANDLE_FINISH_IDS.map((f) => (
                <Pill key={f} on={now.handle.finish === f} disabled={disabled} onClick={() => choose({ handle: { finish: f } })}>
                  <span className="size-3.5 rounded-full border" style={{ backgroundColor: HANDLE_FINISH_OPTIONS[f].color }} aria-hidden />
                  {HANDLE_FINISH_OPTIONS[f].label}
                </Pill>
              ))}
            </div>
            <h3 className="text-sm font-bold">Gjatësia dhe vendi</h3>
            <Hint>Automatike: 160 mm te frontet 40–60 cm, 320 mm te 90 cm e lart. Horizontale te sirtarët, vertikale te dyert, në anën që hapet dera.</Hint>
          </>
        )}
        {tab === "runner" && (
          <>
            {RUNNER_TYPES.map((t) => card(t, now.runner.type === t, RUNNER_OPTIONS[t].label, RUNNER_OPTIONS[t].description, () => choose({ runner: { type: t } }), RUNNER_OPTIONS[t].recommended))}
            <Switch label="Mbyllje e butë" on={now.runner.softClose} disabled={disabled} onChange={(softClose) => choose({ runner: { softClose } })} />
            <Switch label="Hapje e plotë" on={now.runner.fullExtension} disabled={disabled} onChange={(fullExtension) => choose({ runner: { fullExtension } })} />
            <h3 className="text-sm font-bold">Ngarkesa</h3>
            <div className="flex flex-wrap gap-2">
              {RUNNER_LOADS.map((loadKg) => (
                <Pill key={loadKg} on={now.runner.loadKg === loadKg} disabled={disabled} onClick={() => choose({ runner: { loadKg } })}>
                  {loadKg} kg{loadKg === 70 ? " · tenxhere" : ""}
                </Pill>
              ))}
            </div>
            <Hint>Gjatësia del vetë nga thellësia e kutisë: 560 mm → shina 500 mm.</Hint>
          </>
        )}
        {tab === "hinge" && (
          <>
            {HINGE_TYPES.map((t) => card(t, now.hinge.type === t, HINGE_OPTIONS[t].label, HINGE_OPTIONS[t].description, () => choose({ hinge: { type: t } })))}
            <Switch label="Mbyllje e butë" on={now.hinge.softClose} disabled={disabled} onChange={(softClose) => choose({ hinge: { softClose } })} />
            <h3 className="text-sm font-bold">Sa mentesha për derë · vetë</h3>
            <Hint>deri 90 cm · 2, deri 160 · 3, deri 200 · 4, mbi 200 · 5</Hint>
          </>
        )}
        {tab === "legs" && (
          <>
            {LEG_TYPES.map((t) => card(t, now.legs.type === t, LEG_OPTIONS[t].label, LEG_OPTIONS[t].description, () => choose({ legs: { type: t } })))}
            <h3 className="text-sm font-bold">Bazamenti</h3>
            <div className="flex flex-wrap gap-2">
              {PLINTH_FINISHES.map((plinth) => (
                <Pill key={plinth} on={now.legs.plinth === plinth} disabled={disabled} onClick={() => choose({ legs: { plinth } })}>
                  {PLINTH_OPTIONS[plinth]}
                </Pill>
              ))}
            </div>
          </>
        )}
        {pricing.offer && !pricing.listLabel && (
          <Hint>
            Nuk ka listë aktive të furnitorit. <Link href="/admin/pricing" className="font-semibold text-primary underline">Ngarkojeni këtu</Link>.
          </Hint>
        )}
      </div>
      {(!pricing.manual || pricing.manual.canQuote) && (
        <div className="border-t p-3">
          {pricing.offer || pricing.manual ? (
            <Link href={offerHref} className={designButton("primary", "w-full")}>{pricing.manual ? "Hap ofertën" : "Shto në ofertë"}</Link>
          ) : (
            <Hint>Çmimet dhe ofertën i sheh vetëm administratori.</Hint>
          )}
        </div>
      )}
    </aside>
  );
}
