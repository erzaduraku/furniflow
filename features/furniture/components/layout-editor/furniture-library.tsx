"use client";

import { Plus, Search } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { memo, useMemo, useState } from "react";

import { Input } from "@/components/ui/input";
import {
  WORKSHOP_PRESETS,
  createDefaultConfig,
  createPresetConfig,
  type CabinetConfig,
  type CabinetTypeId,
  type WorkshopPreset,
  type WorkshopPresetGroup,
} from "@/engines/cabinet";
import { cn } from "@/lib/utils";

import { useLayoutEditor, type LibrarySource } from "../../editor/layout-store";
import { LIBRARY_GROUP_CHIPS, filterLibrary, groupOfConfig, sizeInCm, type LibraryGroupFilter, type LibraryTab } from "../../editor/library-filter";
import { CABINET_TYPE_LABELS } from "../../labels";
import { generateCached } from "../../layout/placement";
import { objectSize, type CatalogObject } from "../../objects/catalog";
import { groupObjectsForLibrary } from "../../objects/library";

type Source = LibrarySource;

/** Generic engine types offered under "Të tjera", in display order. */
const GENERIC_TYPES: CabinetTypeId[] = [
  "base_single_door",
  "base_double_door",
  "base_drawer",
  "base_pullout",
  "base_sink",
  "base_oven",
  "base_open_shelf",
  "base_corner",
  "wall_single_door",
  "wall_double_door",
  "wall_lift_up",
  "wall_open_shelf",
  "wall_corner",
  "tall_pantry",
  "tall_fridge",
  "tall_oven",
  "tall_storage",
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

const PRESET_CONFIGS = new Map<string, CabinetConfig>();
const presetConfig = (preset: WorkshopPreset) => {
  let c = PRESET_CONFIGS.get(preset.id);
  if (!c) {
    c = createPresetConfig(preset.id, `thumbnail-${preset.id}`) ?? createDefaultConfig(preset.type, `thumbnail-${preset.id}`);
    PRESET_CONFIGS.set(preset.id, c);
  }
  return c;
};

/** Front elevation drawn from the engine's generated panels (the real geometry, not an icon). */
const Thumbnail = memo(function Thumbnail({ config }: { config: CabinetConfig }) {
  const result = generateCached(config);
  if (!result.ok) return <div className="size-full rounded bg-muted" aria-hidden />;
  const { width, height } = result.cabinet.dimensions.external;
  const parts = result.cabinet.parts.filter((p) => p.kind === "panel" && p.group !== "back" && p.group !== "drawers").sort((a, b) => a.position.z + a.size.z - (b.position.z + b.size.z));
  const pad = Math.max(width, height) * 0.04;
  return (
    <svg viewBox={`${-pad} ${-pad} ${width + 2 * pad} ${height + 2 * pad}`} className="size-full" aria-hidden>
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

function isPlacing(source: Source, p: { id: string; name: string; config: CabinetConfig }, unplacedIds: string[]) {
  if ("unplacedId" in source) return p.id === source.unplacedId;
  if (unplacedIds.includes(p.id)) return false;
  if ("presetId" in source) return p.name.startsWith(`${WORKSHOP_PRESETS.find((x) => x.id === source.presetId)?.name ?? "\u0000"} `);
  return p.config.type === source.type && p.name.startsWith(`${CABINET_TYPE_LABELS[source.type]} `);
}

type Entry = { key: string; name: string; group: WorkshopPresetGroup; config: CabinetConfig; source: Source; picture?: string; hint?: string | null };

function LibraryCard({ entry, disabled }: { entry: Entry; disabled: boolean }) {
  const { name, config, source, picture, hint } = entry;
  const placingThis = useLayoutEditor((s) => {
    const p = s.placing?.cabinet;
    return Boolean(p && isPlacing(source, p, s.unplaced.map((u) => u.id)));
  });
  const { startPlacing, cancelPlacing, addAuto } = useLayoutEditor.getState();
  const help = "Kliko, pastaj kliko në dhomë për ta vendosur (ose tërhiqe në dhomë)";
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
      className={cn("relative", !disabled && "cursor-grab")}
    >
      <button
        type="button"
        className={cn(
          "flex w-full flex-col gap-1 rounded-lg border bg-background p-1.5 text-left transition-colors hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60",
          placingThis && "border-primary ring-2 ring-primary",
        )}
        disabled={disabled}
        aria-pressed={placingThis}
        title={hint ? `${hint}\n${help}` : help}
        onClick={() => (placingThis ? cancelPlacing() : startPlacing(source))}
      >
        <span className="flex h-[84px] w-full items-center justify-center overflow-hidden rounded bg-white p-1">
          {picture ? <Image src={picture} alt="" width={120} height={84} className="h-full w-auto object-contain" /> : <Thumbnail config={config} />}
        </span>
        <span className="line-clamp-2 text-xs leading-tight font-medium">{name}</span>
        <span className="text-[11px] text-muted-foreground tabular-nums">{sizeInCm(config)}</span>
      </button>
      {!disabled && (
        <button
          type="button"
          aria-label={`Shto ${name} në vendin e parë të lirë`}
          title="Shto në vendin e parë të lirë përgjatë mureve"
          onClick={() => addAuto(source)}
          className="group/add absolute top-0 right-0 flex size-11 items-center justify-center rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <span className="flex size-7 items-center justify-center rounded-full border bg-background/95 shadow-sm group-hover/add:bg-primary group-hover/add:text-primary-foreground">
            <Plus className="size-4" aria-hidden />
          </span>
        </button>
      )}
    </li>
  );
}

const WORKSHOP_ENTRIES: Entry[] = WORKSHOP_PRESETS.map((p) => ({
  key: `preset:${p.id}`,
  name: p.name,
  group: p.group,
  config: presetConfig(p),
  source: { presetId: p.id },
  picture: p.thumbnail,
  hint: p.note,
}));

const GENERIC_ENTRIES: Entry[] = GENERIC_TYPES.map((type) => {
  const config = defaultConfig(type);
  return { key: `type:${type}`, name: CABINET_TYPE_LABELS[type], group: groupOfConfig(config), config, source: { type } };
});

const TABS: { id: LibraryTab; label: string }[] = [
  { id: "workshop", label: "Punëtoria" },
  { id: "objects", label: "Pajisje & dekor" },
];

type ObjectFilter = "all" | "appliance" | "decor";

const OBJECT_CHIPS: { id: ObjectFilter; label: string }[] = [
  { id: "all", label: "Të gjitha" },
  { id: "appliance", label: "Pajisje" },
  { id: "decor", label: "Dekor" },
];

const cm = (mm: number) => Math.round(mm / 10);

/** A fixed object (appliance, furniture, decor, light): click, then click in the room (or drag it in). */
function ObjectCard({ object, disabled }: { object: CatalogObject; disabled: boolean }) {
  const placingThis = useLayoutEditor((s) => s.placingObject?.object.catalogId === object.id);
  const { startPlacingObject, cancelPlacing } = useLayoutEditor.getState();
  const size = objectSize(object);
  return (
    <li
      draggable={!disabled}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "copy";
        e.dataTransfer.setData("text/plain", object.name);
        startPlacingObject(object.id);
      }}
      onDragEnd={() => {
        if (useLayoutEditor.getState().placingObject) cancelPlacing();
      }}
      className={cn(!disabled && "cursor-grab")}
    >
      <button
        type="button"
        className={cn(
          "flex w-full flex-col gap-1 rounded-lg border bg-background p-1.5 text-left transition-colors hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60",
          placingThis && "border-primary ring-2 ring-primary",
        )}
        disabled={disabled}
        aria-pressed={placingThis}
        title="Kliko, pastaj kliko në dhomë për ta vendosur (ose tërhiqe në dhomë)"
        onClick={() => (placingThis ? cancelPlacing() : startPlacingObject(object.id))}
      >
        <span className="flex h-[84px] w-full items-center justify-center overflow-hidden rounded bg-white p-1">
          <Image src={object.thumbnail} alt="" width={84} height={84} className="h-full w-auto object-contain" />
        </span>
        <span className="line-clamp-2 text-xs leading-tight font-medium">{object.name}</span>
        <span className="text-[11px] text-muted-foreground tabular-nums">
          {cm(size.width)} × {cm(size.height)} × {cm(size.depth)} cm
        </span>
      </button>
    </li>
  );
}

function ObjectLibrary({ query, filter, disabled }: { query: string; filter: ObjectFilter; disabled: boolean }) {
  const groups = groupObjectsForLibrary(query).filter((g) => filter === "all" || (filter === "appliance") === (g.category === "appliance"));
  if (groups.length === 0) return <p className="px-1 py-4 text-center text-xs text-muted-foreground">Asnjë objekt nuk përputhet me kërkimin.</p>;
  return (
    <div className="grid gap-3">
      {groups.map((g) => (
        <section key={g.category} aria-label={g.label} className="grid gap-1.5">
          <h3 className="px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{g.label}</h3>
          <ul className="grid grid-cols-2 gap-2">
            {g.objects.map((o) => (
              <ObjectCard key={o.id} object={o} disabled={disabled} />
            ))}
          </ul>
        </section>
      ))}
      <p className="px-1 text-xs text-muted-foreground">Pajisjet dhe dekori shfaqen vetëm në pamje: nuk hyjnë në listën e prerjes, BOM apo ofertë.</p>
    </div>
  );
}

export function FurnitureLibrary({ configuratorHref }: { configuratorHref: string }) {
  const canEdit = useLayoutEditor((s) => s.canEdit);
  const unplaced = useLayoutEditor((s) => s.unplaced);
  const placedIds = useLayoutEditor((s) => s.doc?.cabinets.map((c) => c.id).join(",") ?? "");
  const [tab, setTab] = useState<LibraryTab>("workshop");
  const [group, setGroup] = useState<LibraryGroupFilter>("all");
  const [objectFilter, setObjectFilter] = useState<ObjectFilter>("all");
  const [query, setQuery] = useState("");

  // Configured cabinets and generic engine types, listed under the workshop's own components.
  const others = useMemo(() => {
    const custom: Entry[] = unplaced
      .filter((u) => !placedIds.includes(u.id))
      .map((u) => ({ key: `unplaced:${u.id}`, name: u.name, group: groupOfConfig(u.config), config: u.config, source: { unplacedId: u.id } }));
    return [...custom, ...GENERIC_ENTRIES];
  }, [unplaced, placedIds]);
  const shown = filterLibrary(WORKSHOP_ENTRIES, { query, group });
  const shownOthers = filterLibrary(others, { query, group });

  return (
    <aside aria-label="Biblioteka e mobilieve" className="flex w-72 shrink-0 flex-col border-r bg-muted/30">
      <div className="grid gap-2 border-b p-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Kërko: sirtarë, kënd, frigorifer…" aria-label="Kërko në bibliotekë" className="h-11 pl-8" />
        </div>
        <div role="tablist" aria-label="Burimi" className="grid grid-cols-2 rounded-lg border bg-background p-0.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`library-tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls="library-panel"
              onClick={() => {
                setTab(t.id);
                setGroup("all");
                setObjectFilter("all");
              }}
              className={cn(
                "h-10 rounded-md px-1 text-xs leading-tight font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                tab === t.id && "bg-muted text-foreground shadow-sm",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tab === "objects" && (
          <div role="group" aria-label="Filtro sipas llojit" className="flex gap-1.5">
            {OBJECT_CHIPS.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={objectFilter === c.id}
                onClick={() => setObjectFilter(c.id)}
                className={cn("h-11 rounded-full border bg-background px-3 text-xs font-medium", objectFilter === c.id && "border-primary bg-primary text-primary-foreground")}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}
        {tab !== "objects" && (
          <div role="group" aria-label="Filtro sipas llojit" className="-mx-2 flex gap-1.5 overflow-x-auto px-2 pb-0.5 [scrollbar-width:thin]">
            {LIBRARY_GROUP_CHIPS.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={group === c.id}
                onClick={() => setGroup(c.id)}
                className={cn(
                  "flex h-11 shrink-0 items-center rounded-full border bg-background px-3 text-xs font-medium whitespace-nowrap transition-colors hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  group === c.id && "border-primary bg-primary text-primary-foreground hover:border-primary",
                )}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <div role="tabpanel" id="library-panel" aria-labelledby={`library-tab-${tab}`} className="min-h-0 flex-1 overflow-y-auto p-2">
        {tab === "objects" ? (
          <ObjectLibrary query={query} filter={objectFilter} disabled={!canEdit} />
        ) : shown.length + shownOthers.length === 0 ? (
          <p className="px-1 py-4 text-center text-xs text-muted-foreground">Asnjë kabinet nuk përputhet me kërkimin.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-2">
            {shown.map((e) => (
              <LibraryCard key={e.key} entry={e} disabled={!canEdit} />
            ))}
          </ul>
        )}
        {tab === "workshop" && shownOthers.length > 0 && (
          <>
            <h3 className="px-1 pt-3 pb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Të tjera</h3>
            <ul className="grid grid-cols-2 gap-2">
              {shownOthers.map((e) => (
                <LibraryCard key={e.key} entry={e} disabled={!canEdit} />
              ))}
            </ul>
          </>
        )}
        {tab === "workshop" && (
          <p className="px-1 pt-3 text-xs text-muted-foreground">
            Kabinetet e konfiguruara te{" "}
            <Link href={configuratorHref} className="underline">
              konfiguruesi i mobilieve
            </Link>{" "}
            që ende nuk janë vendosur shfaqen këtu.
          </p>
        )}
      </div>
      <p className="border-t p-2 text-xs text-muted-foreground">Tërhiqe te muri: ngjitet vetë, kthehet nga dhoma dhe shmang dyert e dritaret.</p>
    </aside>
  );
}
