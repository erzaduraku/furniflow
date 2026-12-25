"use client";

import dynamic from "next/dynamic";

import type { GeneratedCabinet } from "@/engines/cabinet";

import { HOWTO_LABELS as L } from "../labels";

const Loading = () => <p className="flex h-full items-center justify-center text-sm text-muted-foreground">{L.loadingDrawing}</p>;
const CabinetScene = dynamic(() => import("./cabinet-scene"), { ssr: false, loading: Loading });

export function ExplodedView({ cabinet, numbers, label }: { cabinet: GeneratedCabinet | null; numbers: Record<string, number>; label: string }) {
  return (
    <div role="img" aria-label={label} className="h-[420px] overflow-hidden rounded-lg bg-surface-2">
      {cabinet ? <CabinetScene cabinet={cabinet} numbers={numbers} /> : <p className="flex h-full items-center justify-center text-sm text-muted-foreground">{L.noDrawing}</p>}
    </div>
  );
}
