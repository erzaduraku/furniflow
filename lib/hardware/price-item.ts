import type { HandleFinishId, HandleStyle, HingeType, LegType, RunnerType } from "./options";

/** An article of a supplier price list, and what can be read from its name. */

export const PRICE_CATEGORIES = ["doreza", "shina", "mentesha", "kembe", "tjeter"] as const;
export const PRICE_UNITS = ["pcs", "pair", "set", "m"] as const;

export type PriceCategory = (typeof PRICE_CATEGORIES)[number];
export type PriceUnit = (typeof PRICE_UNITS)[number];

export type PriceAttrs = {
  lengthMm?: number;
  style?: HandleStyle | RunnerType | HingeType | LegType;
  finish?: HandleFinishId;
  loadKg?: number;
  softClose?: boolean;
  fullExtension?: boolean;
};

export type PriceItem = {
  code: string;
  name: string;
  category: PriceCategory;
  unit: PriceUnit;
  /** Supplier price as decimal text; null = "pa çmim". */
  price: string | null;
  attrs: PriceAttrs;
};

export const CATEGORY_LABELS: Record<PriceCategory, string> = { doreza: "Doreza", shina: "Shina", mentesha: "Mentesha", kembe: "Këmbë", tjeter: "Tjetër" };
export const UNIT_LABELS: Record<PriceUnit, string> = { pcs: "copë", pair: "palë", set: "set", m: "m" };

/** Lower case without diacritics, so "Shinë" and "shine" compare equal. */
export const plain = (text: string) => text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

const first = <T>(text: string, table: readonly (readonly [RegExp, T])[]) => table.find(([re]) => re.test(text))?.[1];

/** Length, type, finish and load as written in the article's name. */
export function inferAttrs(name: string, category: PriceCategory): PriceAttrs {
  const n = plain(name);
  const attrs: PriceAttrs = {};
  const mm = n.match(/(\d{2,4})\s*mm\b/);

  if (category === "shina" || category === "mentesha") {
    if (/pa mbyllje|pa amortiz|pa soft/.test(n)) attrs.softClose = false;
    else if (/bute|soft|amortiz/.test(n)) attrs.softClose = true;
  }
  if (category === "shina") {
    if (/pjesshme|partial/.test(n)) attrs.fullExtension = false;
    else if (/plote|full/.test(n)) attrs.fullExtension = true;
  }

  if (category === "doreza") {
    attrs.style = first<HandleStyle>(n, [[/gola/, "gola"], [/pulle|buton|knob/, "knob"], [/inkaso|buze/, "edge"], [/push|shtyje/, "push"]]) ?? "bar";
    attrs.finish = first<HandleFinishId>(n, [[/zez|black/, "black"], [/ino[xk]s?|nikel/, "inox"], [/bronz/, "bronze"], [/grafit|antracit/, "graphite"]]);
    const length = mm ? Number(mm[1]) : Number(n.match(/\b(96|128|160|192|224|256|288|320|480)\b/)?.[1]);
    if (attrs.style === "bar" && length) attrs.lengthMm = length;
  } else if (category === "shina") {
    attrs.style = first<RunnerType>(n, [[/metalik|tandembox|ane te holla/, "metalbox"], [/sfer/, "ball"], [/nen sirtar|undermount|tandem/, "undermount"]]) ?? "undermount";
    if (mm) attrs.lengthMm = Number(mm[1]);
    const load = n.match(/(\d{2})\s*kg/);
    if (load) attrs.loadKg = Number(load[1]);
  } else if (category === "mentesha") {
    attrs.style = first<HingeType>(n, [[/dopio/, "inset"], [/gung/, "half"], [/1[56]5/, "wide"]]) ?? "straight";
  } else if (category === "kembe") {
    attrs.style = first<LegType>(n, [[/metal|inoks|alumin/, "metal"]]) ?? "plastic";
    if (mm) attrs.lengthMm = Number(mm[1]);
  }

  return Object.fromEntries(Object.entries(attrs).filter(([, v]) => v !== undefined)) as PriceAttrs;
}
