"use client";

import { generateCached } from "../../layout/placement";
import type { LayoutDocument, PlacedCabinet } from "../../layout/types";

/** "nga para · shkallë reale": front view of up to three cabinets with their handles, in real proportions. */
export function HandlePreview({ doc, cabinets }: { doc: LayoutDocument; cabinets: PlacedCabinet[] }) {
  const boxes: { key: string; x: number; y: number; width: number; height: number; handle: boolean; color: string | null }[] = [];
  let offset = 0;
  let tallest = 0;
  for (const cabinet of cabinets.slice(0, 3)) {
    const made = generateCached(cabinet.config, doc.materialDefaults);
    if (!made.ok) continue;
    const { width, height } = made.cabinet.dimensions.external;
    for (const p of made.cabinet.parts) {
      if (p.group !== "fronts" && p.type !== "handle") continue;
      boxes.push({ key: `${cabinet.id}:${p.key}`, x: offset + p.position.x, y: p.position.y, width: p.size.x, height: p.size.y, handle: p.type === "handle", color: cabinet.config.colors.handle ?? null });
    }
    offset += width + 40;
    tallest = Math.max(tallest, height);
  }
  if (!boxes.length) return null;
  return (
    <svg viewBox={`-10 -10 ${offset} ${tallest + 20}`} role="img" aria-label="Pamje nga para e 3 kutive me dorezat e zgjedhura" className="h-36 w-full">
      {boxes.map((b) => (
        <rect
          key={b.key}
          x={b.x}
          y={tallest - b.y - b.height}
          width={b.width}
          height={b.height}
          className={b.handle ? "fill-foreground" : "fill-muted stroke-line-strong"}
          style={b.handle && b.color ? { fill: b.color } : undefined}
          strokeWidth={b.handle ? 0 : 4}
        />
      ))}
    </svg>
  );
}
