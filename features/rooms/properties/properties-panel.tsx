"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle } from "lucide-react";
import { useMemo } from "react";
import { useForm } from "react-hook-form";

import { wallName } from "@/lib/kitchen/room-shapes";

import { validateRoom } from "../calculations/validation";
import { prevIndex } from "../calculations/walls";
import { moveRoomCorner } from "../editor/document-ops";
import { cornerPropertiesSchema, type CornerPropertiesValues } from "../schemas/room-forms";
import { useRoomEditor } from "../store/editor-store";
import type { RoomDocument, Wall } from "../types";
import { applyEdit, Field, FormError, ItemActions, mmInput, PanelSection } from "./fields";
import { ObstacleProperties } from "./obstacle-properties";
import { OpeningProperties } from "./opening-properties";
import { RoomProperties } from "./room-properties";
import { WallProperties } from "./wall-properties";

function CornerProperties({ doc, wall }: { doc: RoomDocument; wall: Wall }) {
  const values = useMemo(() => ({ x: wall.start.x, y: wall.start.y }), [wall.start.x, wall.start.y]);
  const form = useForm<CornerPropertiesValues>({ resolver: zodResolver(cornerPropertiesSchema), values, mode: "onChange" });
  const { errors } = form.formState;
  const commit = form.handleSubmit((v) => {
    form.clearErrors("root");
    const rejected = applyEdit((d) => moveRoomCorner(d, wall.id, v));
    if (rejected) form.setError("root", { message: rejected });
  });
  const index = doc.walls.findIndex((w) => w.id === wall.id);
  const previous = doc.walls[prevIndex(index, doc.walls.length)];

  return (
    <form onSubmit={commit} onBlur={commit} noValidate className="space-y-5">
      <PanelSection title={`Këndi ${index + 1}`}>
        <FormError message={errors.root?.message} />
        <p className="text-xs text-muted-foreground">
          Këtu takohen {wallName(doc.walls, previous.id)} dhe {wallName(doc.walls, wall.id)}. Kur lëviz këndi, lëvizin të dy muret.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Field id="corner-x" label="X" {...mmInput} register={form.register("x", { valueAsNumber: true })} error={errors.x} />
          <Field id="corner-y" label="Y" {...mmInput} register={form.register("y", { valueAsNumber: true })} error={errors.y} />
        </div>
      </PanelSection>
      <button type="submit" hidden />
    </form>
  );
}

function Issues({ doc }: { doc: RoomDocument }) {
  const issues = useMemo(() => validateRoom(doc), [doc]);
  const setSelection = useRoomEditor((s) => s.setSelection);
  if (issues.length === 0) return null;
  return (
    <PanelSection title={`Probleme (${issues.length})`}>
      <ul className="space-y-1">
        {issues.slice(0, 20).map((issue) => (
          <li key={issue.key}>
            <button
              type="button"
              className="flex w-full items-start gap-1.5 rounded-md px-1 py-0.5 text-left text-xs text-destructive hover:bg-destructive/10"
              onClick={() => {
                const target = issue.target;
                if (target && target.kind !== "room") setSelection([{ kind: target.kind, id: target.id }]);
                else setSelection([]);
              }}
            >
              <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {issue.message}
            </button>
          </li>
        ))}
      </ul>
      <p className="text-[11px] text-muted-foreground">Dhoma ruhet pasi të rregullohen të gjitha problemet.</p>
    </PanelSection>
  );
}

export function PropertiesPanel() {
  const doc = useRoomEditor((s) => s.doc);
  const selection = useRoomEditor((s) => s.selection);
  const canEdit = useRoomEditor((s) => s.canEdit);
  if (!doc) return null;

  let content: React.ReactNode;
  const item = selection.length === 1 ? selection[0] : null;
  const wall = item && (item.kind === "wall" || item.kind === "corner") ? doc.walls.find((w) => w.id === item.id) : undefined;
  const opening = item?.kind === "opening" ? doc.openings.find((o) => o.id === item.id) : undefined;
  const obstacle = item?.kind === "obstacle" ? doc.obstacles.find((o) => o.id === item.id) : undefined;

  if (selection.length > 1) {
    content = (
      <PanelSection title={`${selection.length} elemente të zgjedhura`}>
        <p className="text-xs text-muted-foreground">Tërhiqi për t’i lëvizur bashkë elementet e zgjedhura, ose përdor shigjetat e tastierës.</p>
        <ItemActions />
      </PanelSection>
    );
  } else if (wall && item?.kind === "corner") content = <CornerProperties key={wall.id} doc={doc} wall={wall} />;
  else if (wall) content = <WallProperties key={wall.id} doc={doc} wall={wall} />;
  else if (opening) content = <OpeningProperties key={opening.id} doc={doc} opening={opening} />;
  else if (obstacle) content = <ObstacleProperties key={obstacle.id} doc={doc} obstacle={obstacle} />;
  else content = <RoomProperties doc={doc} />;

  return (
    <aside aria-label="Vetitë" className="flex w-72 shrink-0 flex-col gap-6 overflow-y-auto border-l bg-background p-3">
      <fieldset disabled={!canEdit} className="min-w-0 space-y-6">
        {content}
      </fieldset>
      <Issues doc={doc} />
    </aside>
  );
}
