"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AppWindow, DoorOpen, Scissors } from "lucide-react";
import { useMemo } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { typedWallName, wallName } from "@/lib/kitchen/room-shapes";

import { wallAngleDeg, wallLength } from "../calculations/geometry";
import { findFreeOffset } from "../calculations/openings";
import { newId } from "../calculations/walls";
import { addOpening, newOpening, splitRoomWall, updateWall, OPENING_DEFAULTS } from "../editor/document-ops";
import { noFreeSpace } from "../labels";
import { wallPropertiesSchema, type WallPropertiesInput, type WallPropertiesValues } from "../schemas/room-forms";
import { useRoomEditor } from "../store/editor-store";
import type { RoomDocument, Wall } from "../types";
import { applyEdit, Field, FormError, ItemActions, mmInput, PanelSection } from "./fields";

export function WallProperties({ doc, wall }: { doc: RoomDocument; wall: Wall }) {
  const length = Math.round(wallLength(wall));
  const values = useMemo<WallPropertiesInput>(
    () => ({
      name: typedWallName(wall) ?? "",
      lengthMm: length,
      thicknessMm: wall.thicknessMm,
      heightMm: wall.heightMm,
      startX: wall.start.x,
      startY: wall.start.y,
      endX: wall.end.x,
      endY: wall.end.y,
    }),
    [wall, length],
  );
  const form = useForm<WallPropertiesInput, unknown, WallPropertiesValues>({ resolver: zodResolver(wallPropertiesSchema), values, mode: "onChange" });
  const { errors } = form.formState;

  const commit = form.handleSubmit((v) => {
    form.clearErrors("root");
    const pointsChanged = v.startX !== wall.start.x || v.startY !== wall.start.y || v.endX !== wall.end.x || v.endY !== wall.end.y;
    const rejected = applyEdit((d) =>
      updateWall(d, wall.id, {
        // An old saved letter shows as an empty field; writing null over it would change an approved design.
        name: v.name === typedWallName(wall) ? wall.name : v.name,
        thicknessMm: v.thicknessMm,
        heightMm: v.heightMm,
        ...(pointsChanged
          ? { start: { x: v.startX, y: v.startY }, end: { x: v.endX, y: v.endY } }
          : { lengthMm: v.lengthMm }),
      }),
    );
    if (rejected) form.setError("root", { message: rejected });
  });

  const addOnWall = (type: "door" | "window") => {
    const width = OPENING_DEFAULTS[type].widthMm;
    const offset = findFreeOffset(wall, doc.openings, width, Math.round(length / 2 - width / 2));
    if (offset === null) {
      form.setError("root", { message: noFreeSpace(type) });
      return;
    }
    const opening = newOpening(type, wall.id, offset);
    const rejected = applyEdit((d) => addOpening(d, opening));
    if (rejected) form.setError("root", { message: rejected });
    else useRoomEditor.getState().setSelection([{ kind: "opening", id: opening.id }]);
  };

  const split = () => {
    const rejected = applyEdit((d) => splitRoomWall(d, wall.id, Math.round(length / 2), newId));
    if (rejected) form.setError("root", { message: rejected });
  };

  return (
    <form onSubmit={commit} onBlur={commit} noValidate className="space-y-5">
      <PanelSection title={wallName(doc.walls, wall.id)}>
        <FormError message={errors.root?.message} />
        <Field id="wall-name" label="Emri (opsional)" placeholder={wallName(doc.walls, wall.id)} register={form.register("name")} error={errors.name} />
        <div className="grid grid-cols-2 gap-2">
          <Field
            id="wall-length"
            label="Gjatësia"
            {...mmInput}
            hint="Lëviz këndin në fund"
            register={form.register("lengthMm", { valueAsNumber: true })}
            error={errors.lengthMm}
          />
          <Field id="wall-thickness" label="Trashësia" {...mmInput} register={form.register("thicknessMm", { valueAsNumber: true })} error={errors.thicknessMm} />
        </div>
        <Field
          id="wall-height"
          label="Lartësia"
          {...mmInput}
          placeholder={`${doc.ceilingHeightMm} (dhoma)`}
          register={form.register("heightMm", { valueAsNumber: true })}
          error={errors.heightMm}
        />
        <p className="text-xs text-muted-foreground">Këndi {Math.round(wallAngleDeg(wall) * 10) / 10}°</p>
      </PanelSection>

      <PanelSection title="Pozicioni">
        <div className="grid grid-cols-2 gap-2">
          <Field id="wall-sx" label="Fillimi X" {...mmInput} register={form.register("startX", { valueAsNumber: true })} error={errors.startX} />
          <Field id="wall-sy" label="Fillimi Y" {...mmInput} register={form.register("startY", { valueAsNumber: true })} error={errors.startY} />
          <Field id="wall-ex" label="Fundi X" {...mmInput} register={form.register("endX", { valueAsNumber: true })} error={errors.endX} />
          <Field id="wall-ey" label="Fundi Y" {...mmInput} register={form.register("endY", { valueAsNumber: true })} error={errors.endY} />
        </div>
        <p className="text-[11px] text-muted-foreground">Kur lëviz një kënd, lëvizin edhe muret e lidhura.</p>
      </PanelSection>

      <PanelSection title="Shto në këtë mur">
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => addOnWall("door")}>
            <DoorOpen aria-hidden /> Derë
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => addOnWall("window")}>
            <AppWindow aria-hidden /> Dritare
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={split} title="Ndaje në dy mure me një kënd të ri">
            <Scissors aria-hidden /> Ndaj
          </Button>
        </div>
      </PanelSection>

      <ItemActions canDuplicate={false} deleteLabel="Fshi murin" />
      <button type="submit" hidden />
    </form>
  );
}
