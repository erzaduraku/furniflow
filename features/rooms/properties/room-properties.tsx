"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo } from "react";
import { useForm } from "react-hook-form";

import { signedArea, polygonOf } from "../calculations/geometry";
import { perimeterMm, rectangleSize } from "../calculations/walls";
import { resizeRectangleRoom, setAllWallThickness, updateRoom } from "../editor/document-ops";
import { formatArea, formatMm, ROOM_TYPE_ITEMS } from "../format";
import { roomPropertiesSchema, type RoomPropertiesInput, type RoomPropertiesValues } from "../schemas/room-forms";
import type { RoomDocument } from "../types";
import { applyEdit, Field, FormError, mmInput, PanelSection, SelectField } from "./fields";

export function RoomProperties({ doc }: { doc: RoomDocument }) {
  const rect = rectangleSize(doc.walls);
  const thickness = doc.walls.every((w) => w.thicknessMm === doc.walls[0]?.thicknessMm) ? (doc.walls[0]?.thicknessMm ?? null) : null;

  const values = useMemo<RoomPropertiesInput>(
    () => ({
      name: doc.name,
      roomType: doc.roomType,
      ceilingHeightMm: doc.ceilingHeightMm,
      widthMm: rect?.widthMm ?? null,
      lengthMm: rect?.lengthMm ?? null,
      wallThicknessMm: thickness,
    }),
    [doc.name, doc.roomType, doc.ceilingHeightMm, rect?.widthMm, rect?.lengthMm, thickness],
  );
  const form = useForm<RoomPropertiesInput, unknown, RoomPropertiesValues>({ resolver: zodResolver(roomPropertiesSchema), values, mode: "onChange" });
  const { errors } = form.formState;

  const commit = form.handleSubmit((v) => {
    form.clearErrors("root");
    const rejected = applyEdit((d) => {
      let next = updateRoom(d, { name: v.name, roomType: v.roomType, ceilingHeightMm: v.ceilingHeightMm });
      if (rect && v.widthMm !== null && v.lengthMm !== null) next = resizeRectangleRoom(next, v.widthMm, v.lengthMm);
      if (v.wallThicknessMm !== null) next = setAllWallThickness(next, v.wallThicknessMm);
      return next;
    });
    if (rejected) form.setError("root", { message: rejected });
  });

  const area = Math.abs(signedArea(polygonOf(doc.walls)));

  return (
    <form onSubmit={commit} onBlur={commit} noValidate className="space-y-5">
      <PanelSection title="Dhoma">
        <FormError message={errors.root?.message} />
        <Field id="room-name" label="Emri" register={form.register("name")} error={errors.name} className="h-8" />
        <SelectField control={form.control} name="roomType" id="room-type" label="Lloji i dhomës" items={ROOM_TYPE_ITEMS} onCommit={commit} />
        <Field id="room-height" label="Lartësia e dhomës" {...mmInput} register={form.register("ceilingHeightMm", { valueAsNumber: true })} error={errors.ceilingHeightMm} />
      </PanelSection>

      <PanelSection title="Masat">
        {rect ? (
          <div className="grid grid-cols-2 gap-2">
            <Field id="room-width" label="Gjerësia" {...mmInput} register={form.register("widthMm", { valueAsNumber: true })} error={errors.widthMm} />
            <Field id="room-length" label="Gjatësia" {...mmInput} register={form.register("lengthMm", { valueAsNumber: true })} error={errors.lengthMm} />
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Formë e lirë: zgjidh një mur ose tërhiq këndet për t’i ndryshuar masat.</p>
        )}
        <Field
          id="room-thickness"
          label="Trashësia (të gjitha muret)"
          {...mmInput}
          placeholder="Të ndryshme"
          register={form.register("wallThicknessMm", { valueAsNumber: true })}
          error={errors.wallThicknessMm}
        />
        <dl className="grid grid-cols-3 gap-2 text-xs">
          <div>
            <dt className="text-muted-foreground">Sipërfaqja</dt>
            <dd className="font-medium tabular-nums">{formatArea(area)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Perimetri</dt>
            <dd className="font-medium tabular-nums">{formatMm(perimeterMm(doc.walls))}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Muret</dt>
            <dd className="font-medium tabular-nums">{doc.walls.length}</dd>
          </div>
        </dl>
      </PanelSection>
      <button type="submit" hidden />
    </form>
  );
}
