import type { CabinetPart, GeneratedCabinet } from "@/engines/cabinet";

import {
  DEFAULT_HINGE,
  DEFAULT_LEGS,
  DEFAULT_RUNNER,
  HANDLE_FINISH_OPTIONS,
  HANDLE_OPTIONS,
  HINGE_OPTIONS,
  LEG_OPTIONS,
  RUNNER_OPTIONS,
  type HandleChoice,
  type HandleFinishId,
} from "./options";
import type { PriceCategory, PriceItem, PriceUnit } from "./price-item";
import { handleLengthFor, handlesPerFront, legsFor, type ChoiceRules } from "./rules";

/*
 * Which article of the supplier list each cabinet needs, and how many. Pure. A need with no article in the list keeps
 * a generic name, no code and no price ("pa çmim"): nothing is guessed.
 */

export type HardwareSlotId = "handle" | "runner" | "hinge" | "legs";

export type ChosenHardware = {
  slot: HardwareSlotId;
  code: string | null;
  name: string;
  unit: PriceUnit;
  quantity: number;
  price: string | null;
  rule: string;
  partKeys: string[];
};

export type ChooseRules = ChoiceRules & { hinges: readonly { maxDoorHeight: number | null; count: number }[] };

/** The handle the cabinet has: the stored choice, else what its geometry says. Null = no handle hardware. */
export function handleChoiceOf(cabinet: Pick<GeneratedCabinet, "config">): HandleChoice | null {
  const { hardwareStyle, handle, colors } = cabinet.config;
  if (hardwareStyle?.handle) return hardwareStyle.handle;
  if (handle.type === "none") return null;
  const finish = (Object.keys(HANDLE_FINISH_OPTIONS) as HandleFinishId[]).find((id) => HANDLE_FINISH_OPTIONS[id].color === colors.handle) ?? "black";
  return { style: handle.type === "bar" ? "bar" : handle.type === "knob" ? "knob" : "gola", finish };
}

const frontWidth = (p: CabinetPart) => (p.type === "door" ? p.width : p.length);

/** A quantity counted in `from` as the article's unit; null when the article's unit cannot express it. */
function inUnit(quantity: number, from: PriceUnit, unit: PriceUnit): number | null {
  if (from === unit || (from === "pair" && unit === "set")) return quantity;
  if (from === "pcs" && unit === "pair") return Math.ceil(quantity / 2);
  if (from === "pair" && unit === "pcs") return quantity * 2;
  return null;
}

/** 0 = the name says what was asked, 1 = it says nothing, 2 = it says the opposite. */
const fit = (stated: boolean | undefined, wanted: boolean) => (stated === wanted ? 0 : stated === undefined ? 1 : 2);

/** Closest to the wishes, then priced, then by code, so the same list always gives the same article. */
const best = (items: PriceItem[], score: (item: PriceItem) => number = () => 0) =>
  items.sort((a, b) => score(a) - score(b) || Number(a.price === null) - Number(b.price === null) || (a.code < b.code ? -1 : 1))[0];

function article(list: readonly PriceItem[], category: PriceCategory, unit: PriceUnit, matches: (item: PriceItem) => boolean, score?: (item: PriceItem) => number) {
  return best(list.filter((i) => i.category === category && inUnit(1, unit, i.unit) !== null && matches(i)), score);
}

type Need = Omit<ChosenHardware, "code" | "name" | "unit" | "price"> & { item: PriceItem | undefined; fallbackName: string; fallbackUnit: PriceUnit };

function handleNeeds(cabinet: GeneratedCabinet, rules: ChooseRules, list: readonly PriceItem[]): Need[] {
  const choice = handleChoiceOf(cabinet);
  const fronts = cabinet.parts.filter((p) => p.type === "door" || p.type === "drawer_front" || p.type === "flap");
  if (!choice || !fronts.length) return [];

  const { style, finish } = choice;
  // Gola may be sold by the metre or by the piece.
  const colored = (matches: (i: PriceItem) => boolean) => {
    const pick = (ok: (i: PriceItem) => boolean) =>
      best(list.filter((i) => i.category === "doreza" && (style === "gola" || i.unit === "pcs") && ok(i)));
    return pick((i) => matches(i) && i.attrs.finish === finish) ?? pick((i) => matches(i) && !i.attrs.finish);
  };
  const label = `${HANDLE_OPTIONS[style].lineName}`;

  if (style === "gola") {
    const item = colored((i) => i.attrs.style === "gola");
    const metres = !item || item.unit === "m";
    return [{
      slot: "handle",
      item,
      fallbackName: label,
      fallbackUnit: "m",
      quantity: metres ? Math.round(cabinet.config.width) / 1000 : fronts.length,
      rule: "Profil gola: sipas gjerësisë së kutisë",
      partKeys: fronts.map((p) => p.key),
    }];
  }

  return fronts.map((p) => {
    const length = style === "bar" ? handleLengthFor(frontWidth(p), rules) : undefined;
    return {
      slot: "handle",
      item: colored((i) => i.attrs.style === style && (length === undefined || i.attrs.lengthMm === length)),
      fallbackName: length ? `${label} ${length} mm` : label,
      fallbackUnit: "pcs",
      // Doors have one vertical handle whatever their width.
      quantity: p.type === "door" ? 1 : handlesPerFront(frontWidth(p), rules),
      rule: length ? `Dorezë ${length} mm sipas gjerësisë së frontit` : "Një për front",
      partKeys: [p.key],
    };
  });
}

function runnerNeeds(cabinet: GeneratedCabinet, list: readonly PriceItem[]): Need[] {
  const choice = cabinet.config.hardwareStyle?.runner ?? DEFAULT_RUNNER;
  const sides = cabinet.parts.filter((p) => p.type === "drawer_bottom");
  if (!sides.length) return [];
  // The drawer box the engine built is already the nearest standard length inside the cabinet depth.
  const box = cabinet.parts.find((p) => p.type === "drawer_side");
  const depth = box ? box.length : cabinet.dimensions.internal.depth;
  const fitting = list.filter(
    (i) =>
      i.category === "shina" && inUnit(1, "pair", i.unit) !== null && i.attrs.style === choice.type && (i.attrs.lengthMm ?? Infinity) <= depth &&
      (!i.attrs.loadKg || i.attrs.loadKg === choice.loadKg) && !(choice.softClose && i.attrs.softClose === false) && !(choice.fullExtension && i.attrs.fullExtension === false),
  );
  const length = Math.max(0, ...fitting.map((i) => i.attrs.lengthMm ?? 0));
  const item = length
    ? best(fitting.filter((i) => i.attrs.lengthMm === length), (i) => fit(i.attrs.softClose, choice.softClose) + fit(i.attrs.fullExtension, choice.fullExtension))
    : undefined;
  const soft = choice.softClose ? ", mbyllje e butë" : "";
  return [{
    slot: "runner",
    item,
    fallbackName: `${RUNNER_OPTIONS[choice.type].lineName} ${depth} mm${soft}`,
    fallbackUnit: "pair",
    quantity: sides.length,
    rule: "Shina: gjatësia sipas thellësisë së kutisë",
    partKeys: sides.map((p) => p.key),
  }];
}

function hingeNeeds(cabinet: GeneratedCabinet, rules: ChooseRules, list: readonly PriceItem[]): Need[] {
  const choice = cabinet.config.hardwareStyle?.hinge ?? DEFAULT_HINGE;
  const item = article(list, "mentesha", "pcs", (i) => i.attrs.style === choice.type && !(choice.softClose && i.attrs.softClose === false), (i) => fit(i.attrs.softClose, choice.softClose));
  const soft = choice.softClose ? ", mbyllje e butë" : "";
  return cabinet.parts
    .filter((p) => p.type === "door")
    .flatMap((door) => {
      const rule = rules.hinges.find((r) => r.maxDoorHeight === null || door.length <= r.maxDoorHeight);
      if (!rule) return [];
      return [{
        slot: "hinge" as const,
        item,
        fallbackName: `${HINGE_OPTIONS[choice.type].lineName}${soft}`,
        fallbackUnit: "pcs" as const,
        quantity: rule.count,
        rule: "Mentesha: sipas lartësisë së derës",
        partKeys: [door.key],
      }];
    });
}

function legNeeds(cabinet: GeneratedCabinet, rules: ChooseRules, list: readonly PriceItem[]): Need[] {
  if (cabinet.config.base.type === "none") return [];
  const choice = cabinet.config.hardwareStyle?.legs ?? DEFAULT_LEGS;
  return [{
    slot: "legs",
    item: article(list, "kembe", "pcs", (i) => i.attrs.style === choice.type),
    fallbackName: LEG_OPTIONS[choice.type].lineName,
    fallbackUnit: "pcs",
    quantity: legsFor(cabinet.config.width, rules),
    rule: "Këmbë: sipas gjerësisë së kutisë",
    partKeys: cabinet.parts.filter((p) => p.type === "leg").map((p) => p.key),
  }];
}

/** Handles, runners, hinges and legs of one cabinet, priced from the supplier list. */
export function chooseHardware(cabinet: GeneratedCabinet, rules: ChooseRules, priceList: readonly PriceItem[]): ChosenHardware[] {
  return [
    ...handleNeeds(cabinet, rules, priceList),
    ...runnerNeeds(cabinet, priceList),
    ...hingeNeeds(cabinet, rules, priceList),
    ...legNeeds(cabinet, rules, priceList),
  ].map(({ item, fallbackName, fallbackUnit, quantity, ...need }) => ({
    ...need,
    // Handles (gola included) are already counted in their article's unit.
    quantity: item && need.slot !== "handle" ? (inUnit(quantity, fallbackUnit, item.unit) ?? quantity) : quantity,
    code: item?.code ?? null,
    name: item?.name ?? fallbackName,
    unit: item?.unit ?? fallbackUnit,
    price: item?.price ?? null,
  }));
}
