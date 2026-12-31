"use client";

import { useEffect, useMemo, useState } from "react";

import { Chip, designButton } from "@/components/layout/design";
import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { roomContext } from "@/features/furniture/layout/collision";
import { useRoomEditor } from "@/features/rooms/store/editor-store";
import { adviseKitchen, countAdvice } from "@/lib/kitchen/advise";
import { wallLetter, wallsByName } from "@/lib/kitchen/room-shapes";
import { findUnit, isFillerItem, kitchenRuns } from "@/lib/kitchen/units";

import { applyLayout } from "../../apply";
import { cancelDrag } from "../../editor/gestures";
import { resetTools, useTools } from "../../editor/tools-store";
import { useKitchenShortcuts } from "../../editor/use-kitchen-shortcuts";
import { ADJUST_LABELS as L } from "../../labels";
import { useKitchenWizard } from "../../store";
import { useWizard } from "../kitchen-wizard";
import { Layout3d } from "../layout-3d";
import { AdjustPlan } from "../plan/adjust-plan";
import { ValueBox } from "../plan/value-box";
import { WallElevation } from "../plan/wall-elevation";
import { Card, ProLink, StepButtons, StepLayout } from "../wizard-ui";
import { AdjustHints } from "./adjust-hints";
import { AdjustPanel } from "./adjust-panel";
import { AdjustToolbar, ToolStrip } from "./adjust-toolbar";
import { GroupPanel } from "./group-panel";

const TONES = { good: "success", warning: "attention", idea: "info" } as const;

export function AdjustStep() {
  const { project, go } = useWizard();
  const room = useRoomEditor((s) => s.doc);
  const layout = useLayoutEditor((s) => s.doc);
  const preview = useLayoutEditor((s) => s.preview);
  const fillers = useLayoutEditor((s) => s.fillers);
  const roomId = useKitchenWizard((s) => s.roomId);
  const [tab, setTab] = useState<string | null>(null);
  const picked = useTools((s) => s.selected);
  const [help, setHelp] = useState(false);
  const [allSizes, setAllSizes] = useState(false);
  const ctx = useMemo(() => room && roomContext(room), [room]);
  const runs = useMemo(() => (ctx && layout ? kitchenRuns(ctx, layout) : []), [ctx, layout]);
  const advice = useMemo(() => (ctx && layout ? adviseKitchen(ctx, layout, undefined, fillers) : []), [ctx, layout, fillers]);
  // During a drag the drawings show the kitchen as it would become; the panel and the advice stay with the saved one.
  const drawn = preview ?? layout;
  const drawnRuns = useMemo(() => (ctx && drawn && drawn !== layout ? kitchenRuns(ctx, drawn) : runs), [ctx, drawn, layout, runs]);

  const walls = useMemo(() => (room ? wallsByName(room.walls).filter((w) => runs.some((r) => r.frame.wallId === w.id)) : []), [room, runs]);
  const current = tab === "plan" || tab === "3d" || walls.some((w) => w.id === tab) || (tab === "island" && runs.some((r) => r.frame.wallId === null)) ? tab : (walls[0]?.id ?? "plan");
  const selected = useMemo(() => {
    const known = (id: string) => Boolean(findUnit(runs, id) || layout?.cabinets.some((c) => c.id === id));
    if (picked) return picked.filter(known);
    // The step opens with a cabinet of the first wall selected, so its panel is not empty.
    const first = runs.find((r) => r.level === "base" && r.frame.wallId === (current === "island" ? null : current))?.units ?? [];
    return [first.find((u) => u.kind !== "corner") ?? first[0]].flatMap((u) => (u ? [u.id] : []));
  }, [picked, runs, layout, current]);
  useKitchenShortcuts(selected);
  useEffect(
    () => () => {
      cancelDrag();
      resetTools();
    },
    [],
  );
  if (!room || !layout || !ctx || !drawn) return null;

  const island = runs.find((r) => r.frame.wallId === null);
  const tabs = [
    { key: "plan", label: L.plan },
    ...walls.map((w) => ({ key: w.id, label: L.wall(wallLetter(room.walls, w.id)) })),
    ...(island ? [{ key: "island", label: L.island }] : []),
    { key: "3d", label: L.view3d },
  ];
  const shown = drawnRuns.filter((r) => (current === "island" ? r.frame.wallId === null : r.frame.wallId === current));
  const units = selected.flatMap((id) => findUnit(runs, id)?.unit ?? []);
  const only = selected.length === 1 ? selected[0] : null;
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
          {units.length > 1 ? (
            <GroupPanel layout={layout} units={units} disabled={!project.canEdit} />
          ) : (
            <AdjustPanel key={only ?? "none"} layout={layout} unit={units[0] ?? null} filler={layout.cabinets.find((c) => c.id === only && isFillerItem(c)) ?? null} />
          )}
          <ProLink roomId={roomId} />
          <StepButtons back="kuzhina" next="perfundo" nextLabel={L.next} />
        </>
      }
    >
      <Card className="space-y-4">
        <h1 className="sr-only">{L.title}</h1>
        <div className="flex flex-wrap justify-between gap-2">
          <div role="group" aria-label={L.tabs} className="flex flex-wrap gap-1.5">
            {tabs.map((t) => (
              <button key={t.key} type="button" aria-pressed={current === t.key} onClick={() => (cancelDrag(), setTab(t.key))} className="min-h-11 rounded-lg border border-line-strong px-4 text-[15px] aria-pressed:border-2 aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:font-semibold aria-pressed:text-primary">
                {t.label}
              </button>
            ))}
          </div>
          <AdjustToolbar disabled={!project.canEdit} help={help} onHelp={setHelp}>
            <button type="button" aria-pressed={allSizes} onClick={() => setAllSizes(!allSizes)} className={designButton("secondary", "aria-pressed:border-primary aria-pressed:text-primary")}>
              {L.allSizes}
            </button>
          </AdjustToolbar>
        </div>
        {project.canEdit && <AdjustHints />}
        {current === "3d" ? (
          <Layout3d selected={selected} />
        ) : current === "plan" || shown.length === 0 ? (
          <AdjustPlan ctx={ctx} layout={drawn} selected={selected} allSizes={allSizes} />
        ) : (
          <WallElevation key={current} ctx={ctx} layout={drawn} runs={shown} frame={shown[0].frame} selected={selected} allSizes={allSizes} />
        )}
        <ToolStrip help={help} in3d={current === "3d"} />
        <ValueBox />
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
                  <button type="button" onClick={() => (cancelDrag(), applyLayout(a.fix!))} className={designButton("secondary", "h-11")}>
                    {L.apply}
                  </button>
                )}
                {project.canEdit &&
                  a.options?.map((o) => (
                    <button key={o.label} type="button" onClick={() => (cancelDrag(), applyLayout(o.layout))} className={designButton("secondary", "h-11")}>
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
