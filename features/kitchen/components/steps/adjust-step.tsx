"use client";

import { useMemo, useState } from "react";

import { Chip, designButton } from "@/components/layout/design";
import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { roomContext } from "@/features/furniture/layout/collision";
import { useRoomEditor } from "@/features/rooms/store/editor-store";
import { adviseKitchen, countAdvice } from "@/lib/kitchen/advise";
import { wallLetter, wallsByName } from "@/lib/kitchen/room-shapes";
import { findUnit, isFillerItem, kitchenRuns } from "@/lib/kitchen/units";

import { applyLayout } from "../../apply";
import { ADJUST_LABELS as L, WIZARD_LABELS } from "../../labels";
import { useKitchenWizard } from "../../store";
import { useWizard } from "../kitchen-wizard";
import { Layout3d } from "../layout-3d";
import { KitchenPlan } from "../plan/kitchen-plan";
import { WallElevation } from "../plan/wall-elevation";
import { Card, StepButtons, StepLayout } from "../wizard-ui";
import { AdjustPanel } from "./adjust-panel";

const TONES = { good: "success", warning: "attention", idea: "info" } as const;

export function AdjustStep() {
  const { project, go } = useWizard();
  const room = useRoomEditor((s) => s.doc);
  const layout = useLayoutEditor((s) => s.doc);
  const canUndo = useLayoutEditor((s) => s.past.length > 0);
  const fillers = useLayoutEditor((s) => s.fillers);
  const roomId = useKitchenWizard((s) => s.roomId);
  const [tab, setTab] = useState<string | null>(null);
  const [picked, setSelected] = useState<string | null | undefined>(undefined);
  const [allSizes, setAllSizes] = useState(false);
  const ctx = useMemo(() => room && roomContext(room), [room]);
  const runs = useMemo(() => (ctx && layout ? kitchenRuns(ctx, layout) : []), [ctx, layout]);
  const advice = useMemo(() => (ctx && layout ? adviseKitchen(ctx, layout, undefined, fillers) : []), [ctx, layout, fillers]);
  if (!room || !layout || !ctx) return null;

  const walls = wallsByName(room.walls).filter((w) => runs.some((r) => r.frame.wallId === w.id));
  const island = runs.find((r) => r.frame.wallId === null);
  const tabs = [
    { key: "plan", label: L.plan },
    ...walls.map((w) => ({ key: w.id, label: L.wall(wallLetter(room.walls, w.id)) })),
    ...(island ? [{ key: "island", label: L.island }] : []),
    { key: "3d", label: L.view3d },
  ];
  const current = tabs.find((t) => t.key === tab)?.key ?? walls[0]?.id ?? "plan";
  const shown = runs.filter((r) => (current === "island" ? r.frame.wallId === null : r.frame.wallId === current));
  const first = shown.find((r) => r.level === "base")?.units ?? [];
  // The step opens with a cabinet of the first wall selected, so its panel is not empty.
  const selected = picked === undefined ? ((first.find((u) => u.kind !== "corner") ?? first[0])?.id ?? null) : picked;
  const found = selected ? findUnit(runs, selected) : null;
  const counts = countAdvice(advice);

  if (layout.cabinets.length === 0) {
    return (
      <main className="flex-1 px-4 py-5 md:px-6">
        <Card className="space-y-3">
          <p className="text-sm">{L.empty}</p>
          <button type="button" onClick={() => go("kuzhina")} className={designButton("primary")}>
            {L.toKitchen}
          </button>
        </Card>
      </main>
    );
  }

  return (
    <StepLayout
      side="right"
      panel={
        <>
          <AdjustPanel key={selected ?? "none"} ctx={ctx} layout={layout} unit={found?.unit ?? null} run={found?.run ?? null} filler={layout.cabinets.find((c) => c.id === selected && isFillerItem(c)) ?? null} onSelect={setSelected} />
          <a href={`/projects/${project.id}/rooms/${roomId}/furniture`} className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline">
            {WIZARD_LABELS.pro} ›
          </a>
          <StepButtons back="kuzhina" next="perfundo" nextLabel={L.next} />
        </>
      }
    >
      <Card className="space-y-4">
        <h1 className="sr-only">{L.title}</h1>
        <div className="flex flex-wrap justify-between gap-2">
          <div role="group" aria-label={L.tabs} className="flex flex-wrap gap-1.5">
            {tabs.map((t) => (
              <button key={t.key} type="button" aria-pressed={current === t.key} onClick={() => setTab(t.key)} className="min-h-11 rounded-lg border border-line-strong px-4 text-[15px] aria-pressed:border-2 aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:font-semibold aria-pressed:text-primary">
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" disabled={!canUndo || !project.canEdit} onClick={() => useLayoutEditor.getState().undo()} className={designButton("secondary")}>
              {L.undo}
            </button>
            <button type="button" aria-pressed={allSizes} onClick={() => setAllSizes(!allSizes)} className={designButton("secondary", "aria-pressed:border-primary aria-pressed:text-primary")}>
              {L.allSizes}
            </button>
          </div>
        </div>
        {current === "3d" ? (
          <Layout3d />
        ) : current === "plan" ? (
          <KitchenPlan room={room} layout={layout} wallLabels={allSizes} selectedId={selected} onSelect={setSelected} className="max-h-[56vh]" />
        ) : (
          <WallElevation ctx={ctx} layout={layout} runs={shown} frame={shown[0].frame} selectedId={selected} onSelect={setSelected} allSizes={allSizes} />
        )}
      </Card>
      <Card className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">{L.advisor}</h2>
          <p className="text-[13px] text-muted-foreground">{L.counts(counts.good, counts.warning, counts.idea)}</p>
        </div>
        {advice.length === 0 ? (
          <p className="text-sm text-muted-foreground">{L.noAdvice}</p>
        ) : (
          <ul className="space-y-2">
            {advice.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3">
                <Chip tone={TONES[a.severity]} className="w-24 justify-center">
                  {L.tones[a.severity]}
                </Chip>
                <span className="min-w-0 flex-1 text-sm">{a.message}</span>
                {a.fix && project.canEdit && (
                  <button type="button" onClick={() => applyLayout(a.fix!)} className={designButton("secondary", "h-11")}>
                    {L.apply}
                  </button>
                )}
                {project.canEdit &&
                  a.options?.map((o) => (
                    <button key={o.label} type="button" onClick={() => applyLayout(o.layout)} className={designButton("secondary", "h-11")}>
                      {o.label}
                    </button>
                  ))}
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">{L.applyNote}</p>
      </Card>
    </StepLayout>
  );
}
