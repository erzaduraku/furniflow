"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo } from "react";
import { useForm, useWatch } from "react-hook-form";

import { wallName, wallsByName } from "@/lib/kitchen/room-shapes";

import { wallLength } from "../calculations/geometry";
import { updateOpening } from "../editor/document-ops";
import { formatMm } from "../format";
import { OPENING_LABELS } from "../labels";
import { DOOR_KINDS, openingPropertiesSchema, type DoorKind, type OpeningPropertiesInput, type OpeningPropertiesValues } from "../schemas/room-forms";
import type { Opening, OpeningSwing, RoomDocument } from "../types";
import { applyEdit, Field, FormError, ItemActions, mmInput, PanelSection, SelectField } from "./fields";

const DOOR_KIND_LABELS: Record<DoorKind, string> = { single: "Me një krah", double: "Me dy krahë", sliding: "Rrëshqitëse", passage: "Kalim i hapur" };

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

  const wallItems = wallsByName(doc.walls).map((w) => ({ value: w.id, label: `${wallName(doc.walls, w.id)} (${formatMm(wallLength(w))})` }));
  const len = wall ? Math.round(wallLength(wall)) : 0;
  const title = OPENING_LABELS[opening.type];

  return (
    <form onSubmit={commit} onBlur={commit} noValidate className="space-y-5">
      <PanelSection title={title}>
        <FormError message={errors.root?.message} />
        <SelectField control={form.control} name="wallId" id="opening-wall" label="Muri" items={wallItems} onCommit={commit} />
        {isDoor && (
          <SelectField
            control={form.control}
            name="doorKind"
            id="opening-kind"
            label="Lloji"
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
                label="Ana e menteshave"
                items={[
                  { value: "left", label: "Nga fillimi i murit" },
                  { value: "right", label: "Nga fundi i murit" },
                ]}
                onCommit={commit}
              />
            )}
            <SelectField
              control={form.control}
              name="opens"
              id="opening-direction"
              label="Hapet"
              items={[
                { value: "inward", label: "Brenda në dhomë" },
                { value: "outward", label: "Jashtë" },
              ]}
              onCommit={commit}
            />
          </div>
        )}
      </PanelSection>

      <PanelSection title="Masat">
        <div className="grid grid-cols-2 gap-2">
          <Field id="opening-width" label="Gjerësia" {...mmInput} register={form.register("widthMm", { valueAsNumber: true })} error={errors.widthMm} />
          <Field id="opening-height" label="Lartësia" {...mmInput} register={form.register("heightMm", { valueAsNumber: true })} error={errors.heightMm} />
        </div>
        {!isDoor && (
          <Field id="opening-sill" label="Lartësia e parapetit" {...mmInput} register={form.register("sillHeightMm", { valueAsNumber: true })} error={errors.sillHeightMm} />
        )}
      </PanelSection>

      <PanelSection title="Pozicioni">
        <Field
          id="opening-offset"
          label="Largësia nga fillimi i murit"
          {...mmInput}
          register={form.register("offsetMm", { valueAsNumber: true })}
          error={errors.offsetMm}
        />
        {wall && (
          <p className="text-xs text-muted-foreground">
            Largësia deri te fundi i murit: <span className="tabular-nums">{formatMm(len - opening.offsetMm - opening.widthMm)}</span>
          </p>
        )}
      </PanelSection>

      <ItemActions />
      <button type="submit" hidden />
    </form>
  );
}
