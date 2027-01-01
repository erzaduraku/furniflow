import { memo } from "react";

import type { CabinetConfig } from "@/engines/cabinet";

import { generateCached } from "../../layout/placement";

/** Front elevation drawn from the engine's generated panels (the real geometry, not an icon). Its bottom left corner is at 0, `bottom`. */
export const CabinetFront = memo(function CabinetFront({ config, x = 0, bottom }: { config: CabinetConfig; x?: number; bottom: number }) {
  const result = generateCached(config);
  if (!result.ok) return null;
  const { width, height } = result.cabinet.dimensions.external;
  const parts = result.cabinet.parts.filter((p) => p.kind === "panel" && p.group !== "back" && p.group !== "drawers").sort((a, b) => a.position.z + a.size.z - (b.position.z + b.size.z));
  return parts.map((p) => (
    <rect
      key={p.key}
      x={x + p.position.x}
      y={bottom - p.position.y - p.size.y}
      width={p.size.x}
      height={p.size.y}
      fill={p.group === "fronts" ? "#f1f5f9" : "#d6d3cd"}
      stroke="#64748b"
      strokeWidth={Math.max(width, height) / 120}
    />
  ));
});

export const Thumbnail = memo(function Thumbnail({ config }: { config: CabinetConfig }) {
  const result = generateCached(config);
  if (!result.ok) return <div className="size-full rounded bg-muted" aria-hidden />;
  const { width, height } = result.cabinet.dimensions.external;
  const pad = Math.max(width, height) * 0.04;
  return (
    <svg viewBox={`${-pad} ${-pad} ${width + 2 * pad} ${height + 2 * pad}`} className="size-full" aria-hidden>
      <CabinetFront config={config} bottom={height} />
    </svg>
  );
});
