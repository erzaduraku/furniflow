import { resolveMaterial, type CabinetPart } from "@/engines/cabinet";
import { categoryOf, generateCached } from "@/features/furniture/layout/placement";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { findMaterial, type MaterialCatalog } from "@/features/furniture/materials/catalog";
import { handleChoiceOf } from "@/lib/hardware/choose";
import { DEFAULT_HINGE, DEFAULT_RUNNER, HANDLE_FINISH_OPTIONS, HANDLE_OPTIONS, HINGE_OPTIONS, RUNNER_OPTIONS, type HandleStyle } from "@/lib/hardware/options";

/*
 * What a kitchen looks like in words: the most used material of each part and the chosen hardware. Materials and
 * hardware come from the same rules as the quotation: the engine's parts carry `resolveMaterial`'s result, handles
 * `handleChoiceOf`.
 */

export type KitchenLook = {
  /** Fronts of the base and tall cabinets; without any, of the wall cabinets. */
  front: string | null;
  /** Fronts of the wall cabinets. */
  uppers: string | null;
  countertop: string | null;
  handle: { style: HandleStyle; text: string } | null;
  runner: string | null;
  hinge: string | null;
};

const FRONT_SLOTS = new Set(["front", "door", "drawerFront"]);

const lower = (text: string) => text.toLocaleLowerCase("sq");

const mostCommon = <T>(values: T[]): T | undefined => {
  const counts = new Map<T, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
};

export function kitchenLook(layout: Pick<LayoutDocument, "cabinets" | "countertops" | "materialDefaults">, catalog: MaterialCatalog): KitchenLook {
  const room = layout.materialDefaults;
  const built = layout.cabinets.flatMap((c) => {
    const result = generateCached(c.config, room);
    return result.ok ? [{ config: c.config, parts: result.cabinet.parts }] : [];
  });
  const parts: CabinetPart[] = built.flatMap((c) => c.parts);

  const nameOf = (id: string | null | undefined) => findMaterial(catalog, id ?? null)?.name ?? null;
  const frontOf = (cabinets: typeof built) =>
    nameOf(mostCommon(cabinets.flatMap((c) => c.parts).flatMap((p) => (p.materialId && FRONT_SLOTS.has(p.materialSlot ?? "") ? [p.materialId] : []))));
  const isUpper = (c: (typeof built)[number]) => categoryOf(c.config) === "wall";
  const uppers = frontOf(built.filter(isUpper));
  const top = [...layout.countertops].sort((a, b) => b.lengthMm - a.lengthMm)[0];

  const choice = mostCommon(built.flatMap((c) => (handleChoiceOf(c) ? [JSON.stringify(handleChoiceOf(c))] : [])));
  let handle: KitchenLook["handle"] = null;
  if (choice) {
    const { style, finish } = JSON.parse(choice) as NonNullable<ReturnType<typeof handleChoiceOf>>;
    if (style === "bar") {
      const length = mostCommon(parts.filter((p) => p.type === "handle").map((p) => Math.round(Math.max(p.length, p.width))));
      handle = { style, text: `shufër ${lower(HANDLE_FINISH_OPTIONS[finish].label)}${length ? ` ${length} mm` : ""}` };
    } else {
      const name = HANDLE_OPTIONS[style].lineName;
      handle = { style, text: `${lower(name[0])}${name.slice(1)}` };
    }
  }

  const hasDrawers = parts.some((p) => p.materialSlot === "drawerFront");
  const hasDoors = built.some((c) => c.parts.some((p) => p.type === "door"));
  // Without a choice on the Hekurishtet screen the workshop default applies, as in the quotation.
  const runner = built.map((c) => c.config.hardwareStyle?.runner?.type).find(Boolean) ?? DEFAULT_RUNNER.type;
  const hinge = built.map((c) => c.config.hardwareStyle?.hinge?.type).find(Boolean) ?? DEFAULT_HINGE.type;

  return {
    front: frontOf(built.filter((c) => !isUpper(c))) ?? uppers,
    uppers,
    countertop: top ? nameOf(resolveMaterial({ part: "countertop", materialId: top.materialId }, null, room)) : null,
    handle,
    runner: hasDrawers ? lower(RUNNER_OPTIONS[runner].label) : null,
    hinge: hasDoors ? lower(HINGE_OPTIONS[hinge].label) : null,
  };
}
