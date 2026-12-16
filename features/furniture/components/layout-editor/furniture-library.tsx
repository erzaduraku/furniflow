"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { memo } from "react";

import { Button } from "@/components/ui/button";
import { CABINET_DEFINITIONS, createDefaultConfig, type CabinetConfig, type CabinetTypeId } from "@/engines/cabinet";
import { formatMm } from "@/features/rooms/format";
import { cn } from "@/lib/utils";

import { useLayoutEditor } from "../../editor/layout-store";
import { generateCached } from "../../layout/placement";

type Source = { type: CabinetTypeId } | { unplacedId: string };

const GROUPS: { label: string; types: CabinetTypeId[] }[] = [
  { label: "Base cabinets", types: ["base_single_door", "base_double_door"] },
  { label: "Wall cabinets", types: ["wall_single_door", "wall_double_door", "wall_lift_up"] },
  { label: "Tall cabinets", types: ["tall_pantry", "tall_fridge", "tall_oven", "tall_storage"] },
  { label: "Corner cabinets", types: ["base_corner", "wall_corner"] },
  { label: "Drawer cabinets", types: ["base_drawer", "base_pullout"] },
  { label: "Sink cabinets", types: ["base_sink"] },
  { label: "Open shelves", types: ["base_open_shelf", "wall_open_shelf"] },
];

const DEFAULT_CONFIGS = new Map<CabinetTypeId, CabinetConfig>();
const defaultConfig = (type: CabinetTypeId) => {
  let c = DEFAULT_CONFIGS.get(type);
  if (!c) {
    c = createDefaultConfig(type, `thumbnail-${type}`);
    DEFAULT_CONFIGS.set(type, c);
  }
  return c;
};

/** Front elevation drawn from the engine's generated panels (the real geometry, not an icon). */
const Thumbnail = memo(function Thumbnail({ config }: { config: CabinetConfig }) {
  const result = generateCached(config);
  if (!result.ok) return <div className="size-12 rounded border bg-muted" aria-hidden />;
  const { width, height } = result.cabinet.dimensions.external;
  const parts = result.cabinet.parts.filter((p) => p.kind === "panel" && p.group !== "back" && p.group !== "drawers").sort((a, b) => a.position.z + a.size.z - (b.position.z + b.size.z));
  const pad = Math.max(width, height) * 0.04;
  return (
    <svg viewBox={`${-pad} ${-pad} ${width + 2 * pad} ${height + 2 * pad}`} className="size-12 shrink-0 rounded border bg-white" aria-hidden>
      {parts.map((p) => (
        <rect
          key={p.key}
          x={p.position.x}
          y={height - p.position.y - p.size.y}
          width={p.size.x}
          height={p.size.y}
          fill={p.group === "fronts" ? "#f1f5f9" : "#d6d3cd"}
          stroke="#64748b"
          strokeWidth={Math.max(width, height) / 120}
        />
      ))}
    </svg>
  );
});

function LibraryItem({ name, detail, config, source, disabled }: { name: string; detail: string; config: CabinetConfig; source: Source; disabled: boolean }) {
  const placingThis = useLayoutEditor((s) => {
    const p = s.placing?.cabinet;
    return Boolean(p && ("type" in source ? p.config.type === source.type && !s.unplaced.some((u) => u.id === p.id) : p.id === source.unplacedId));
  });
  const { startPlacing, cancelPlacing, addAuto } = useLayoutEditor.getState();
  return (
    <li
      draggable={!disabled}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "copy";
        e.dataTransfer.setData("text/plain", name);
        startPlacing(source);
      }}
      onDragEnd={() => {
        if (useLayoutEditor.getState().placing) cancelPlacing();
      }}
      className={cn("group flex items-center gap-2 rounded-md border bg-background p-1.5", placingThis && "border-primary ring-1 ring-primary", !disabled && "cursor-grab")}
    >
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-2 text-left disabled:cursor-not-allowed"
        disabled={disabled}
        title="Click, then click in the room to place it (or drag it into the room)"
        onClick={() => (placingThis ? cancelPlacing() : startPlacing(source))}
      >
        <Thumbnail config={config} />
        <span className="min-w-0">
          <span className="block truncate text-xs font-medium">{name}</span>
          <span className="block truncate text-[11px] text-muted-foreground">{detail}</span>
        </span>
      </button>
      <Button type="button" size="icon-xs" variant="ghost" aria-label={`Add ${name} at the first free spot`} title="Add at the first free spot along the walls" disabled={disabled} onClick={() => addAuto(source)}>
        <Plus aria-hidden />
      </Button>
    </li>
  );
}

const sizeLabel = (c: CabinetConfig) => `${formatMm(c.width)} × ${c.height} × ${c.depth}`;

export function FurnitureLibrary({ configuratorHref }: { configuratorHref: string }) {
  const canEdit = useLayoutEditor((s) => s.canEdit);
  const unplaced = useLayoutEditor((s) => s.unplaced);
  const placedIds = useLayoutEditor((s) => s.doc?.cabinets.map((c) => c.id).join(",") ?? "");
  const available = unplaced.filter((u) => !placedIds.includes(u.id));

  return (
    <aside aria-label="Furniture library" className="flex w-64 shrink-0 flex-col overflow-y-auto border-r bg-muted/30">
      <p className="border-b px-3 py-2 text-xs text-muted-foreground">Click a cabinet and click in the room, drag it into the room, or use + to add it at the first free spot.</p>
      {GROUPS.map((g) => (
        <section key={g.label} className="grid gap-1.5 px-2 py-2">
          <h3 className="px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{g.label}</h3>
          <ul className="grid gap-1.5">
            {g.types.map((type) => {
              const config = defaultConfig(type);
              return <LibraryItem key={type} name={CABINET_DEFINITIONS[type].label} detail={sizeLabel(config)} config={config} source={{ type }} disabled={!canEdit} />;
            })}
          </ul>
        </section>
      ))}
      <section className="grid gap-1.5 px-2 py-2">
        <h3 className="px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Custom components</h3>
        {available.length === 0 ? (
          <p className="px-1 text-xs text-muted-foreground">
            Cabinets configured in the{" "}
            <Link href={configuratorHref} className="underline">
              furniture configurator
            </Link>{" "}
            that are not placed yet appear here.
          </p>
        ) : (
          <ul className="grid gap-1.5">
            {available.map((u) => (
              <LibraryItem key={u.id} name={u.name} detail={sizeLabel(u.config)} config={u.config} source={{ unplacedId: u.id }} disabled={!canEdit} />
            ))}
          </ul>
        )}
      </section>
    </aside>
  );
}
