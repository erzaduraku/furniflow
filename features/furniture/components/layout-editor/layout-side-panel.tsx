"use client";

import { AlertCircle, ChevronLeft, ChevronRight, Copy, MousePointerClick, Trash2 } from "lucide-react";
import Image from "next/image";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import type { MaterialSlot } from "@/engines/cabinet";
import { FillerPanel } from "@/features/kitchen/components/filler-panel";
import { drawerCount, TERMS } from "@/lib/i18n/terms";
import { gapFindings } from "@/lib/kitchen/advice-rules";
import { FILLER_LABELS } from "@/lib/kitchen/labels";
import { isPanel } from "@/engines/cabinet";
import { isFillerItem } from "@/lib/kitchen/units";
import { cn } from "@/lib/utils";

import { rememberRecentColor } from "../../editor/color-memory";
import { picksOfGroup } from "../../editor/design-changes";
import { itemKind, useLayoutEditor } from "../../editor/layout-store";
import { presetForCabinetName, sizeInCm, widthOptions } from "../../editor/library-filter";
import { CABINET_TYPE_LABELS } from "../../labels";
import { issuesOf, validateLayout } from "../../layout/collision";
import { generateCached } from "../../layout/placement";
import type { LayoutDocument, LayoutIssue, PlacedCabinet } from "../../layout/types";
import { findMaterial } from "../../materials/catalog";
import { KitchenMaterials } from "./kitchen-materials";
import { CabinetProperties, CountertopProperties, ObjectProperties } from "./layout-properties";
import { MaterialGroups } from "./material-groups";

/** Front colours offered as swatches (the full picker is in the professional panel). */
const FRONT_SWATCHES: { label: string; hex: string | null }[] = [
  { label: "Ngjyra e materialit", hex: null },
  { label: "E bardhë", hex: "#f6f6f2" },
  { label: "Gri", hex: "#8d918f" },
  { label: "Lis", hex: "#c49a6c" },
  { label: "Antracit", hex: "#3b3f44" },
];

const DRAWER_COUNTS = [2, 3, 4];
const cm = (mm: number) => (Math.round(mm) / 10).toLocaleString("sq-AL");

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-1.5" aria-label={title}>
      <h3 className="text-xs font-semibold text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

function Pill({ pressed, label, onClick, disabled, children }: { pressed: boolean; label?: string; onClick: () => void; disabled: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex h-11 min-w-11 items-center justify-center rounded-full border bg-background px-3 text-sm font-medium tabular-nums transition-colors hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50",
        pressed && "border-primary bg-primary text-primary-foreground hover:border-primary",
      )}
    >
      {children}
    </button>
  );
}

type Fix = { label: string; run: () => void };

function fixFor(issue: LayoutIssue, doc: LayoutDocument, openPro: (id: string) => void): Fix | null {
  const s = useLayoutEditor.getState();
  const cabinet = doc.cabinets.find((c) => c.id === issue.itemId);
  if (cabinet) {
    if (isPanel(cabinet.config)) return { label: FILLER_LABELS.remove, run: () => s.editRow({ type: "remove", id: cabinet.id }) };
    if (isFillerItem(cabinet)) return { label: FILLER_LABELS.refit, run: () => s.apply((d) => ({ ...d })) || s.editRow({ type: "remove", id: cabinet.id }) };
    if (issue.kind === "config") return { label: "Hap panelin profesional", run: () => openPro(issue.itemId) };
    return { label: "Zhvendose në vend të lirë", run: () => s.moveToFreeSpot(issue.itemId) };
  }
  if (doc.countertops.some((t) => t.id === issue.itemId)) return { label: "Rigjenero banakët", run: s.regenerateCountertops };
  if (doc.objects?.some((o) => o.id === issue.itemId)) return { label: "Zgjidh objektin", run: () => s.select({ kind: "object", id: issue.itemId }) };
  return null;
}

/** The first problem as a card with a one-click fix; "Shiko të gjitha" expands the full list. */
function IssueCard({ issues, doc, disabled, openPro }: { issues: LayoutIssue[]; doc: LayoutDocument; disabled: boolean; openPro: (id: string) => void }) {
  const [all, setAll] = useState(false);
  if (issues.length === 0) return null;
  const first = issues[0];
  const fix = disabled ? null : fixFor(first, doc, openPro);
  const select = (i: LayoutIssue) => {
    const kind = itemKind(doc, i.itemId);
    if (kind) useLayoutEditor.getState().select({ kind, id: i.itemId });
  };
  return (
    <div role="alert" className="grid gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
      <p className="flex items-start gap-1.5 font-medium text-destructive">
        <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
        {issues.length === 1 ? "1 problem" : `${issues.length} probleme`} · nuk ruhet derisa të rregullohet
      </p>
      <p className="text-xs text-muted-foreground">{first.message}</p>
      <div className="flex flex-wrap gap-2">
        {fix && (
          <Button type="button" size="sm" className="h-11" onClick={fix.run}>
            {fix.label}
          </Button>
        )}
        {issues.length > 1 && (
          <Button type="button" size="sm" variant="ghost" className="h-11" aria-expanded={all} onClick={() => setAll((v) => !v)}>
            {all ? "Fshih" : `Shiko të gjitha (${issues.length})`}
          </Button>
        )}
      </div>
      {all && (
        <ul className="grid gap-1 text-xs">
          {issues.map((i) => (
            <li key={i.key}>
              <button type="button" className="min-h-11 w-full rounded-md px-2 py-1 text-left text-muted-foreground hover:bg-muted" onClick={() => select(i)}>
                {i.message}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Gaps beside the cabinets that are still open, each with its ways out. */
function GapCard({ doc, disabled }: { doc: LayoutDocument; disabled: boolean }) {
  const room = useLayoutEditor((s) => s.room);
  const rules = useLayoutEditor((s) => s.fillers);
  const gaps = useMemo(() => (room?.doc.roomType === "kitchen" ? gapFindings(room, doc, rules) : []), [room, doc, rules]);
  if (gaps.length === 0) return null;
  return (
    <ul className="grid gap-2">
      {gaps.map((gap) => (
        <li key={gap.id} className="grid gap-2 rounded-lg bg-attention-soft p-3 text-sm text-attention-foreground">
          <p>
            <span className="font-semibold">{FILLER_LABELS.warning}</span> · {gap.message}
          </p>
          {!disabled && gap.choices && (
            <div className="flex flex-wrap gap-2">
              {gap.choices.map((choice) => (
                <Button key={choice.label} type="button" variant="outline" className="h-11" onClick={() => useLayoutEditor.getState().editRow(choice.edits[0])}>
                  {choice.label}
                </Button>
              ))}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function NothingSelected({ doc, issues, disabled, openPro }: { doc: LayoutDocument; issues: LayoutIssue[]; disabled: boolean; openPro: (id: string) => void }) {
  const catalog = useLayoutEditor((s) => s.catalog);
  const select = useLayoutEditor((s) => s.select);
  const totalMm = doc.countertops.reduce((sum, t) => sum + t.lengthMm, 0);
  return (
    <div className="grid gap-4 p-3">
      <p className="flex items-center gap-2 rounded-lg bg-muted/60 p-3 text-sm text-muted-foreground">
        <MousePointerClick className="size-4 shrink-0" aria-hidden /> Kliko një kabinet për ta ndryshuar · Ctrl + klik për disa
      </p>
      <MaterialGroups doc={doc} disabled={disabled} />
      <KitchenMaterials doc={doc} disabled={disabled} />
      <IssueCard issues={issues} doc={doc} disabled={disabled} openPro={openPro} />
      <GapCard doc={doc} disabled={disabled} />
      <Section title="Banakët">
        {doc.countertops.length === 0 ? (
          <p className="text-xs text-muted-foreground">Banakët krijohen automatikisht mbi kabinetet e poshtme.</p>
        ) : (
          <>
            <p className="text-sm">
              {doc.countertops.length === 1 ? "1 banak" : `${doc.countertops.length} banakë`} · {cm(totalMm)} cm gjithsej
            </p>
            <ul className="grid gap-1">
              {doc.countertops.map((t) => (
                <li key={t.id}>
                  <button type="button" onClick={() => select({ kind: "countertop", id: t.id })} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md border px-2 text-left text-xs hover:bg-muted">
                    <span className="min-w-0 truncate font-medium">{t.name}</span>
                    <span className="shrink-0 text-muted-foreground tabular-nums">
                      {cm(t.lengthMm)} × {cm(t.depthMm)} cm · {t.materialId ? (findMaterial(catalog, t.materialId)?.name ?? t.materialId) : "Pa material"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Section>
    </div>
  );
}

/** "Banaku · Gjenerohet vetë": the generated countertops, with "Ndrysho" selecting them for a material. */
function WorktopRow({ doc, disabled }: { doc: LayoutDocument; disabled: boolean }) {
  const catalog = useLayoutEditor((s) => s.catalog);
  const setMaterialSelection = useLayoutEditor((s) => s.setMaterialSelection);
  if (!doc.countertops.length) return null;
  const materialId = doc.countertops[0].materialId ?? doc.materialDefaults?.countertop ?? null;
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border p-2">
      <div className="min-w-0 text-sm">
        <p className="font-semibold">Banaku</p>
        <p className="truncate text-xs text-muted-foreground">
          Gjenerohet vetë · {findMaterial(catalog, materialId)?.name ?? "Pa material"} · {doc.countertops.length} copë
        </p>
      </div>
      <Button type="button" variant="outline" className="h-11" disabled={disabled} onClick={() => setMaterialSelection(picksOfGroup(doc, "worktop"))}>
        Ndrysho
      </Button>
    </div>
  );
}

function SimpleCabinet({ cabinet, issues, doc, disabled, openPro }: { cabinet: PlacedCabinet; issues: LayoutIssue[]; doc: LayoutDocument; disabled: boolean; openPro: (id: string) => void }) {
  const { editConfig, setCabinetFinish, duplicateSelected, deleteSelected } = useLayoutEditor.getState();
  const preset = presetForCabinetName(cabinet.name);
  const config = cabinet.config;
  const sectionIndex = config.sections.findIndex((s) => s.front === "drawers");
  const doorIndex = config.sections.findIndex((s) => s.front === "doors");
  const parts = useMemo(() => {
    const r = generateCached(config, doc.materialDefaults);
    return r.ok ? r.cabinet.parts : [];
  }, [config, doc.materialDefaults]);
  const frontSlots = useMemo(() => {
    const present = new Set(parts.map((p) => p.materialSlot));
    return (["front", "door", "drawerFront"] as MaterialSlot[]).filter((s) => s === "front" || present.has(s));
  }, [parts]);
  const hasFronts = frontSlots.length > 1;
  const currentColor = config.colors.door ?? config.colors.drawerFront ?? config.colors.front ?? null;

  return (
    <div className="grid gap-4 p-3">
      <div className="flex items-center gap-3">
        {preset && <Image src={preset.thumbnail} alt="" width={72} height={72} className="size-[72px] shrink-0 rounded-md border bg-white object-contain" />}
        <div className="min-w-0">
          <p className="text-xs font-semibold text-muted-foreground">E zgjedhur</p>
          <h2 className="truncate text-base font-semibold">{cabinet.name}</h2>
          <p className="text-xs text-muted-foreground">{preset ? "Komponent i punëtorisë" : CABINET_TYPE_LABELS[config.type]}</p>
          <p className="text-xs text-muted-foreground tabular-nums">{sizeInCm(config)}</p>
        </div>
      </div>

      <IssueCard issues={issues} doc={doc} disabled={disabled} openPro={openPro} />

      <Section title="Gjerësia (cm)">
        <div className="flex flex-wrap gap-1.5">
          {widthOptions(config).map((w) => (
            <Pill key={w} pressed={config.width === w} label={`Gjerësia ${cm(w)} cm`} disabled={disabled} onClick={() => config.width !== w && editConfig(cabinet.id, (d) => void (d.width = w))}>
              {cm(w)}
            </Pill>
          ))}
          <Pill pressed={false} label="Gjerësi tjetër (paneli profesional)" disabled={false} onClick={() => openPro(cabinet.id)}>
            …
          </Pill>
        </div>
      </Section>

      {sectionIndex >= 0 ? (
        <Section title={TERMS.drawers}>
          <div className="flex flex-wrap gap-1.5">
            {DRAWER_COUNTS.map((n) => (
              <Pill
                key={n}
                pressed={config.sections[sectionIndex].drawerCount === n}
                label={drawerCount(n)}
                disabled={disabled}
                onClick={() =>
                  editConfig(cabinet.id, (d) => {
                    d.sections[sectionIndex].drawerCount = n;
                    d.sections[sectionIndex].drawerWeights = null;
                  })
                }
              >
                {n}
              </Pill>
            ))}
          </div>
        </Section>
      ) : doorIndex >= 0 ? (
        <Section title="Dyert">
          <div className="flex flex-wrap gap-1.5">
            {[1, 2].map((n) => (
              <Pill
                key={n}
                pressed={config.sections[doorIndex].doorCount === n}
                label={n === 1 ? "1 derë" : `${n} dyer`}
                disabled={disabled}
                onClick={() => editConfig(cabinet.id, (d) => void (d.sections[doorIndex].doorCount = n))}
              >
                {n}
              </Pill>
            ))}
          </div>
        </Section>
      ) : null}

      {hasFronts && (
        <Section title="Ngjyra e kapakëve">
          <div className="flex flex-wrap gap-1">
            {FRONT_SWATCHES.map((c) => (
              <button
                key={c.label}
                type="button"
                aria-label={c.label}
                aria-pressed={currentColor === c.hex}
                title={c.label}
                disabled={disabled}
                onClick={() => {
                  if (setCabinetFinish(cabinet.id, frontSlots, { color: c.hex }) && c.hex) rememberRecentColor(c.hex);
                }}
                className="flex size-11 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
              >
                <span
                  className={cn("size-8 rounded-full border shadow-inner", currentColor === c.hex && "ring-2 ring-primary ring-offset-2", !c.hex && "bg-[linear-gradient(135deg,#fff_45%,#d6d3cd_45%)]")}
                  style={c.hex ? { backgroundColor: c.hex } : undefined}
                />
              </button>
            ))}
          </div>
        </Section>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" className="h-11" disabled={disabled} onClick={duplicateSelected}>
          <Copy aria-hidden /> Dyfisho
        </Button>
        <Button type="button" variant="outline" className="h-11 text-destructive hover:text-destructive" disabled={disabled} onClick={deleteSelected}>
          <Trash2 aria-hidden /> Fshi
        </Button>
      </div>

      <button type="button" onClick={() => openPro(cabinet.id)} className="flex min-h-11 items-center justify-between rounded-md px-2 text-sm font-medium text-primary hover:bg-muted">
        Profesional
        <ChevronRight className="size-4" aria-hidden />
      </button>

      <WorktopRow doc={doc} disabled={disabled} />
      <GapCard doc={doc} disabled={disabled} />
    </div>
  );
}

/** Right panel: a short hint and the countertops when nothing is selected, the few common edits for a cabinet. */
export function LayoutSidePanel() {
  const doc = useLayoutEditor((s) => s.doc);
  const room = useLayoutEditor((s) => s.room);
  const selection = useLayoutEditor((s) => s.selection);
  const canEdit = useLayoutEditor((s) => s.canEdit);
  const issues = useMemo(() => (doc && room ? validateLayout(room, doc) : []), [doc, room]);
  // Cabinet whose full (professional) properties are open.
  const [proFor, setProFor] = useState<string | null>(null);
  if (!doc) return null;
  const cabinet = selection?.kind === "cabinet" ? doc.cabinets.find((c) => c.id === selection.id) : undefined;
  const top = selection?.kind === "countertop" ? doc.countertops.find((t) => t.id === selection.id) : undefined;
  const object = selection?.kind === "object" ? doc.objects?.find((o) => o.id === selection.id) : undefined;
  const openPro = (id: string) => {
    useLayoutEditor.getState().select({ kind: "cabinet", id });
    setProFor(id);
  };

  return (
    <aside aria-label="Vetitë" className="w-80 shrink-0 overflow-y-auto border-l bg-background">
      {cabinet && isFillerItem(cabinet) ? (
        <div className="grid gap-4 p-3">
          <FillerPanel filler={cabinet} disabled={!canEdit} onEdit={useLayoutEditor.getState().editRow} />
          <IssueCard issues={issuesOf(issues, cabinet.id)} doc={doc} disabled={!canEdit} openPro={openPro} />
          <GapCard doc={doc} disabled={!canEdit} />
        </div>
      ) : cabinet ? (
        proFor === cabinet.id ? (
          <>
            <button type="button" onClick={() => setProFor(null)} className="flex min-h-11 w-full items-center gap-1 border-b px-3 text-sm font-medium hover:bg-muted">
              <ChevronLeft className="size-4" aria-hidden /> I thjeshtë
            </button>
            <CabinetProperties key={cabinet.id} cabinet={cabinet} issues={issuesOf(issues, cabinet.id)} disabled={!canEdit} />
          </>
        ) : (
          <SimpleCabinet key={cabinet.id} cabinet={cabinet} issues={issuesOf(issues, cabinet.id)} doc={doc} disabled={!canEdit} openPro={openPro} />
        )
      ) : top ? (
        <CountertopProperties key={top.id} top={top} issues={issuesOf(issues, top.id)} disabled={!canEdit} />
      ) : object ? (
        <ObjectProperties key={object.id} object={object} issues={issuesOf(issues, object.id)} disabled={!canEdit} />
      ) : (
        <NothingSelected doc={doc} issues={issues} disabled={!canEdit} openPro={openPro} />
      )}
    </aside>
  );
}
