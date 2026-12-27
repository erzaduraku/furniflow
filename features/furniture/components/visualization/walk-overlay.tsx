"use client";

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Camera, LogOut, SlidersHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";

import { WALK_LIMITS, useViewer } from "../../visualization/viewer-store";
import type { WalkInput } from "../../visualization/walker";
import { walkInput } from "./walkthrough";

function HoldButton({ k, label, icon: Icon }: { k: keyof WalkInput; label: string; icon: typeof ArrowUp }) {
  const release = () => {
    walkInput[k] = false;
  };
  return (
    <button
      type="button"
      aria-label={label}
      className="flex size-12 touch-none items-center justify-center rounded-full bg-background/85 shadow-md select-none active:bg-muted"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        walkInput[k] = true;
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <Icon className="size-5" aria-hidden />
    </button>
  );
}

/** Walkthrough instructions, quick settings, exit, and on-screen movement buttons for touch screens. */
export function WalkOverlay({ onExit, onScreenshot }: { onExit: () => void; onScreenshot: () => void }) {
  const locked = useViewer((s) => s.pointerLocked);
  const walk = useViewer((s) => s.walk);
  const { updateWalk, toggle } = useViewer.getState();

  if (locked) {
    return (
      <>
        <div aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 size-1.5 -translate-1/2 rounded-full bg-white/90 ring-1 ring-black/40" />
        <p className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 rounded-md bg-black/55 px-2 py-1 text-xs text-white">
          W A S D / shigjetat: ec · Shift: më shpejt · Miu: shiko · P: foto e ekranit · Esc: dil
        </p>
      </>
    );
  }

  return (
    <>
      <div className="absolute top-2 left-2 z-20 w-72 max-w-[calc(100%-1rem)] space-y-3 rounded-md border bg-background/95 p-3 text-xs shadow-md">
        <div>
          <p className="text-sm font-medium">Ec brenda</p>
          <p className="text-muted-foreground">
            <span className="pointer-fine:inline hidden">Kliko pamjen për të parë përreth me mi.</span>
            <span className="pointer-coarse:inline hidden">Tërhiq pamjen për të parë përreth; mbaj shtypur shigjetat për të ecur.</span>
          </p>
        </div>
        <ul className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 pointer-coarse:hidden">
          <li className="contents"><kbd className="font-mono">W / ↑</kbd><span>Përpara</span></li>
          <li className="contents"><kbd className="font-mono">S / ↓</kbd><span>Prapa</span></li>
          <li className="contents"><kbd className="font-mono">A / D</kbd><span>Majtas / djathtas</span></li>
          <li className="contents"><kbd className="font-mono">Shift</kbd><span>Më shpejt</span></li>
          <li className="contents"><kbd className="font-mono">Miu</kbd><span>Shiko përreth</span></li>
          <li className="contents"><kbd className="font-mono">Esc</kbd><span>Dil nga ecja</span></li>
        </ul>
        <label className="grid grid-cols-[1fr_auto] gap-x-2">
          <span>Shpejtësia</span>
          <span className="text-muted-foreground tabular-nums">{(walk.speedMmS / 1000).toFixed(1)} m/s</span>
          <input type="range" className="col-span-2 accent-primary" min={WALK_LIMITS.speedMmS[0]} max={WALK_LIMITS.speedMmS[1]} step={100} value={walk.speedMmS} onChange={(e) => updateWalk({ speedMmS: Number(e.target.value) })} />
        </label>
        <label className="grid grid-cols-[1fr_auto] gap-x-2">
          <span>Lartësia e syve</span>
          <span className="text-muted-foreground tabular-nums">{walk.eyeHeightMm} mm</span>
          <input type="range" className="col-span-2 accent-primary" min={WALK_LIMITS.eyeHeightMm[0]} max={WALK_LIMITS.eyeHeightMm[1]} step={10} value={walk.eyeHeightMm} onChange={(e) => updateWalk({ eyeHeightMm: Number(e.target.value) })} />
        </label>
        <div className="flex flex-wrap gap-1.5">
          <Button type="button" size="sm" variant="outline" onClick={onExit}>
            <LogOut aria-hidden /> Dil nga ecja
          </Button>
          <Button type="button" size="icon-sm" variant="ghost" aria-label="Foto e ekranit" title="Foto e ekranit" onClick={onScreenshot}>
            <Camera aria-hidden />
          </Button>
          <Button type="button" size="icon-sm" variant="ghost" aria-label="Cilësimet e dritës dhe skenës" title="Cilësimet e dritës dhe skenës" onClick={() => toggle("showSettings")}>
            <SlidersHorizontal aria-hidden />
          </Button>
        </div>
      </div>
      <div className="absolute right-4 bottom-4 z-20 hidden grid-cols-3 gap-1.5 pointer-coarse:grid">
        <span />
        <HoldButton k="forward" label="Ec përpara" icon={ArrowUp} />
        <span />
        <HoldButton k="left" label="Ec majtas" icon={ArrowLeft} />
        <HoldButton k="back" label="Ec prapa" icon={ArrowDown} />
        <HoldButton k="right" label="Ec djathtas" icon={ArrowRight} />
      </div>
    </>
  );
}
