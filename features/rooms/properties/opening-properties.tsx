"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo } from "react";
import { useForm, useWatch } from "react-hook-form";

import { wallLength } from "../calculations/geometry";
import { wallLabel } from "../calculations/walls";
import { updateOpening } from "../editor/document-ops";
import { formatMm } from "../format";
import { DOOR_KINDS, openingPropertiesSchema, type DoorKind, type OpeningPropertiesInput, type OpeningPropertiesValues } from "../schemas/room-forms";
import type { Opening, OpeningSwing, RoomDocument } from "../types";
import { applyEdit, Field, FormError, ItemActions, mmInput, PanelSection, SelectField } from "./fields";

const DOOR_KIND_LABELS: Record<DoorKind, string> = { single: "Single swing", double: "Double swing", sliding: "Sliding", passage: "Open passage" };

function doorKindOf(swing: OpeningSwing | null): DoorKind {
  if (swing === "double") return "double";
  if (swing === "sliding") return "sliding";
  if (swing === "none" || swing === null) return "passage";
  return "single";
}

function swingOf(kind: DoorKind, hinge: "left" | "right"): OpeningSwing {
  return kind === "single" ? hinge : kind === "double" ? "double" : kind === "sliding" ? "sliding" : "none";
}

export function OpeningProperties({ doc, opening }: { doc: RoomDocument; opening: Opening }) {
  const wall = doc.walls.find((w) => w.id === opening.wallId);
  const isDoor = opening.type === "door";
  const values = useMemo<OpeningPropertiesInput>(
    () => ({
      wallId: opening.wallId,
      widthMm: opening.widthMm,
      heightMm: opening.heightMm,
      offsetMm: opening.offsetMm,
      sillHeightMm: opening.sillHeightMm,
      doorKind: doorKindOf(opening.swing),
      hinge: opening.swing === "right" ? "right" : "left",
      opens: opening.opensInward ? "inward" : "outward",
    }),
    [opening],
  );
  const form = useForm<OpeningPropertiesInput, unknown, OpeningPropertiesValues>({ resolver: zodResolver(openingPropertiesSchema), values, mode: "onChange" });
  const { errors } = form.formState;
  const doorKind = useWatch({ control: form.control, name: "doorKind" });

  const commit = form.handleSubmit((v) => {
    form.clearErrors("root");
    const rejected = applyEdit((d) =>
      updateOpening(d, opening.id, {
        wallId: v.wallId,
        widthMm: v.widthMm,
        heightMm: v.heightMm,
        offsetMm: v.offsetMm,
        sillHeightMm: isDoor ? 0 : v.sillHeightMm,
        ...(isDoor ? { swing: swingOf(v.doorKind, v.hinge), opensInward: v.opens === "inward" } : {}),
      }),
    );
    if (rejected) form.setError("root", { message: rejected });
  });

  const wallItems = doc.walls.map((w) => ({ value: w.id, label: `${wallLabel(doc.walls, w.id)} (${formatMm(wallLength(w))})` }));
  const len = wall ? Math.round(wallLength(wall)) : 0;
  const title = isDoor ? "Door" : opening.type === "window" ? "Window" : "Opening";

  return (
    <form onSubmit={commit} onBlur={commit} noValidate className="space-y-5">
      <PanelSection title={title}>
        <FormError message={errors.root?.message} />
        <SelectField control={form.control} name="wallId" id="opening-wall" label="Wall" items={wallItems} onCommit={commit} />
        {isDoor && (
          <SelectField
            control={form.control}
            name="doorKind"
            id="opening-kind"
            label="Type"
            items={DOOR_KINDS.map((k) => ({ value: k, label: DOOR_KIND_LABELS[k] }))}
            onCommit={commit}
          />
        )}
        {isDoor && doorKind !== "sliding" && doorKind !== "passage" && (
          <div className="grid grid-cols-2 gap-2">
            {doorKind === "single" && (
              <SelectField
                control={form.control}
                name="hinge"
                id="opening-hinge"
                label="Hinge side"
                items={[
                  { value: "left", label: "Wall start side" },
                  { value: "right", label: "Wall end side" },
                ]}
                onCommit={commit}
              />
            )}
            <SelectField
              control={form.control}
              name="opens"
              id="opening-direction"
              label="Opens"
              items={[
                { value: "inward", label: "Into the room" },
                { value: "outward", label: "Outwards" },
              ]}
              onCommit={commit}
            />
          </div>
        )}
      </PanelSection>

      <PanelSection title="Dimensions">
        <div className="grid grid-cols-2 gap-2">
          <Field id="opening-width" label="Width" {...mmInput} register={form.register("widthMm", { valueAsNumber: true })} error={errors.widthMm} />
          <Field id="opening-height" label="Height" {...mmInput} register={form.register("heightMm", { valueAsNumber: true })} error={errors.heightMm} />
        </div>
        {!isDoor && (
          <Field id="opening-sill" label="Sill height" {...mmInput} register={form.register("sillHeightMm", { valueAsNumber: true })} error={errors.sillHeightMm} />
        )}
      </PanelSection>

      <PanelSection title="Position">
        <Field
          id="opening-offset"
          label="Distance from wall start"
          {...mmInput}
          register={form.register("offsetMm", { valueAsNumber: true })}
          error={errors.offsetMm}
        />
        {wall && (
          <p className="text-xs text-muted-foreground">
            Distance to wall end: <span className="tabular-nums">{formatMm(len - opening.offsetMm - opening.widthMm)}</span>
          </p>
        )}
      </PanelSection>

      <ItemActions />
      <button type="submit" hidden />
    </form>
  );
}
