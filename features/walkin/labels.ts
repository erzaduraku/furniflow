/*
 * All Albanian texts of the walk-in film, and the labels of each stop. Materials and hardware come from the same
 * rules as the quotation: the engine's parts carry `resolveMaterial`'s result, handles `handleChoiceOf`.
 */

import { resolveMaterial, type CabinetPart } from "@/engines/cabinet";
import { generateCached } from "@/features/furniture/layout/placement";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { findMaterial, type MaterialCatalog } from "@/features/furniture/materials/catalog";
import { handleChoiceOf } from "@/lib/hardware/choose";
import { DEFAULT_HINGE, DEFAULT_RUNNER, HANDLE_FINISH_OPTIONS, HANDLE_OPTIONS, HINGE_OPTIONS, RUNNER_OPTIONS } from "@/lib/hardware/options";

import type { StopKey } from "./types";

export const STOP_TITLES: Record<StopKey, string> = {
  door: "Te dera",
  table: "Te tavolina",
  counter: "Banaku dhe dorezat",
  corner: "Te qoshja",
  overview: "Pamja e plotë",
};

export const WALKIN_TEXT = {
  portalTitle: "Hyr në kuzhinën tënde",
  scrollHint: "Rrëshqit për të ecur",
  approve: "Mirato kuzhinën",
  approved: "Kuzhina është miratuar · shiko vendimin",
  seeProject: "Shiko projektin",
  back: "Kthehu te projekti",
  missing: "Filmi i kuzhinës nuk është ende gati.",
  loadFailed: "Filmi nuk u ngarkua. Rifresko faqen.",
  create: "Krijo filmin e kuzhinës",
  recreate: "Krijo prapë",
  stale: "Filmi është i vjetër",
  ready: "Filmi është gati",
  creating: (percent: number) => `Po krijohet filmi… ${percent}%`,
  uploading: "Po ngarkohet filmi…",
  cancel: "Anulo",
  close: "Mbyll",
  publishFirst: "Publiko së pari dizajnin për klientin.",
  usesVersion: (n: number) => `Filmi përdor versionin e publikuar nr. ${n}.`,
  noKitchen: "Versioni i publikuar nuk ka kabinete.",
  unreadable: "Disa kabinete të versionit të publikuar nuk lexohen. Publiko dizajnin përsëri.",
  noWebp: "Ky shfletues nuk mund ta krijojë filmin. Përdor Chrome ose Edge.",
  tooLarge: "Filmi doli më i madh se 4 MB.",
  failed: "Filmi nuk u krijua. Provo përsëri.",
} as const;

const MATERIAL_LINE = { front: "Frontet", body: "Trupi", countertop: "Banaku", handle: "Doreza" } as const;

const mostCommon = <T>(values: T[]): T | undefined => {
  const counts = new Map<T, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
};

const FRONT_SLOTS = new Set(["front", "door", "drawerFront"]);

export function buildStopLabels(layout: Pick<LayoutDocument, "cabinets" | "countertops" | "materialDefaults">, catalog: MaterialCatalog): Record<StopKey, string[]> {
  const room = layout.materialDefaults;
  const built = layout.cabinets.flatMap((c) => {
    const result = generateCached(c.config, room);
    return result.ok ? [{ config: c.config, parts: result.cabinet.parts }] : [];
  });
  const parts: CabinetPart[] = built.flatMap((c) => c.parts);

  const materialLine = (title: string, id: string | null | undefined) => {
    const name = findMaterial(catalog, id ?? null)?.name;
    return name ? `${title}: ${name}` : null;
  };
  const materialOf = (matches: (p: CabinetPart) => boolean) => mostCommon(parts.filter(matches).flatMap((p) => (p.materialId ? [p.materialId] : [])));

  const front = materialLine(MATERIAL_LINE.front, materialOf((p) => FRONT_SLOTS.has(p.materialSlot ?? "")));
  const body = materialLine(MATERIAL_LINE.body, materialOf((p) => p.materialSlot === "side"));
  const top = [...layout.countertops].sort((a, b) => b.lengthMm - a.lengthMm)[0];
  const countertop = top ? materialLine(MATERIAL_LINE.countertop, resolveMaterial({ part: "countertop", materialId: top.materialId }, null, room)) : null;

  const choice = mostCommon(built.flatMap((c) => (handleChoiceOf(c) ? [JSON.stringify(handleChoiceOf(c))] : [])));
  let handle: string | null = null;
  if (choice) {
    const { style, finish } = JSON.parse(choice) as NonNullable<ReturnType<typeof handleChoiceOf>>;
    if (style === "bar") {
      const length = mostCommon(parts.filter((p) => p.type === "handle").map((p) => Math.round(Math.max(p.length, p.width))));
      handle = `${MATERIAL_LINE.handle}: shufër ${HANDLE_FINISH_OPTIONS[finish].label.toLocaleLowerCase("sq")}${length ? ` ${length} mm` : ""}`;
    } else {
      const name = HANDLE_OPTIONS[style].lineName;
      handle = `${MATERIAL_LINE.handle}: ${name[0].toLocaleLowerCase("sq")}${name.slice(1)}`;
    }
  }

  const hasDrawers = parts.some((p) => p.materialSlot === "drawerFront");
  const hasDoors = built.some((c) => c.parts.some((p) => p.type === "door"));
  // Without a choice on the Hekurishtet screen the workshop default applies, as in the quotation.
  const runner = built.map((c) => c.config.hardwareStyle?.runner?.type).find(Boolean) ?? DEFAULT_RUNNER.type;
  const hinge = built.map((c) => c.config.hardwareStyle?.hinge?.type).find(Boolean) ?? DEFAULT_HINGE.type;
  const runnerLine = hasDrawers ? `Shinat e sirtarëve: ${RUNNER_OPTIONS[runner].label.toLocaleLowerCase("sq")}` : null;
  const hingeLine = hasDoors ? `Mentesha: ${HINGE_OPTIONS[hinge].label.toLocaleLowerCase("sq")}` : null;

  const lines = (...values: (string | null)[]) => values.filter((v): v is string => v !== null);
  return {
    door: lines(front),
    table: lines(body),
    counter: lines(countertop, handle),
    corner: lines(runnerLine, hingeLine),
    overview: lines(front, countertop, handle),
  };
}
