import { bracketsPerShelf, isFloatingShelf } from "@/engines/cabinet/floating-shelf";
import { HARDWARE_SLOT_LABELS, isFiller, type HardwareSlot } from "@/engines/cabinet";
import { chooseHardware, woodScrew } from "@/lib/hardware/choose";
import type { PriceItem } from "@/lib/hardware/price-item";
import { DEFAULT_CHOICE_RULES } from "@/lib/hardware/rules";
import { DEFAULT_FILLER_RULES } from "@/lib/kitchen/filler-rules";

import type { GeneratedInstance } from "../calculations/parts";
import type { HardwareCategory, HardwareLine, HardwareRules, HardwareUnit, ManufacturingCatalog, ManufacturingIssue } from "../types";

/*
 * Hardware quantities from explicit rules applied to the generated cabinet parts. A count is only produced when a rule
 * exists; a required item without a selected hardware reference is a blocking error. Nothing is guessed.
 *
 *   hinges        per door, by door height (`rules.hinges`, the cabinet engine's table by default)
 *   runners       `runnerPairsPerDrawer` pairs per drawer box
 *   handles       one per handle the cabinet engine generated (bar/knob handles on doors, drawers and flaps)
 *   legs          one per leg the cabinet engine generated
 *   lift          `liftSetsPerFlap` sets per flap
 *   pull-out      one set per cabinet whose type is listed in `pulloutCabinetTypes`
 *   shelf support `shelfSupports.perShelf` per adjustable shelf, only when configured
 *   per cabinet   fixed items (connectors, screws, …), only when configured
 *   fillers       `fillerScrews.quantity` screws per filler: the configured product, else a wood screw of the supplier list,
 *                 else a generic item
 */

/** `listed` marks a need filled from the supplier list; its name and code come from there. */
type Need = { category: HardwareCategory; slot: HardwareSlot | null; hardwareId: string | null; quantity: number; unit: HardwareUnit; rule: string; partIds: string[]; listed?: { name: string; code: string | null } };

/** Ids of supplier list articles in BOM and price rows; "?" marks a need the list has no article for. */
export const listHardwareId = (code: string | null, name: string) => (code === null ? `list:?${name}` : `list:${code}`);

/** Screws of a filler when neither the settings nor the supplier list name one. */
const FILLER_SCREWS = { name: "Vida për mbushës", code: null };
const SHELF_BRACKETS = { name: "Mbajtëse e fshehur për raft", code: null };
const SHELF_BRACKETS_ID = listHardwareId(SHELF_BRACKETS.code, SHELF_BRACKETS.name);
export const FILLER_SCREWS_ID = listHardwareId(FILLER_SCREWS.code, FILLER_SCREWS.name);

/** Replaces the slots the list covers. A product picked by hand stays unless a choice was made for its slot. */
function fromList(needs: Need[], { source, cabinet }: GeneratedInstance, rules: HardwareRules, priceList: readonly PriceItem[]): Need[] {
  const picked = cabinet.config.hardware;
  const covered = (slot: HardwareSlot | null) => (slot === "handle" || slot === "runner" || slot === "hinge" || slot === "legs") && (!picked[slot] || !!cabinet.config.hardwareStyle?.[slot]);
  const chosen = chooseHardware(cabinet, { ...(rules.choice ?? DEFAULT_CHOICE_RULES), hinges: rules.hinges }, priceList)
    .filter((c) => covered(c.slot))
    .map<Need>((c) => ({
      category: c.slot,
      slot: c.slot,
      hardwareId: listHardwareId(c.code, c.name),
      quantity: c.quantity,
      unit: c.unit,
      rule: c.rule,
      partIds: c.partKeys.map((k) => `${source.instanceId}:${k}`),
      listed: { name: c.name, code: c.code },
    }));
  const screw = needs.some((n) => n.hardwareId === FILLER_SCREWS_ID) ? woodScrew(priceList) : undefined;
  const rest = needs
    .filter((n) => !covered(n.slot))
    .map((n) => (screw && n.hardwareId === FILLER_SCREWS_ID ? { ...n, hardwareId: listHardwareId(screw.code, screw.name), listed: { name: screw.name, code: screw.code } } : n));
  return [...rest, ...chosen];
}

export function hingesFor(doorHeight: number, rules: HardwareRules["hinges"]) {
  const rule = rules.find((r) => r.maxDoorHeight === null || doorHeight <= r.maxDoorHeight);
  return rule ? { count: rule.count, label: rule.maxDoorHeight === null ? `${rule.count} per door` : `${rule.count} per door ≤ ${rule.maxDoorHeight} mm` } : null;
}

function needsFor({ source, cabinet }: GeneratedInstance, rules: HardwareRules, issues: ManufacturingIssue[]): Need[] {
  const cfg = cabinet.config;
  const out: Need[] = [];
  const partIds = (type: string) => cabinet.parts.filter((p) => p.type === type).map((p) => `${source.instanceId}:${p.key}`);

  for (const door of cabinet.parts.filter((p) => p.type === "door")) {
    const h = hingesFor(door.length, rules.hinges);
    if (!h) {
      issues.push({ severity: "error", code: "hinge_rule_missing", instanceId: source.instanceId, message: `${source.name}: no hinge rule covers a ${door.length} mm door.` });
      continue;
    }
    out.push({ category: "hinge", slot: "hinge", hardwareId: cfg.hardware.hinge, quantity: h.count, unit: "pcs", rule: `Hinges: ${h.label}`, partIds: [`${source.instanceId}:${door.key}`] });
  }

  const drawers = partIds("drawer_bottom");
  if (drawers.length)
    out.push({ category: "runner", slot: "runner", hardwareId: cfg.hardware.runner, quantity: drawers.length * rules.runnerPairsPerDrawer, unit: "pair", rule: `Runners: ${rules.runnerPairsPerDrawer} pair per drawer box`, partIds: drawers });

  const handles = cabinet.parts.filter((p) => p.type === "handle");
  if (handles.length)
    out.push({ category: "handle", slot: "handle", hardwareId: cfg.hardware.handle, quantity: handles.length, unit: "pcs", rule: "Handles: one per front with a handle", partIds: handles.map((p) => `${source.instanceId}:${p.key}`) });

  const legs = cabinet.parts.filter((p) => p.type === "leg");
  if (legs.length)
    out.push({ category: "legs", slot: "legs", hardwareId: cfg.hardware.legs, quantity: legs.length, unit: "pcs", rule: "Legs: as generated by the cabinet base", partIds: legs.map((p) => `${source.instanceId}:${p.key}`) });

  const flaps = partIds("flap");
  if (flaps.length)
    out.push({ category: "lift", slot: "lift", hardwareId: cfg.hardware.lift, quantity: flaps.length * rules.liftSetsPerFlap, unit: "set", rule: `Lift: ${rules.liftSetsPerFlap} set per flap`, partIds: flaps });

  if (rules.pulloutCabinetTypes.includes(cfg.type))
    out.push({ category: "pullout", slot: "pullout", hardwareId: cfg.hardware.pullout, quantity: 1, unit: "set", rule: "Pull-out: one set per pull-out cabinet", partIds: [] });

  const shelves = partIds("shelf");
  if (shelves.length && rules.shelfSupports)
    out.push({ category: "shelf_support", slot: null, hardwareId: rules.shelfSupports.hardwareId, quantity: shelves.length * rules.shelfSupports.perShelf, unit: "pcs", rule: `Shelf supports: ${rules.shelfSupports.perShelf} per adjustable shelf`, partIds: shelves });

  if (isFloatingShelf(cfg)) {
    const perShelf = bracketsPerShelf(cfg.width);
    out.push({
      category: "shelf_support", slot: null, hardwareId: SHELF_BRACKETS_ID, quantity: cfg.sections[0].shelfCount * perShelf, unit: "pcs",
      rule: `Hidden brackets: ${perShelf} per floating shelf`, partIds: partIds("floating_shelf"), listed: SHELF_BRACKETS,
    });
    return out;
  }

  // What holds a dishwasher front comes with the machine.
  if (cfg.filler?.kind === "dishwasher") return out;
  if (isFiller(cfg)) {
    const { hardwareId, quantity } = rules.fillerScrews ?? { quantity: DEFAULT_FILLER_RULES.screws };
    out.push({
      category: "screw",
      slot: null,
      hardwareId: hardwareId ?? FILLER_SCREWS_ID,
      quantity,
      unit: "pcs",
      rule: `Fillers: ${quantity} screws per filler`,
      partIds: cabinet.parts.map((p) => `${source.instanceId}:${p.key}`),
      ...(hardwareId ? {} : { listed: FILLER_SCREWS }),
    });
    return out;
  }

  for (const extra of rules.perCabinet)
    if (!extra.categories || extra.categories.includes(cabinet.category))
      out.push({ category: "other", slot: null, hardwareId: extra.hardwareId, quantity: extra.quantity, unit: "pcs", rule: `${extra.quantity} per cabinet`, partIds: [] });

  return out;
}

export function calculateHardware(instances: GeneratedInstance[], catalog: ManufacturingCatalog, rules: HardwareRules, priceList?: readonly PriceItem[]) {
  const issues: ManufacturingIssue[] = [];
  const hardware = new Map(catalog.hardware.map((h) => [h.id, h]));
  const lines = new Map<string, HardwareLine>();
  let shelvesWithoutRule = 0;

  for (const inst of instances) {
    if (!rules.shelfSupports) shelvesWithoutRule += inst.cabinet.parts.filter((p) => p.type === "shelf").length;
    const rows = needsFor(inst, rules, issues);
    const needs = priceList ? fromList(rows, inst, rules, priceList) : rows;
    const reported = new Set<string>();
    for (const need of needs) {
      const item = need.hardwareId ? hardware.get(need.hardwareId) : undefined;
      if (!need.hardwareId) {
        const quantity = needs.filter((n) => n.category === need.category && !n.hardwareId).reduce((s, n) => s + n.quantity, 0);
        if (!reported.has(need.category))
          issues.push({
          severity: "error",
          code: "hardware_missing",
          hardwareCategory: need.category,
          instanceId: inst.source.instanceId,
            message: `${inst.source.name}: ${quantity} ${need.unit === "pcs" ? "×" : need.unit + "(s) of"} ${need.slot ? HARDWARE_SLOT_LABELS[need.slot].toLowerCase() : need.category} required but no product is selected.`,
          });
        reported.add(need.category);
      } else if (need.listed) {
        if (need.listed.code === null && (priceList || need.hardwareId !== FILLER_SCREWS_ID) && !issues.some((i) => i.code === "hardware_unpriced" && i.materialId === need.hardwareId))
          issues.push({ severity: "warning", code: "hardware_unpriced", materialId: need.hardwareId, message: `"${need.listed.name}" nuk është në listën e furnitorit (pa çmim).` });
      } else if (!item && !issues.some((i) => i.code === "hardware_unknown" && i.materialId === need.hardwareId))
        issues.push({ severity: "error", code: "hardware_unknown", materialId: need.hardwareId, message: `Hardware "${need.hardwareId}" does not exist in the hardware catalog.` });

      const category = item?.category ?? need.category;
      const key = `${category}|${need.hardwareId ?? "-"}|${need.rule}`;
      const line =
        lines.get(key) ??
        ({
          key,
          category,
          hardwareId: need.hardwareId,
          name: need.listed?.name ?? item?.name ?? (need.slot ? `${HARDWARE_SLOT_LABELS[need.slot]} (not selected)` : need.hardwareId ?? need.category),
          productCode: need.listed ? need.listed.code : (item?.productCode ?? null),
          unit: need.unit,
          quantity: 0,
          rule: need.rule,
          sources: [],
        } satisfies HardwareLine);
      line.quantity = Math.round((line.quantity + need.quantity) * 1000) / 1000;
      const src = line.sources.find((s) => s.instanceId === inst.source.instanceId);
      if (src) {
        src.quantity += need.quantity;
        src.partIds.push(...need.partIds);
      } else line.sources.push({ instanceId: inst.source.instanceId, instanceName: inst.source.name, quantity: need.quantity, partIds: [...need.partIds] });
      lines.set(key, line);
    }
  }

  if (shelvesWithoutRule)
    issues.push({ severity: "warning", code: "shelf_support_rule_missing", message: `${shelvesWithoutRule} adjustable shelves: shelf supports are not counted because no shelf-support rule is configured.` });
  if (!rules.perCabinet.length)
    issues.push({ severity: "info", code: "fixings_rule_missing", message: "Connectors and screws are not counted: no per-cabinet fixing rule is configured." });

  return { lines: [...lines.values()].sort((a, b) => (a.key < b.key ? -1 : 1)), issues };
}
