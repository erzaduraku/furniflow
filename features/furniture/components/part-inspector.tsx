"use client";

import { Eye, EyeOff } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { materialQuantities, type CabinetPart, type GeneratedCabinet } from "@/engines/cabinet";
import { formatMm } from "@/features/rooms/format";

import { partName, partNote } from "../engine-text";
import { EDGE_POSITION_LABELS, EDITOR_LABELS, HARDWARE_LABELS, PART_GROUP_LABELS, SLOT_LABELS, previewMaterialLabel } from "../labels";
import { previewMaterial } from "../preview-materials";

const materialName = (id: string | null) => {
  if (!id) return EDITOR_LABELS.notSelected;
  const material = previewMaterial(id);
  return material ? previewMaterialLabel(material) : id;
};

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
      <p className="text-sm font-semibold">{partName(part.name)}</p>
      <dl className="grid gap-1">
        <Row label="Gjatësia × gjerësia × trashësia">
          {part.length} × {part.width} × {part.thickness} mm
        </Row>
        {part.kind === "panel" && (
          <Row label="Masa e prerjes">
            {part.cutLength} × {part.cutWidth} mm
          </Row>
        )}
        <Row label="Pozicioni (x, y, z)">
          {part.position.x}, {part.position.y}, {part.position.z}
        </Row>
        <Row label="Orientimi">
          rrafshi {part.orientation.plane}, gjatësia sipas {part.orientation.lengthAxis}
        </Row>
        {part.materialSlot && <Row label={SLOT_LABELS[part.materialSlot]}>{materialName(part.materialId)}</Row>}
        {part.hardwareSlot && <Row label={HARDWARE_LABELS[part.hardwareSlot]}>{part.hardwareId ?? EDITOR_LABELS.notSelected}</Row>}
        {part.kind === "panel" && <Row label="Fija">{part.grain === "length" ? "Sipas gjatësisë" : "Asnjë"}</Row>}
        {part.kind === "panel" && <Row label="Kantimi">{banded.length ? banded.map((e) => `${e.edge} ${EDGE_POSITION_LABELS[e.position]} (${e.band!.thickness} mm)`).join(", ") : "Asnjë"}</Row>}
        <Row label="ID">{part.id}</Row>
      </dl>
      {part.notes.length > 0 && (
        <ul className="list-disc pl-4 text-muted-foreground">
          {part.notes.map((n) => (
            <li key={n}>{partNote(n)}</li>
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
  const groups = Object.entries(PART_GROUP_LABELS)
    .map(([group, label]) => ({ group, label, parts: cabinet.parts.filter((p) => p.group === group) }))
    .filter((g) => g.parts.length > 0);
  const quantities = materialQuantities(cabinet);
  const { external, internal } = cabinet.dimensions;

  return (
    <div className="grid gap-3 p-3 text-sm">
      <dl className="grid gap-1 text-xs">
        <Row label="Jashtë (Gj × L × Th)">
          {formatMm(external.width)} × {formatMm(external.height)} × {formatMm(external.depth)}
        </Row>
        <Row label="Brenda (Gj × L × Th)">
          {formatMm(internal.width)} × {formatMm(internal.height)} × {formatMm(internal.depth)}
        </Row>
      </dl>

      {selected ? <PartDetails part={selected} /> : <p className="text-xs text-muted-foreground">Zgjidh një pjesë në pamjen 3D ose në listë për t’i parë të dhënat.</p>}

      <div className="grid gap-2">
        {groups.map(({ group, label, parts }) => {
          const allHidden = parts.every((p) => hidden.has(p.key));
          return (
            <div key={group}>
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  {label} ({parts.length})
                </p>
                <Button type="button" size="icon-xs" variant="ghost" aria-label={allHidden ? EDITOR_LABELS.showPart(label) : EDITOR_LABELS.hidePart(label)} onClick={() => onToggle(parts.map((p) => p.key), !allHidden)}>
                  {allHidden ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                </Button>
              </div>
              <ul className="grid">
                {parts.map((p) => (
                  <li key={p.key} className={cn("flex items-center gap-1 rounded px-1", p.key === selectedKey && "bg-primary/10")}>
                    <button type="button" className="min-w-0 flex-1 truncate py-0.5 text-left text-xs hover:underline" onClick={() => onSelect(p.key)}>
                      {partName(p.name)}
                      <span className="ml-1 text-muted-foreground tabular-nums">
                        {p.length} × {p.width} × {p.thickness}
                      </span>
                    </button>
                    <Button type="button" size="icon-xs" variant="ghost" aria-label={hidden.has(p.key) ? EDITOR_LABELS.showPart(partName(p.name)) : EDITOR_LABELS.hidePart(partName(p.name))} onClick={() => onToggle([p.key], !hidden.has(p.key))}>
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
        <p className="font-semibold tracking-wide text-muted-foreground uppercase">Sasitë e materialeve (neto)</p>
        {quantities.boards.map((b) => (
          <Row key={`${b.materialSlot}-${b.materialId}-${b.thickness}`} label={`${SLOT_LABELS[b.materialSlot]}, ${b.thickness} mm`}>
            {b.areaM2} m² · {b.parts} pjesë
          </Row>
        ))}
        {quantities.banding.map((b) => (
          <Row key={`${b.materialId}-${b.thickness}`} label={`Kantimi ${b.thickness} mm`}>
            {b.lengthM} m
          </Row>
        ))}
        {quantities.hardware.map((h) => (
          <Row key={`${h.hardwareSlot}-${h.hardwareId}`} label={HARDWARE_LABELS[h.hardwareSlot]}>
            {h.count}
          </Row>
        ))}
      </div>

      <ul className="list-disc border-t pt-2 pl-4 text-xs text-muted-foreground">
        {cabinet.notes.map((n) => (
          <li key={n}>{partNote(n)}</li>
        ))}
      </ul>
    </div>
  );
}
