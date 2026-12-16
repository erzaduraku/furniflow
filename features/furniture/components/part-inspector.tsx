"use client";

import { Eye, EyeOff } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { HARDWARE_SLOT_LABELS, MATERIAL_SLOT_LABELS, materialQuantities, type CabinetPart, type GeneratedCabinet, type PartGroup } from "@/engines/cabinet";
import { formatMm } from "@/features/rooms/format";

import { previewMaterial } from "../preview-materials";

const GROUP_LABELS: Record<PartGroup, string> = {
  carcass: "Carcass",
  back: "Back",
  interior: "Interior",
  fronts: "Fronts",
  drawers: "Drawer boxes",
  base: "Base",
  hardware: "Hardware",
};

const materialName = (id: string | null) => (id ? (previewMaterial(id)?.name ?? id) : "Not selected");

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium tabular-nums">{children}</dd>
    </div>
  );
}

function PartDetails({ part }: { part: CabinetPart }) {
  const banded = part.edges.filter((e) => e.band);
  return (
    <div className="grid gap-2 rounded-md border bg-muted/30 p-3 text-xs">
      <p className="text-sm font-semibold">{part.name}</p>
      <dl className="grid gap-1">
        <Row label="Length × width × thickness">
          {part.length} × {part.width} × {part.thickness} mm
        </Row>
        {part.kind === "panel" && (
          <Row label="Cut size">
            {part.cutLength} × {part.cutWidth} mm
          </Row>
        )}
        <Row label="Position (x, y, z)">
          {part.position.x}, {part.position.y}, {part.position.z}
        </Row>
        <Row label="Orientation">
          {part.orientation.plane} plane, length along {part.orientation.lengthAxis}
        </Row>
        {part.materialSlot && <Row label={MATERIAL_SLOT_LABELS[part.materialSlot]}>{materialName(part.materialId)}</Row>}
        {part.hardwareSlot && <Row label={HARDWARE_SLOT_LABELS[part.hardwareSlot]}>{part.hardwareId ?? "Not selected"}</Row>}
        {part.kind === "panel" && <Row label="Grain">{part.grain === "length" ? "Along the length" : "None"}</Row>}
        {part.kind === "panel" && <Row label="Edge banding">{banded.length ? banded.map((e) => `${e.edge} ${e.position} (${e.band!.thickness} mm)`).join(", ") : "None"}</Row>}
        <Row label="ID">{part.id}</Row>
      </dl>
      {part.notes.length > 0 && (
        <ul className="list-disc pl-4 text-muted-foreground">
          {part.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function PartInspector({
  cabinet,
  selectedKey,
  onSelect,
  hidden,
  onToggle,
}: {
  cabinet: GeneratedCabinet;
  selectedKey: string | null;
  onSelect: (key: string | null) => void;
  hidden: ReadonlySet<string>;
  onToggle: (keys: string[], hide: boolean) => void;
}) {
  const selected = cabinet.parts.find((p) => p.key === selectedKey) ?? null;
  const groups = Object.entries(GROUP_LABELS)
    .map(([group, label]) => ({ group, label, parts: cabinet.parts.filter((p) => p.group === group) }))
    .filter((g) => g.parts.length > 0);
  const quantities = materialQuantities(cabinet);
  const { external, internal } = cabinet.dimensions;

  return (
    <div className="grid gap-3 p-3 text-sm">
      <dl className="grid gap-1 text-xs">
        <Row label="External (W × H × D)">
          {formatMm(external.width)} × {formatMm(external.height)} × {formatMm(external.depth)}
        </Row>
        <Row label="Internal (W × H × D)">
          {formatMm(internal.width)} × {formatMm(internal.height)} × {formatMm(internal.depth)}
        </Row>
      </dl>

      {selected ? <PartDetails part={selected} /> : <p className="text-xs text-muted-foreground">Select a part in the 3D view or the list to inspect it.</p>}

      <div className="grid gap-2">
        {groups.map(({ group, label, parts }) => {
          const allHidden = parts.every((p) => hidden.has(p.key));
          return (
            <div key={group}>
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  {label} ({parts.length})
                </p>
                <Button type="button" size="icon-xs" variant="ghost" aria-label={allHidden ? `Show ${label}` : `Hide ${label}`} onClick={() => onToggle(parts.map((p) => p.key), !allHidden)}>
                  {allHidden ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                </Button>
              </div>
              <ul className="grid">
                {parts.map((p) => (
                  <li key={p.key} className={cn("flex items-center gap-1 rounded px-1", p.key === selectedKey && "bg-primary/10")}>
                    <button type="button" className="min-w-0 flex-1 truncate py-0.5 text-left text-xs hover:underline" onClick={() => onSelect(p.key)}>
                      {p.name}
                      <span className="ml-1 text-muted-foreground tabular-nums">
                        {p.length} × {p.width} × {p.thickness}
                      </span>
                    </button>
                    <Button type="button" size="icon-xs" variant="ghost" aria-label={hidden.has(p.key) ? `Show ${p.name}` : `Hide ${p.name}`} onClick={() => onToggle([p.key], !hidden.has(p.key))}>
                      {hidden.has(p.key) ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      <div className="grid gap-1 border-t pt-2 text-xs">
        <p className="font-semibold tracking-wide text-muted-foreground uppercase">Material quantities (net)</p>
        {quantities.boards.map((b) => (
          <Row key={`${b.materialSlot}-${b.materialId}-${b.thickness}`} label={`${MATERIAL_SLOT_LABELS[b.materialSlot]}, ${b.thickness} mm`}>
            {b.areaM2} m² · {b.parts} parts
          </Row>
        ))}
        {quantities.banding.map((b) => (
          <Row key={`${b.materialId}-${b.thickness}`} label={`Edge banding ${b.thickness} mm`}>
            {b.lengthM} m
          </Row>
        ))}
        {quantities.hardware.map((h) => (
          <Row key={`${h.hardwareSlot}-${h.hardwareId}`} label={HARDWARE_SLOT_LABELS[h.hardwareSlot]}>
            {h.count}
          </Row>
        ))}
      </div>

      <ul className="list-disc border-t pt-2 pl-4 text-xs text-muted-foreground">
        {cabinet.notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </div>
  );
}
