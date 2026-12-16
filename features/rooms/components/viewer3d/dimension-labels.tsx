"use client";

import { Html, Line } from "@react-three/drei";

import type { Dimension3D } from "../../three/dimensions";
import { cn } from "@/lib/utils";

const TONE: Record<Dimension3D["kind"], string> = {
  room: "bg-slate-900 text-white",
  wall: "bg-white/95 text-slate-800 border",
  height: "bg-white/95 text-slate-800 border",
  opening: "bg-sky-50/95 text-sky-900 border border-sky-200",
  obstacle: "bg-blue-600 text-white",
};

/** Measurement lines and screen-aligned labels (constant pixel size, so they stay readable at any zoom). */
export function DimensionLabels({ dimensions }: { dimensions: Dimension3D[] }) {
  return (
    <group name="dimensions">
      {dimensions.map((d) => (
        <group key={d.key}>
          {d.line && <Line points={d.line} color="#334155" lineWidth={1.5} dashed={d.kind === "height"} dashSize={0.05} gapSize={0.03} />}
          <Html position={d.position} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
            <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap tabular-nums shadow-sm", TONE[d.kind])}>{d.label}</span>
          </Html>
        </group>
      ))}
    </group>
  );
}
