"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";

import { FOV_LIMITS, WALK_LIMITS, useViewer, type FloorFinish, type LampKind } from "../../visualization/viewer-store";

function Slider({ label, value, min, max, step, format, onChange }: { label: string; value: number; min: number; max: number; step: number; format?: (v: number) => string; onChange: (v: number) => void }) {
  return (
    <label className="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-0.5 text-xs">
      <span>{label}</span>
      <span className="text-muted-foreground tabular-nums">{format ? format(value) : value.toFixed(1)}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="col-span-2 accent-primary" />
    </label>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-primary" />
      {label}
    </label>
  );
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <label className="flex items-center justify-between gap-2 text-xs">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value as T)} className="rounded border bg-background px-1.5 py-0.5 text-xs">
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
      {children}
    </section>
  );
}

/** Camera, lighting, floor and walkthrough settings (visual only, nothing is saved with the project). */
export function SceneSettingsPanel() {
  const show = useViewer((s) => s.showSettings);
  const l = useViewer((s) => s.lighting);
  const walk = useViewer((s) => s.walk);
  const fov = useViewer((s) => s.fov);
  const projection = useViewer((s) => s.projection);
  const floor = useViewer((s) => s.floor);
  const { updateLighting, updateWalk, setFov, setFloor, toggle } = useViewer.getState();
  if (!show) return null;

  return (
    <aside aria-label="Cilësimet e skenës" className="absolute top-2 right-2 z-30 max-h-[calc(100%-1rem)] w-64 space-y-4 overflow-y-auto rounded-md border bg-background/95 p-3 shadow-md backdrop-blur">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium">Cilësimet e skenës</h2>
        <button type="button" aria-label="Mbyll cilësimet" onClick={() => toggle("showSettings")} className="rounded p-0.5 hover:bg-muted">
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <Section title="Kamera">
        {projection === "perspective" ? (
          <Slider label="Këndi i pamjes" value={fov} min={FOV_LIMITS[0]} max={FOV_LIMITS[1]} step={1} format={(v) => `${v}°`} onChange={setFov} />
        ) : (
          <p className="text-xs text-muted-foreground">Ortografike: pa shtrembërim perspektive, për pamje teknike.</p>
        )}
      </Section>
      <Section title="Ndriçimi">
        <Slider label="Ekspozimi" value={l.exposure} min={0.2} max={3} step={0.05} onChange={(v) => updateLighting({ exposure: v })} />
        <Slider label="Drita e përgjithshme" value={l.ambient} min={0} max={3} step={0.05} onChange={(v) => updateLighting({ ambient: v })} />
        <Slider label="Dielli" value={l.sun} min={0} max={5} step={0.1} onChange={(v) => updateLighting({ sun: v })} />
        <Choice<LampKind>
          label="Llambat në tavan"
          value={l.lamps}
          options={[
            { value: "off", label: "Fikur" },
            { value: "point", label: "Llamba" },
            { value: "spot", label: "Spote" },
          ]}
          onChange={(v) => updateLighting({ lamps: v })}
        />
        {l.lamps !== "off" && <Slider label="Fuqia e llambave" value={l.lampIntensity} min={0} max={5} step={0.1} onChange={(v) => updateLighting({ lampIntensity: v })} />}
        <Check label="Reflektimet e ambientit" checked={l.environment} onChange={(v) => updateLighting({ environment: v })} />
        <Check label="Dritë dite nga dritaret" checked={l.daylight} onChange={(v) => updateLighting({ daylight: v })} />
        <Check label="Hije" checked={l.shadows} onChange={(v) => updateLighting({ shadows: v })} />
        <Check label="Hije kontakti (më ngadalë)" checked={l.contactShadows} onChange={(v) => updateLighting({ contactShadows: v })} />
      </Section>
      <Section title="Dyshemeja (vetëm në pamje)">
        <Choice<FloorFinish>
          label="Sipërfaqja"
          value={floor}
          options={[
            { value: "wood", label: "Dërrasa druri" },
            { value: "tile", label: "Pllaka qeramike" },
            { value: "plain", label: "E thjeshtë" },
          ]}
          onChange={setFloor}
        />
      </Section>
      <Section title="Ecja brenda">
        <Slider label="Shpejtësia" value={walk.speedMmS / 1000} min={WALK_LIMITS.speedMmS[0] / 1000} max={WALK_LIMITS.speedMmS[1] / 1000} step={0.1} format={(v) => `${v.toFixed(1)} m/s`} onChange={(v) => updateWalk({ speedMmS: v * 1000 })} />
        <Slider label="Lartësia e syve" value={walk.eyeHeightMm} min={WALK_LIMITS.eyeHeightMm[0]} max={WALK_LIMITS.eyeHeightMm[1]} step={10} format={(v) => `${Math.round(v)} mm`} onChange={(v) => updateWalk({ eyeHeightMm: v })} />
      </Section>
    </aside>
  );
}
