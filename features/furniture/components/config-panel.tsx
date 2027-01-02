"use client";

import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  CABINET_DEFINITIONS,
  CONSTRUCTION_PROFILES,
  isLCorner,
  MATERIAL_SLOTS,
  section,
  type CabinetConfig,
  type CabinetSection,
} from "@/engines/cabinet";

import { EDITOR_LABELS, SLOT_LABELS, previewMaterialLabel, profileLabel } from "../labels";
import { PREVIEW_MATERIALS } from "../preview-materials";
import { FieldGroup, NumberField, SelectField } from "./config-fields";

type Props = { config: CabinetConfig; onChange: (edit: (draft: CabinetConfig) => void) => void; disabled: boolean };

const FRONT_LABELS: Record<CabinetSection["front"], string> = { doors: "Dyer", drawers: "Sirtarë", flap: "Derë ngritëse", open: "I hapur", niche: "Nishë pajisjeje" };
const NONE = "none";
const MATERIAL_ITEMS = [{ value: NONE, label: `${EDITOR_LABELS.notSelected} (pamje paraprake)` }, ...PREVIEW_MATERIALS.map((m) => ({ value: m.id, label: previewMaterialLabel(m) }))];
const MAX_SECTIONS = 6;

function SectionFields({ config, index, onChange, disabled }: Props & { index: number }) {
  const s = config.sections[index];
  const def = CABINET_DEFINITIONS[config.type];
  const edit = (fn: (sec: CabinetSection) => void) => onChange((d) => fn(d.sections[index]));
  const id = (name: string) => `section-${index}-${name}`;

  return (
    <div className="grid gap-2 rounded-md border p-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium">Seksioni {index + 1}{config.sections.length > 1 ? (index === 0 ? " (poshtë)" : index === config.sections.length - 1 ? " (lart)" : "") : ""}</p>
        {config.sections.length > 1 && (
          <Button type="button" size="icon-xs" variant="ghost" aria-label={`Hiq seksionin ${index + 1}`} disabled={disabled} onClick={() => onChange((d) => void d.sections.splice(index, 1))}>
            <Trash2 aria-hidden />
          </Button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <SelectField
          id={id("front")}
          label="Fronti"
          value={s.front}
          items={def.allowedFronts.map((f) => ({ value: f, label: FRONT_LABELS[f] }))}
          disabled={disabled}
          onChange={(front) =>
            edit((sec) => {
              sec.front = front;
              if ((front === "doors" || front === "flap") && sec.doorCount === 0) sec.doorCount = 1;
              if (front === "drawers") {
                sec.drawerCount = Math.max(sec.drawerCount, 1);
                sec.shelfCount = 0;
                sec.partitionCount = 0;
              }
            })
          }
        />
        <NumberField id={id("height")} label="Lartësia e hapjes (bosh = auto)" value={s.height} nullable placeholder="auto" disabled={disabled} onCommit={(v) => edit((sec) => void (sec.height = v))} />
        {(s.front === "doors" || s.front === "flap") && (
          <SelectField
            id={id("doors")}
            label={s.front === "flap" ? "Dyer ngritëse" : "Dyer"}
            value={String(s.doorCount) as "1" | "2"}
            items={[
              { value: "1", label: "1" },
              { value: "2", label: "2" },
            ]}
            disabled={disabled}
            onChange={(v) => edit((sec) => void (sec.doorCount = Number(v)))}
          />
        )}
        {s.front === "doors" && s.doorCount === 1 && !config.blindCorner && (
          <SelectField
            id={id("hinge")}
            label="Ana e menteshave"
            value={s.hingeSide}
            items={[
              { value: "left", label: "Majtas" },
              { value: "right", label: "Djathtas" },
            ]}
            disabled={disabled}
            onChange={(v) => edit((sec) => void (sec.hingeSide = v))}
          />
        )}
        {s.front === "drawers" && (
          <>
            <NumberField
              id={id("drawers")}
              label="Sirtarë"
              value={s.drawerCount}
              disabled={disabled}
              onCommit={(v) =>
                edit((sec) => {
                  sec.drawerCount = Math.round(v ?? 1);
                  sec.drawerWeights = null;
                })
              }
            />
            <div className="col-span-2 grid gap-1">
              <label htmlFor={id("weights")} className="text-xs font-medium">
                Raportet e fronteve, nga poshtë lart (bosh = të barabarta)
              </label>
              <input
                id={id("weights")}
                key={(s.drawerWeights ?? []).join(",")}
                className="h-8 rounded-md border bg-transparent px-2 text-sm"
                placeholder="p.sh. 2, 1, 1"
                defaultValue={(s.drawerWeights ?? []).join(", ")}
                disabled={disabled}
                onBlur={(e) => {
                  const text = e.target.value.trim();
                  const weights = text ? text.split(/[,;\s]+/).filter(Boolean).map(Number) : null;
                  edit((sec) => void (sec.drawerWeights = weights));
                }}
              />
            </div>
          </>
        )}
        {s.front !== "drawers" && s.front !== "niche" && (
          <>
            <NumberField id={id("shelves")} label="Rafte" value={s.shelfCount} disabled={disabled} onCommit={(v) => edit((sec) => void (sec.shelfCount = Math.round(v ?? 0)))} />
            <NumberField id={id("partitions")} label="Ndarëse në këmbë" value={s.partitionCount} disabled={disabled} onCommit={(v) => edit((sec) => void (sec.partitionCount = Math.round(v ?? 0)))} />
          </>
        )}
      </div>
    </div>
  );
}

/** Every cabinet parameter. Edits go straight to the configuration; the engine validates and reports problems. */
export function ConfigPanel(props: Props & { hideMaterials?: boolean }) {
  const { config, onChange, disabled, hideMaterials } = props;
  const def = CABINET_DEFINITIONS[config.type];
  const num = (name: string, label: string, get: (c: CabinetConfig) => number, set: (d: CabinetConfig, v: number) => void, step = 1) => (
    <NumberField id={`cfg-${name}`} label={label} value={get(config)} step={step} disabled={disabled} onCommit={(v) => v !== null && onChange((d) => set(d, v))} />
  );

  return (
    <div className="grid gap-3 p-3 text-sm">
      <FieldGroup title="Përmasat (mm)">
        <div className="grid grid-cols-3 gap-2">
          {num("width", "Gjerësia", (c) => c.width, (d, v) => {
            d.width = v;
            if (isLCorner(d) && d.blindCorner) d.blindCorner.width = v;
          })}
          {num("height", "Lartësia", (c) => c.height, (d, v) => (d.height = v))}
          {num("depth", "Thellësia", (c) => c.depth, (d, v) => (d.depth = v))}
        </div>
        <p className="text-xs text-muted-foreground">Lartësia përfshin bazamentin/këmbët; thellësia është trupi pa fronte.</p>
      </FieldGroup>

      <FieldGroup title="Konstruksioni">
        <SelectField
          id="cfg-profile"
          label="Profili i konstruksionit"
          value={config.profileId}
          items={Object.values(CONSTRUCTION_PROFILES).map((p) => ({ value: p.id, label: profileLabel(p) }))}
          disabled={disabled}
          onChange={(v) => onChange((d) => void (d.profileId = v))}
        />
        <div className="grid grid-cols-3 gap-2">
          {num("board", "Pllaka", (c) => c.boardThickness, (d, v) => (d.boardThickness = v), 0.5)}
          {num("back", "Shpina", (c) => c.backThickness, (d, v) => (d.backThickness = v), 0.5)}
          {num("front", "Fronti", (c) => c.frontThickness, (d, v) => (d.frontThickness = v), 0.5)}
        </div>
        <SelectField
          id="cfg-mounting"
          label="Frontet"
          value={config.frontMounting}
          items={[
            { value: "overlay", label: "Mbi trup" },
            { value: "inset", label: "Brenda trupit" },
          ]}
          disabled={disabled}
          onChange={(v) => onChange((d) => void (d.frontMounting = v))}
        />
        {def.category !== "wall" && (
          <div className="grid grid-cols-2 gap-2">
            <SelectField
              id="cfg-base"
              label="Baza"
              value={config.base.type}
              items={[
                { value: "plinth", label: "Bazament" },
                { value: "legs", label: "Këmbë" },
                { value: "none", label: "Asnjë" },
              ]}
              disabled={disabled}
              onChange={(v) =>
                onChange((d) => {
                  d.base.type = v;
                  d.base.height = v === "none" ? 0 : d.base.height || 150;
                })
              }
            />
            {config.base.type !== "none" && num("base-height", "Lartësia e bazës", (c) => c.base.height, (d, v) => (d.base.height = v))}
          </div>
        )}
        {config.blindCorner && (
          <div className="grid grid-cols-2 gap-2">
            <SelectField
              id="cfg-blind-side"
              label="Ana e verbër"
              value={config.blindCorner.side}
              items={[
                { value: "left", label: "Majtas" },
                { value: "right", label: "Djathtas" },
              ]}
              disabled={disabled}
              onChange={(v) => onChange((d) => void (d.blindCorner!.side = v))}
            />
            {!isLCorner(config) && num("blind-width", "Gjerësia e verbër", (c) => c.blindCorner?.width ?? 0, (d, v) => (d.blindCorner!.width = v))}
          </div>
        )}
      </FieldGroup>

      <FieldGroup title="Seksionet (nga poshtë lart)">
        {config.sections.map((_, i) => (
          <SectionFields key={i} {...props} index={i} />
        ))}
        {config.sections.length < MAX_SECTIONS && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => onChange((d) => void d.sections.push(section({ front: def.allowedFronts[0], doorCount: def.allowedFronts[0] === "drawers" ? 0 : 1, drawerCount: def.allowedFronts[0] === "drawers" ? 1 : 0 })))}
          >
            <Plus aria-hidden /> Shto seksion (ndarëse e fiksuar)
          </Button>
        )}
      </FieldGroup>

      <FieldGroup title="Dorezat">
        <div className="grid grid-cols-2 gap-2">
          <SelectField
            id="cfg-handle"
            label="Lloji"
            value={config.handle.type}
            items={[
              { value: "bar", label: "Shufër" },
              { value: "knob", label: "Pullë" },
              { value: "edge-profile", label: "Profil pa dorezë" },
              { value: "none", label: "Asnjë" },
            ]}
            disabled={disabled}
            onChange={(v) =>
              onChange((d) => {
                d.handle.type = v;
                // A type set here replaces the choice made on the Hekurishtet screen.
                delete d.handle.auto;
                delete d.hardwareStyle?.handle;
              })
            }
          />
          {config.handle.type === "bar" && num("handle-length", "Gjatësia", (c) => c.handle.length, (d, v) => {
            d.handle.length = v;
            delete d.handle.auto;
          })}
        </div>
      </FieldGroup>

      {!hideMaterials && (
        <FieldGroup title="Materialet">
        {MATERIAL_SLOTS.map((slot) => (
          <SelectField
            key={slot}
            id={`cfg-material-${slot}`}
            label={SLOT_LABELS[slot]}
            value={config.materials[slot] ?? NONE}
            items={MATERIAL_ITEMS}
            disabled={disabled}
            onChange={(v) => onChange((d) => void (d.materials[slot] = v === NONE ? null : v))}
          />
        ))}
        <SelectField
          id="cfg-material-edge"
          label="Kantimi"
          value={config.materials.edgeBanding ?? NONE}
          items={MATERIAL_ITEMS}
          disabled={disabled}
          onChange={(v) => onChange((d) => void (d.materials.edgeBanding = v === NONE ? null : v))}
        />
        <p className="text-xs text-muted-foreground">Raftet dhe kutitë e sirtarëve pa material marrin atë të trupit; fundet e sirtarëve marrin atë të shpinës.</p>
      </FieldGroup>
      )}

      <FieldGroup title="Kantimi">
        <div className="grid grid-cols-2 gap-2">
          {num("band-thickness", "Trashësia", (c) => c.edgeBanding.thickness, (d, v) => (d.edgeBanding.thickness = v), 0.1)}
          <SelectField
            id="cfg-band-carcass"
            label="Trupi"
            value={config.edgeBanding.carcass}
            items={[
              { value: "front", label: "Kantet përpara" },
              { value: "none", label: "Asnjë" },
            ]}
            disabled={disabled}
            onChange={(v) => onChange((d) => void (d.edgeBanding.carcass = v))}
          />
          <SelectField
            id="cfg-band-shelves"
            label="Rafte"
            value={config.edgeBanding.shelves}
            items={[
              { value: "front", label: "Kanti përpara" },
              { value: "none", label: "Asnjë" },
            ]}
            disabled={disabled}
            onChange={(v) => onChange((d) => void (d.edgeBanding.shelves = v))}
          />
          <SelectField
            id="cfg-band-fronts"
            label="Frontet"
            value={config.edgeBanding.fronts}
            items={[
              { value: "all", label: "Të gjitha kantet" },
              { value: "none", label: "Asnjë" },
            ]}
            disabled={disabled}
            onChange={(v) => onChange((d) => void (d.edgeBanding.fronts = v))}
          />
        </div>
      </FieldGroup>
    </div>
  );
}
