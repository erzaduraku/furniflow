"use client";

import { X } from "lucide-react";

import { useLayoutEditor } from "../../editor/layout-store";
import { NumberField } from "../config-fields";

/** Snapping and spacing settings, opened from "Më shumë" (floats over the 3D view like the scene settings). */
export function LayoutSettingsPanel({ onClose }: { onClose: () => void }) {
  const snap = useLayoutEditor((s) => s.settings.snap);
  const updateSettings = useLayoutEditor((s) => s.updateSettings);
  return (
    <aside aria-label="Ngjitja dhe hapësira" className="absolute top-2 left-2 z-30 w-64 space-y-3 rounded-md border bg-background/95 p-3 shadow-md backdrop-blur">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Ngjitja dhe hapësira</h2>
        <button type="button" aria-label="Mbyll" onClick={onClose} className="flex size-11 items-center justify-center rounded-md hover:bg-muted">
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-primary" checked={snap.enabled} onChange={(e) => updateSettings({ snap: { enabled: e.target.checked } })} />
        Ngjitja te muret, këndet dhe kabinetet (S)
      </label>
      <div className="grid grid-cols-2 gap-2">
        <NumberField id="snap-spacing" label="Hapësira mes kabineteve (mm)" value={snap.spacingMm} onCommit={(v) => v !== null && v >= 0 && updateSettings({ snap: { spacingMm: Math.round(v) } })} />
        <NumberField id="snap-threshold" label="Distanca e ngjitjes (mm)" value={snap.thresholdMm} onCommit={(v) => v !== null && v >= 0 && updateSettings({ snap: { thresholdMm: Math.round(v) } })} />
      </div>
    </aside>
  );
}
