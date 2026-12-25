"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

import { Tile } from "@/components/layout/design";
import { Skeleton } from "@/components/ui/skeleton";
import { updateRoom } from "@/features/rooms/editor/document-ops";
import { useRoomEditor } from "@/features/rooms/store/editor-store";
import { defaultDims, detectRoomShape, dimError, reshapeRoom, SHAPE_DIMS, WALL_MAX_MM, WALL_MIN_MM, type DimKey, type RoomDims, type RoomShape } from "@/lib/kitchen/room-shapes";

import { ROOM_LABELS as L, WIZARD_LABELS } from "../../labels";
import { useKitchenWizard } from "../../store";
import { useWizard } from "../kitchen-wizard";
import { Card, FieldLabel, MmField, PlanHeader, StepButtons, StepLayout, StepTitle } from "../wizard-ui";

export const RoomPlanCanvas = dynamic(() => import("../plan/room-plan-canvas"), { ssr: false, loading: () => <Skeleton className="h-[clamp(420px,68vh,640px)] rounded-[10px]" /> });

const ICONS: Record<RoomShape, string> = {
  rectangle: "M4 5h32v24H4z",
  l: "M4 5h32v13H20v11H4z",
  u: "M4 5h32v24H26V17H14v12H4z",
};

const CEILING = { min: 2000, max: 5000 };

export function RoomStep() {
  const { project } = useWizard();
  const doc = useRoomEditor((s) => s.doc);
  const draft = useKitchenWizard((s) => s.draft);
  // Measurements that do not form a room yet stay here until the others are typed too.
  const [pending, setPending] = useState<RoomDims | null>(null);
  if (!doc) return null;

  const current = detectRoomShape(doc.walls);
  const dims = pending ?? current?.dims;
  const error = current && pending ? dimError(current.shape, pending) : null;
  const disabled = !project.canEdit;

  const apply = (shape: RoomShape, next: RoomDims) => {
    if (dimError(shape, next)) {
      setPending(next);
      return;
    }
    setPending(null);
    useRoomEditor.getState().apply((d) => reshapeRoom(d, shape, next));
  };
  const setDim = (key: DimKey, value: number) => {
    if (current && dims) apply(current.shape, { ...dims, [key]: value });
  };
  const proLink = draft ? (
    <span className="font-medium">{WIZARD_LABELS.pro}</span>
  ) : (
    <a href={`/projects/${project.id}/rooms/${doc.id}`} className="font-medium text-primary underline">
      {WIZARD_LABELS.pro}
    </a>
  );

  return (
    <StepLayout
      panel={
        <>
          <StepTitle title={L.title} hint={L.hint} />
          {current && dims ? (
            <>
              <div>
                <FieldLabel>{L.shape}</FieldLabel>
                <div role="group" aria-label={L.shape} className="grid grid-cols-3 gap-2">
                  {(["rectangle", "l", "u"] as const).map((shape) => (
                    <Tile
                      key={shape}
                      on={current.shape === shape}
                      disabled={disabled}
                      className="flex flex-col items-center justify-center gap-2 px-1 text-[13px]"
                      onClick={() => current.shape !== shape && apply(shape, defaultDims(shape, current.dims.a, current.dims.b))}
                    >
                      <svg viewBox="0 0 40 34" className="h-8 w-10" aria-hidden>
                        <path d={ICONS[shape]} fill="none" stroke="currentColor" strokeWidth={2.5} />
                      </svg>
                      {L.shapes[shape]}
                    </Tile>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {SHAPE_DIMS[current.shape].map((key) => (
                  <MmField key={key} label={L.dims[key]} value={dims[key]} min={WALL_MIN_MM} max={WALL_MAX_MM} disabled={disabled} error={error?.key === key ? L.shapeError : null} onChange={(v) => setDim(key, v)} />
                ))}
                <Height disabled={disabled} />
                <div>
                  <p className="mb-1.5 text-[13px] font-semibold text-ink-2">{L.thickness}</p>
                  <p className="flex min-h-11 items-center text-[15px] text-muted-foreground">{L.thicknessValue(doc.walls[0].thicknessMm)}</p>
                </div>
              </div>
              <p className="rounded-[10px] bg-surface-2/60 p-3 text-[13px] leading-snug text-muted-foreground">
                {L.proNote}
                {proLink}
                {L.proNoteEnd}
              </p>
            </>
          ) : (
            <>
              <p className="rounded-[10px] bg-surface-2/60 p-3 text-[13px] leading-snug text-muted-foreground">
                {L.freeShape}
                {proLink}.
              </p>
              <Height disabled={disabled} />
            </>
          )}
          <StepButtons next="dyer" nextLabel={L.next} disabled={error !== null} />
        </>
      }
    >
      <Card>
        <PlanHeader title={L.plan} hint={L.planHint} />
        <RoomPlanCanvas />
      </Card>
    </StepLayout>
  );
}

function Height({ disabled }: { disabled: boolean }) {
  const height = useRoomEditor((s) => s.doc?.ceilingHeightMm ?? 0);
  return <MmField label={L.height} value={height} min={CEILING.min} max={CEILING.max} disabled={disabled} onChange={(v) => useRoomEditor.getState().apply((d) => updateRoom(d, { ceilingHeightMm: v }))} />;
}
