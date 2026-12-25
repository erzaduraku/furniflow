import { describe, expect, it } from "vitest";

import { createPresetConfig, generateCabinet, type CabinetConfig } from "@/engines/cabinet";
import { DEFAULT_MANUFACTURING_SETTINGS, generateManufacturing } from "@/engines/manufacturing";
import { changeCause, picksOfGroup } from "@/features/furniture/editor/design-changes";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { fitWithin } from "@/features/furniture/visualization/render-upload";
import { generateQuotationLines, type PricingConfig } from "@/features/quotations/pricing/engine";
import { applyHardware, withHardware } from "@/lib/hardware/apply";
import { chooseHardware, type ChooseRules } from "@/lib/hardware/choose";
import { inferAttrs, type PriceItem } from "@/lib/hardware/price-item";
import { diffLists, guessMapping, mapRows, parseCsv, parsePrice } from "@/lib/hardware/price-list";
import { withListPrices } from "@/lib/hardware/prices";
import { DEFAULT_CHOICE_RULES, handleLengthFor, handlesPerFront, legsFor, readHardwareRules } from "@/lib/hardware/rules";

const rules: ChooseRules = { ...DEFAULT_CHOICE_RULES, hinges: DEFAULT_MANUFACTURING_SETTINGS.hardware.hinges };

const CSV = `Kodi;Emri;Kategoria;Njësia;Çmimi;Furnitori
B160;Dorezë shufër 160 mm e zezë;Doreza;copë;2,50;ProLine
B320;Dorezë shufër 320 mm e zezë;Doreza;copë;4,00;ProLine
S400;Shinë nën sirtar 400 mm;Shina;palë;8,00;ProLine
S500;Shinë nën sirtar 500 mm;Shina;palë;9,00;ProLine
S600;Shinë nën sirtar 600 mm;Shina;palë;11,00;ProLine
M1;Menteshë 110° e drejtë;Mentesha;copë;1,20;ProLine
K1;Këmbë plastike 100 mm;Këmbë;copë;;ProLine`;

const [header, ...body] = parseCsv(CSV);
const list: PriceItem[] = mapRows(body, guessMapping(header)).items;

function cabinet(config: CabinetConfig) {
  const made = generateCabinet(config);
  if (!made.ok) throw new Error(made.errors[0].message);
  return made.cabinet;
}
const preset = (id: string, patch: Partial<CabinetConfig> = {}) => ({ ...createPresetConfig(id, "c1")!, ...patch });
const bar = (config: CabinetConfig) => withHardware(config, { handle: { style: "bar", finish: "black" } });

describe("rules", () => {
  it("picks the handle length by front width", () => {
    expect([400, 401, 600, 900, 901].map((w) => handleLengthFor(w))).toEqual([128, 160, 160, 192, 320]);
    expect([999, 1000].map((w) => handlesPerFront(w))).toEqual([1, 2]);
    expect([600, 601].map((w) => legsFor(w))).toEqual([4, 6]);
  });
  it("keeps defaults for missing or invalid stored rules", () => {
    expect(readHardwareRules(null).choice).toEqual(DEFAULT_CHOICE_RULES);
    expect(readHardwareRules({ twoHandlesFromMm: -1 }).choice.twoHandlesFromMm).toBe(1000);
    expect(readHardwareRules({ twoHandlesFromMm: 800 }).choice.twoHandlesFromMm).toBe(800);
  });
});

describe("price list import", () => {
  it("maps columns, prices, units and attributes", () => {
    expect(list).toHaveLength(7);
    expect(list[0]).toEqual({ code: "B160", name: "Dorezë shufër 160 mm e zezë", category: "doreza", unit: "pcs", price: "2.50", attrs: { style: "bar", finish: "black", lengthMm: 160 } });
    expect(list[3]).toMatchObject({ category: "shina", unit: "pair", attrs: { style: "undermount", lengthMm: 500 } });
    expect(list[6].price).toBeNull();
  });
  it("reads prices in either decimal style", () => {
    expect(["1.234,50 €", "1,234.50", 3.5, "", "abc"].map(parsePrice)).toEqual(["1234.50", "1234.50", "3.50", null, undefined]);
  });
  it("reports bad rows with their sheet row number", () => {
    const result = mapRows([["A", "x", "1"], ["A", "y", "2"], ["", "z", "3"], ["B", "w", "?"]], { code: 0, name: 1, price: 2 });
    expect(result.items).toHaveLength(1);
    expect(result.errors.map((e) => e.row)).toEqual([3, 4, 5]);
  });
  it("handles quoted CSV cells", () => {
    expect(parseCsv('a,b\n"x,1","say ""hi"""')).toEqual([["a", "b"], ["x,1", 'say "hi"']]);
  });
  it("infers hinge and handle types from names", () => {
    expect(inferAttrs("Menteshë Grass 110°, me gungë", "mentesha").style).toBe("half");
    expect(inferAttrs("Profil gola L, alumin", "doreza").style).toBe("gola");
    expect(inferAttrs("Dorezë inkaso 1067", "doreza")).toEqual({ style: "edge" });
  });
  it("diffs against the current list", () => {
    const next = [{ ...list[0], price: "3.00" }, list[1], { ...list[2], code: "NEW" }];
    const diff = diffLists(list.slice(0, 3), next);
    expect(diff.changed.map((c) => [c.item.code, c.from])).toEqual([["B160", "2.50"]]);
    expect(diff.added.map((i) => i.code)).toEqual(["NEW"]);
    expect(diff.removed.map((i) => i.code)).toEqual(["S400"]);
    expect(diff.unchanged).toBe(1);
  });
});

describe("chooseHardware", () => {
  it("chooses handles, runners and legs for a drawer unit", () => {
    const chosen = chooseHardware(cabinet(bar(preset("kutia-fiokeve-3", { width: 600 }))), rules, list);
    expect(chosen.filter((c) => c.slot === "handle").map((c) => [c.code, c.quantity])).toEqual([["B160", 1], ["B160", 1], ["B160", 1]]);
    expect(chosen.find((c) => c.slot === "runner")).toMatchObject({ code: "S500", quantity: 3, unit: "pair" });
    expect(chosen.find((c) => c.slot === "legs")).toMatchObject({ code: "K1", quantity: 4, price: null });
  });
  it("gives wide drawers two long handles and wide cabinets six legs", () => {
    const made = cabinet(bar(preset("kutia-fiokeve-3", { width: 1200 })));
    const chosen = chooseHardware(made, rules, list);
    expect(chosen.filter((c) => c.slot === "handle")[0]).toMatchObject({ code: "B320", quantity: 2 });
    expect(chosen.find((c) => c.slot === "legs")?.quantity).toBe(6);
    expect(made.parts.filter((p) => p.type === "handle")).toHaveLength(6);
  });
  it("converts pairs and pieces to the article's unit", () => {
    const single = list.map((i) => (i.category === "shina" ? { ...i, unit: "pcs" as const } : i));
    const chosen = chooseHardware(cabinet(bar(preset("kutia-fiokeve-3", { width: 600 }))), rules, single);
    expect(chosen.find((c) => c.slot === "runner")).toMatchObject({ code: "S500", quantity: 6, unit: "pcs" });
  });
  it("reads thousands dots in text prices", () => {
    expect(["1.234", "12.500", "0.125"].map(parsePrice)).toEqual(["1234.00", "12500.00", "0.13"]);
  });
  it("keeps a need without an article as pa çmim", () => {
    const config = withHardware(preset("kutia-fiokeve-3", { width: 600 }), { handle: { style: "knob", finish: "inox" } });
    expect(chooseHardware(cabinet(config), rules, list).find((c) => c.slot === "handle")).toMatchObject({ code: null, price: null, name: "Pullë Ø 30 mm" });
  });
});

describe("list hardware in the quotation", () => {
  const config: PricingConfig = { currency: "EUR", marginPct: "0", laborHourlyRate: null, laborMinutesPerPart: null, laborMinutesPerCabinet: null, installationPerCabinet: null, installationPerCountertop: null, transportCost: null, includeInstallation: false, includeTransport: false, extras: [] };
  const made = generateManufacturing({
    project: { id: "p", name: "p", code: null, version: null },
    cabinets: [{ instanceId: "c1", name: "Sirtarë", config: bar(preset("kutia-fiokeve-3", { width: 600 })), engineVersion: 1 }],
    countertops: [],
    catalog: { materials: [], hardware: [] },
    settings: DEFAULT_MANUFACTURING_SETTINGS,
    priceList: list,
  });
  const { lines } = generateQuotationLines(made, withListPrices([], list, [], "EUR"), config);
  const line = (name: string) => lines.find((l) => l.description === name);

  it("prices lines from the active list and flags missing prices", () => {
    expect(line("Dorezë shufër 160 mm e zezë")).toMatchObject({ quantity: "3.000", unitPrice: "2.50" });
    expect(line("Shinë nën sirtar 500 mm")).toMatchObject({ unit: "pair", unitPrice: "9.00" });
    expect(line("Këmbë plastike 100 mm")?.unitPrice).toBeNull();
  });
});

describe("editor helpers", () => {
  const drawer = preset("kutia-fiokeve-3");
  const doc = { cabinets: [{ id: "c1", name: "Sirtarë", config: drawer }], countertops: [{ id: "t1", materialId: null }] } as unknown as LayoutDocument;

  it("names what a price difference comes from", () => {
    expect(changeCause(doc, applyHardware(doc, { handle: { style: "knob", finish: "black" } }))).toBe("handles");
    expect(changeCause(doc, applyHardware(doc, { hinge: { type: "half", softClose: true } }))).toBe("hardware");
    expect(changeCause(doc, { ...doc, materialDefaults: { front: "preview:oak" } })).toBe("materials");
    expect(changeCause(doc, doc)).toBe("other");
  });
  it("applies a choice only to the chosen cabinets", () => {
    expect(applyHardware(doc, { handle: { style: "knob", finish: "black" } }, new Set(["other"])).cabinets[0].config).toBe(drawer);
  });
  it("selects material groups", () => {
    expect(picksOfGroup(doc, "drawers")).toEqual([{ kind: "part", id: "c1", part: "front" }]);
    expect(picksOfGroup(doc, "upper")).toEqual([]);
    expect(picksOfGroup(doc, "worktop")).toEqual([{ kind: "countertop", id: "t1" }]);
  });
  it("scales a render to at most 1600 px", () => {
    expect(fitWithin(3200, 1800)).toEqual({ width: 1600, height: 900 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
});
