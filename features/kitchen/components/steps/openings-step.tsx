"use client";

import { useState } from "react";

import { designButton } from "@/components/layout/design";
import { roomBounds, wallLength } from "@/features/rooms/calculations/geometry";
import { deleteItems, updateObstacle, updateOpening } from "@/features/rooms/editor/document-ops";
import { useRoomEditor } from "@/features/rooms/store/editor-store";
import type { Obstacle, Opening, RoomDocument, SelectionItem } from "@/features/rooms/types";
import { wallLetter, wallName, wallsByName } from "@/lib/kitchen/room-shapes";

import { OPENING_LABELS as L, ROOM_LABELS } from "../../labels";
import { addItem, moveToWall, startCorner, type NewItem } from "../../room-items";
import { useWizard } from "../kitchen-wizard";
import { Card, Choices, MmField, PlanHeader, StepButtons, StepLayout, StepTitle } from "../wizard-ui";
import { RoomPlanCanvas } from "./room-step";

const edit = (change: (doc: RoomDocument) => RoomDocument) => useRoomEditor.getState().apply(change, { reject: "new-issues" });

export function OpeningsStep() {
  const { project } = useWizard();
  const doc = useRoomEditor((s) => s.doc);
  const selection = useRoomEditor((s) => s.selection);
  const notice = useRoomEditor((s) => s.notice);
  const [others, setOthers] = useState(false);
  const [full, setFull] = useState(false);
  if (!doc) return null;

  const add = (type: NewItem) => {
    const added = addItem(doc, type);
    const ok = added !== null && edit(() => added.doc);
    setFull(!ok);
    setOthers(false);
    if (ok) useRoomEditor.getState().setSelection([added.item]);
  };
  const items: SelectionItem[] = [...doc.openings.map((o) => ({ kind: "opening" as const, id: o.id })), ...doc.obstacles.map((o) => ({ kind: "obstacle" as const, id: o.id }))];
  const n = doc.walls.length;
  const note = n >= 4 ? L.wallsNote({ top: wallLetter(doc.walls, doc.walls[0].id), left: wallLetter(doc.walls, doc.walls[n - 1].id), bottom: wallLetter(doc.walls, doc.walls[n - 2].id) }) : undefined;

  return (
    <StepLayout
      panel={
        <>
          <StepTitle title={L.title} hint={L.hint} />
          {project.canEdit && (
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["door", L.addDoor],
                  ["window", L.addWindow],
                  ["water_connection", L.addWater],
                ] as const
              ).map(([type, label]) => (
                <button key={type} type="button" onClick={() => add(type)} className={designButton("secondary", "h-11 px-3.5")}>
                  {label}
                </button>
              ))}
              <button type="button" aria-expanded={others} onClick={() => setOthers(!others)} className={designButton("secondary", "h-11 px-3.5")}>
                {L.addOther}
              </button>
              {others && <Choices label={L.addOther} value={null} onChange={add} options={(["radiator", "column", "socket"] as const).map((value) => ({ value, label: L.others[value] }))} />}
            </div>
          )}
          {(full || notice) && (
            <p role="alert" className="rounded-lg bg-attention-soft px-3 py-2 text-[13px] text-attention-foreground">
              {L.noSpace}
            </p>
          )}
          {items.length === 0 ? (
            <p className="text-sm text-muted-foreground">{L.empty}</p>
          ) : (
            <ul className="space-y-2.5">
              {items.map((item) => (
                <li key={item.id}>
                  <ItemCard doc={doc} item={item} selected={selection.some((s) => s.id === item.id)} canEdit={project.canEdit} />
                </li>
              ))}
            </ul>
          )}
          <StepButtons back="dhoma" next="kuzhina" nextLabel={L.next} />
        </>
      }
    >
      <Card>
        <PlanHeader title={ROOM_LABELS.plan} hint={L.planHint} />
        <RoomPlanCanvas editable dimensions={false} note={note} />
      </Card>
    </StepLayout>
  );
}

function ItemCard({ doc, item, selected, canEdit }: { doc: RoomDocument; item: SelectionItem; selected: boolean; canEdit: boolean }) {
  const opening = item.kind === "opening" ? doc.openings.find((o) => o.id === item.id) : undefined;
  const obstacle = item.kind === "obstacle" ? doc.obstacles.find((o) => o.id === item.id) : undefined;
  const source = opening ?? obstacle;
  if (!source) return null;
  const wall = doc.walls.find((w) => w.id === source.wallId);
  const name = opening ? L.names[opening.type] : L.names[obstacle!.type === "other" ? "custom" : obstacle!.type];
  const title = [name, wall ? wallName(doc.walls, wall.id) : null].filter(Boolean).join(" · ");
  const corner = wall ? startCorner(wall) : "";

  if (!selected) {
    const isWater = obstacle?.type === "water_connection" || obstacle?.type === "drainage";
    const summary = opening
      ? L.summary(opening.widthMm, opening.offsetMm, corner) + (opening.type === "door" ? L.opensSummary(opening.opensInward) : "")
      : isWater
        ? L.waterSummary(Math.round(obstacle!.xMm + obstacle!.widthMm / 2), corner)
        : wall
          ? L.summary(obstacle!.widthMm, obstacle!.xMm, corner)
          : L.columnSummary(obstacle!.widthMm, obstacle!.depthMm);
    return (
      <button type="button" onClick={() => useRoomEditor.getState().setSelection([item])} className="w-full rounded-lg border border-line-strong bg-card px-3.5 py-3 text-left hover:border-primary">
        <span className="block text-[15px] font-semibold">{title}</span>
        <span className="block text-[13px] text-muted-foreground">{summary}</span>
      </button>
    );
  }

  return (
    <div className="space-y-3 rounded-lg border-2 border-primary bg-accent/40 p-3.5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        <span className="text-[13px] text-muted-foreground">{L.selected}</span>
      </div>
      {opening ? <OpeningFields doc={doc} opening={opening} disabled={!canEdit} /> : <ObstacleFields doc={doc} obstacle={obstacle!} disabled={!canEdit} />}
      {wall && (
        <Choices
          label={L.wall}
          value={wall.id}
          disabled={!canEdit}
          onChange={(id) => edit((d) => moveToWall(d, item, id))}
          options={wallsByName(doc.walls).map((w) => ({ value: w.id, label: wallLetter(doc.walls, w.id), title: wallName(doc.walls, w.id) }))}
          itemClassName="min-w-11 px-2"
        />
      )}
      {canEdit && (
        <button type="button" onClick={() => edit((d) => deleteItems(d, [item]))} className="min-h-11 text-sm font-medium text-destructive hover:underline">
          {L.remove}
        </button>
      )}
    </div>
  );
}

function OpeningFields({ doc, opening: o, disabled }: { doc: RoomDocument; opening: Opening; disabled: boolean }) {
  const wall = doc.walls.find((w) => w.id === o.wallId)!;
  const length = Math.floor(wallLength(wall));
  const set = (patch: Partial<Omit<Opening, "id">>) => void edit((d) => updateOpening(d, o.id, patch));
  const ceiling = doc.ceilingHeightMm;
  return (
    <>
      <div className="grid grid-cols-2 gap-2.5">
        <MmField label={L.width} value={o.widthMm} min={300} max={length - o.offsetMm} disabled={disabled} onChange={(widthMm) => set({ widthMm })} />
        <MmField label={`${L.fromCorner} ${startCorner(wall)}`} value={o.offsetMm} min={0} max={length - o.widthMm} disabled={disabled} onChange={(offsetMm) => set({ offsetMm })} />
        {o.type === "window" && <MmField label={L.sill} value={o.sillHeightMm} min={0} max={ceiling - o.heightMm} disabled={disabled} onChange={(sillHeightMm) => set({ sillHeightMm })} />}
        <MmField label={L.height} value={o.heightMm} min={300} max={ceiling - o.sillHeightMm} disabled={disabled} onChange={(heightMm) => set({ heightMm })} />
      </div>
      {o.type === "door" && (
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          <Choices
            label={L.opens}
            value={o.opensInward ? "in" : "out"}
            disabled={disabled}
            onChange={(v) => set({ opensInward: v === "in" })}
            options={[
              { value: "in", label: L.opensInward },
              { value: "out", label: L.opensOutward },
            ]}
          />
          {(o.swing === "left" || o.swing === "right") && (
            <Choices
              label={L.hinge}
              value={o.swing}
              disabled={disabled}
              onChange={(swing) => set({ swing })}
              options={[
                { value: "left" as const, label: `${L.hinge} 1` },
                { value: "right" as const, label: `${L.hinge} 2` },
              ]}
            />
          )}
        </div>
      )}
    </>
  );
}

function ObstacleFields({ doc, obstacle: o, disabled }: { doc: RoomDocument; obstacle: Obstacle; disabled: boolean }) {
  const set = (patch: Partial<Omit<Obstacle, "id">>) => void edit((d) => updateObstacle(d, o.id, patch));
  const wall = doc.walls.find((w) => w.id === o.wallId);
  const ceiling = doc.ceilingHeightMm;
  if (wall) {
    const length = Math.floor(wallLength(wall));
    const half = Math.round(o.widthMm / 2);
    const point = o.type === "water_connection" || o.type === "drainage" || o.type === "socket";
    return (
      <div className="grid grid-cols-2 gap-2.5">
        {/* Connections are points: their distance is measured to the middle. */}
        <MmField label={`${L.fromCorner} ${startCorner(wall)}`} value={point ? o.xMm + half : o.xMm} min={point ? half : 0} max={length - (point ? half : o.widthMm)} disabled={disabled} onChange={(v) => set({ xMm: point ? v - half : v })} />
        <MmField label={L.elevation} value={o.zMm} min={0} max={ceiling - o.heightMm} disabled={disabled} onChange={(zMm) => set({ zMm })} />
        {!point && <MmField label={L.width} value={o.widthMm} min={50} max={length - o.xMm} disabled={disabled} onChange={(widthMm) => set({ widthMm })} />}
        {!point && <MmField label={L.height} value={o.heightMm} min={50} max={ceiling - o.zMm} disabled={disabled} onChange={(heightMm) => set({ heightMm })} />}
      </div>
    );
  }
  const bounds = roomBounds(doc.walls);
  if (!bounds) return null;
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <MmField label={L.fromLeft} value={Math.round(o.xMm - o.widthMm / 2 - bounds.minX)} min={0} max={bounds.maxX - bounds.minX - o.widthMm} disabled={disabled} onChange={(v) => set({ xMm: Math.round(bounds.minX + v + o.widthMm / 2) })} />
      <MmField label={L.fromTop} value={Math.round(o.yMm - o.depthMm / 2 - bounds.minY)} min={0} max={bounds.maxY - bounds.minY - o.depthMm} disabled={disabled} onChange={(v) => set({ yMm: Math.round(bounds.minY + v + o.depthMm / 2) })} />
      <MmField label={L.width} value={o.widthMm} min={50} max={3000} disabled={disabled} onChange={(widthMm) => set({ widthMm })} />
      <MmField label={L.depth} value={o.depthMm} min={50} max={3000} disabled={disabled} onChange={(depthMm) => set({ depthMm })} />
    </div>
  );
}
