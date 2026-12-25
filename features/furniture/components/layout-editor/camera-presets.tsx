"use client";

import { Camera } from "lucide-react";

import { useViewer } from "../../visualization/viewer-store";

/** "Kamera": the three fixed views, and "Ruaj foto" for the render the client can see. */
export function CameraPresets({ onAngle, onSavePhoto, saving }: { onAngle: () => void; onSavePhoto: (() => void) | null; saving: boolean }) {
  const orthoView = useViewer((s) => s.orthoView);
  const item = "min-h-11 rounded-lg px-3 text-sm font-semibold hover:bg-muted aria-pressed:bg-accent aria-pressed:text-primary";
  const views = [
    { label: "Nga këndi", on: orthoView === null, run: onAngle },
    { label: "Përpara", on: orthoView === "front", run: () => useViewer.getState().setOrthoView("front") },
    { label: "Nga lart", on: orthoView === "top", run: () => useViewer.getState().setOrthoView("top") },
  ];

  return (
    <div role="group" aria-label="Kamera" className="absolute top-3 left-3 z-20 flex flex-col gap-1 rounded-xl border bg-background/95 p-1 shadow-md">
      {views.map((v) => (
        <button key={v.label} type="button" aria-pressed={v.on} className={item} onClick={v.run}>
          {v.label}
        </button>
      ))}
      {onSavePhoto && (
        <button type="button" className={`${item} flex items-center gap-2 border-t`} disabled={saving} onClick={onSavePhoto}>
          <Camera className="size-4" aria-hidden /> {saving ? "Po ruhet…" : "Ruaj foto"}
        </button>
      )}
    </div>
  );
}
