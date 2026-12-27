"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo } from "react";
import { useForm } from "react-hook-form";

import { wallName, wallsByName } from "@/lib/kitchen/room-shapes";
import { OBSTACLE_TYPES } from "@/lib/validation/room";

import { wallLength } from "../calculations/geometry";
import { OBSTACLE_SPECS } from "../calculations/obstacles";
import { setObstacleWall, updateObstacle } from "../editor/document-ops";
import { formatMm } from "../format";
import { NO_WALL, obstaclePropertiesSchema, type ObstaclePropertiesInput, type ObstaclePropertiesValues } from "../schemas/room-forms";
import type { Obstacle, RoomDocument } from "../types";
import { applyEdit, Field, FormError, ItemActions, mmInput, PanelSection, SelectField } from "./fields";

export function ObstacleProperties({ doc, obstacle }: { doc: RoomDocument; obstacle: Obstacle }) {
  const spec = OBSTACLE_SPECS[obstacle.type];
  const wall = obstacle.wallId ? doc.walls.find((w) => w.id === obstacle.wallId) : undefined;
  const values = useMemo<ObstaclePropertiesInput>(
    () => ({
      type: obstacle.type,
      label: obstacle.label ?? "",
      wallId: obstacle.wallId ?? NO_WALL,
      widthMm: obstacle.widthMm,
      depthMm: obstacle.depthMm,
      heightMm: obstacle.heightMm,
      zMm: obstacle.zMm,
      xMm: obstacle.xMm,
      yMm: obstacle.yMm,
      rotationDeg: obstacle.rotationDeg,
    }),
    [obstacle],
  );
  const form = useForm<ObstaclePropertiesInput, unknown, ObstaclePropertiesValues>({ resolver: zodResolver(obstaclePropertiesSchema), values, mode: "onChange" });
  const { errors } = form.formState;

  const commit = form.handleSubmit((v) => {
    form.clearErrors("root");
    const targetWall = v.wallId === NO_WALL ? null : v.wallId;
    const rejected = applyEdit((d) => {
      // Changing the wall converts coordinates first; the other fields then apply in the new frame.
      if (targetWall !== obstacle.wallId) return updateObstacle(setObstacleWall(d, obstacle.id, targetWall), obstacle.id, { type: v.type, label: v.label });
      return updateObstacle(d, obstacle.id, {
        type: v.type,
        label: v.label,
        widthMm: v.widthMm,
        depthMm: v.depthMm,
        heightMm: v.heightMm,
        zMm: v.zMm,
        xMm: v.xMm,
        yMm: v.yMm,
        rotationDeg: obstacle.wallId ? 0 : Math.round(v.rotationDeg * 100) / 100,
      });
    });
    if (rejected) form.setError("root", { message: rejected });
  });

  const wallItems = [
    ...(spec.mounting === "wall" ? [] : [{ value: NO_WALL, label: "Pa mur (në dysheme)" }]),
    ...wallsByName(doc.walls).map((w) => ({ value: w.id, label: `${wallName(doc.walls, w.id)} (${formatMm(wallLength(w))})` })),
  ];
  const typeItems = OBSTACLE_TYPES.map((t) => ({ value: t, label: OBSTACLE_SPECS[t].label }));

  return (
    <form onSubmit={commit} onBlur={commit} noValidate className="space-y-5">
      <PanelSection title={obstacle.label ?? spec.label}>
        <FormError message={errors.root?.message} />
        <SelectField control={form.control} name="type" id="obstacle-type" label="Lloji" items={typeItems} onCommit={commit} />
        <Field id="obstacle-label" label="Emërtimi (opsional)" placeholder={spec.label} register={form.register("label")} error={errors.label} />
        <SelectField control={form.control} name="wallId" id="obstacle-wall" label="Muri" items={wallItems} onCommit={commit} />
      </PanelSection>

      <PanelSection title="Masat">
        <div className="grid grid-cols-3 gap-2">
          <Field id="obstacle-width" label="Gjerësia" {...mmInput} register={form.register("widthMm", { valueAsNumber: true })} error={errors.widthMm} />
          <Field id="obstacle-depth" label="Thellësia" {...mmInput} register={form.register("depthMm", { valueAsNumber: true })} error={errors.depthMm} />
          <Field id="obstacle-height" label="Lartësia" {...mmInput} register={form.register("heightMm", { valueAsNumber: true })} error={errors.heightMm} />
        </div>
        <Field id="obstacle-z" label="Lartësia nga dyshemeja" {...mmInput} register={form.register("zMm", { valueAsNumber: true })} error={errors.zMm} />
      </PanelSection>

      <PanelSection title="Pozicioni">
        {wall ? (
          <div className="grid grid-cols-2 gap-2">
            <Field id="obstacle-x" label="Nga fillimi i murit" {...mmInput} register={form.register("xMm", { valueAsNumber: true })} error={errors.xMm} />
            <Field id="obstacle-y" label="Nga faqja e murit" {...mmInput} register={form.register("yMm", { valueAsNumber: true })} error={errors.yMm} />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <Field id="obstacle-x" label="Qendra X" {...mmInput} register={form.register("xMm", { valueAsNumber: true })} error={errors.xMm} />
              <Field id="obstacle-y" label="Qendra Y" {...mmInput} register={form.register("yMm", { valueAsNumber: true })} error={errors.yMm} />
            </div>
            <Field
              id="obstacle-rotation"
              label="Rrotullimi"
              type="number"
              inputMode="decimal"
              step={1}
              suffix="°"
              register={form.register("rotationDeg", { valueAsNumber: true })}
              error={errors.rotationDeg}
            />
          </>
        )}
        {wall && <p className="text-[11px] text-muted-foreground">Rrotullimi ndjek murin.</p>}
      </PanelSection>

      <ItemActions />
      <button type="submit" hidden />
    </form>
  );
}
