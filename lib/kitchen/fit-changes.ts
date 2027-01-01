import type { RoomDocument } from "@/features/rooms/types";
import type { KitchenTemplate, TemplateModule } from "@/lib/templates/types";

import { moduleName, templateModuleName } from "./cabinets";
import type { FitPlan } from "./fit";
import type { RunItem, RunPlan } from "./fit-run";
import type { FillerPlace } from "./fillers";
import { FIT_LABELS as L } from "./labels";
import { wallLetter } from "./room-shapes";
import { modulesFor, sidesOf, type WallSide } from "./wall-sets";

/** What was changed to make a template fit, in words, with the way back where there is one. */

export type FitRevert = { kind: "width"; itemId: string; widthMm: number } | { kind: "remove"; itemId: string } | { kind: "sink" };

/** `id` is the same in every fit of the kitchen: it names the module of the ready-made kitchen, not the cabinet. */
export type FitChange = { id: string; title: string; reason: string; itemIds: string[]; revert: FitRevert | null };

/** A module of the ready-made kitchen as it stands in the room; `id` is the one of a change of its width. */
export type FitModule = { id: string; itemId: string; label: string; widthMm: number };

type Info = {
  doc: RoomDocument;
  plan: FitPlan;
  template: KitchenTemplate;
  idOf: (item: object) => string;
  removedUppers: number;
  uppers: number;
  loweredMm: number;
};

/** "Sirtarë": the name of a cabinet without its width. */
export const kindLabel = (kind: Parameters<typeof moduleName>[0]) => moduleName(kind, 0).replace(/ \d+$/, "");
/** The same for a module of the ready-made kitchen, or a cabinet made from a card. */
export const labelOf = (m: Pick<TemplateModule, "role" | "component">) => templateModuleName(m, 0).replace(/ \d+$/, "");
const widthId = (item: RunItem) => `width:${item.home}`;

export const fitModules = ({ plan, idOf }: Pick<Info, "plan" | "idOf">): FitModule[] =>
  sidesOf(plan.set).flatMap((side) => plan.plans[side]!.items.filter((i) => i.templateIndex !== null).map((i) => ({ id: widthId(i), itemId: idOf(i), label: labelOf(i), widthMm: i.preferredMm })));

/**
 * The id a change has in every fit. Lists saved before that carried the id of the cabinet: their width changes are
 * known only when a single module of the kitchen is of that kind and width; null when it cannot be told.
 */
export function lastingId(template: KitchenTemplate, change: FitChange): string | null {
  if (/^(width:\d+|add:(main|side|left|right):\d+)$/.test(change.id)) return change.id;
  const { revert } = change;
  if (revert?.kind !== "width" || !change.id.startsWith("width:")) return null;
  const same = template.runs.filter((r) => r.side !== "island").flatMap((r) => r.modules).flatMap((m, home) => (m.preferredMm === revert.widthMm && change.title.startsWith(`${labelOf(m)}: `) ? [home] : []));
  return same.length === 1 ? `width:${same[0]}` : null;
}

export const fillerChanges = (fillers: readonly FillerPlace[]): FitChange[] =>
  fillers.map(({ filler, wall, corner, upper }) => ({ id: `filler:${filler.id}`, title: L.fillerTitle(filler.config.width, wall, corner, upper), reason: corner ? L.cornerReason : L.fillerReason, itemIds: [filler.id], revert: null }));

/** True when a module changed wall or its place among the template's modules. */
function moved(info: Info, side: WallSide, run: RunPlan, item: RunItem): boolean {
  const home = modulesFor(info.template.runs, info.plan.set).modules;
  if (!home[side]?.some((m) => m.templateIndex === item.templateIndex)) return true;
  const now = run.items.filter((i) => i.templateIndex !== null).map((i) => i.templateIndex!);
  const at = now.indexOf(item.templateIndex!);
  return now.slice(0, at).some((i) => i > item.templateIndex!) || now.slice(at + 1).some((i) => i < item.templateIndex!);
}

function underWindow(doc: RoomDocument, run: RunPlan, item: RunItem): boolean {
  const wall = doc.walls.find((w) => w.id === run.frame.wallId);
  if (!wall) return false;
  const forward = run.frame.origin.x === wall.start.x && run.frame.origin.y === wall.start.y;
  const center = item.s + item.widthMm / 2;
  const along = forward ? center : run.frame.lengthMm - center;
  return doc.openings.some((o) => o.type === "window" && o.wallId === wall.id && along > o.offsetMm && along < o.offsetMm + o.widthMm);
}

export function fitChanges(info: Info, fillers: readonly FillerPlace[]): FitChange[] {
  const { doc, plan, idOf } = info;
  const out: FitChange[] = [];
  for (const side of sidesOf(plan.set)) {
    const run = plan.plans[side]!;
    const wall = wallLetter(doc.walls, run.frame.wallId!);
    // An L may be mirrored: its short side is the same one on the left and on the right.
    const arm = side !== "main" && info.template.shape === "l" ? "side" : side;
    let added = 0;
    for (const item of run.items) {
      const itemIds = [idOf(item)];
      if (item.templateIndex === null) {
        out.push({ id: `add:${arm}:${added++}`, title: L.addedTitle(moduleName(item.role, item.widthMm)), reason: L.addedReason(wall), itemIds, revert: { kind: "remove", itemId: itemIds[0] } });
        continue;
      }
      if (item.widthMm !== item.preferredMm) {
        out.push({ id: widthId(item), title: L.widthTitle(labelOf(item), item.preferredMm, item.widthMm), reason: L.widthReason(wall), itemIds, revert: { kind: "width", itemId: itemIds[0], widthMm: item.preferredMm } });
      }
      if (!moved(info, side, run, item)) continue;
      if (item.role === "sink" && doc.obstacles.some((o) => o.type === "water_connection" || o.type === "drainage")) {
        const dishwasher = run.items.find((i) => i.role === "dishwasher");
        out.push({
          id: "sink",
          title: underWindow(doc, run, item) ? L.sinkWindow : L.sinkMoved(wall),
          reason: dishwasher ? L.sinkReason : L.sinkReasonAlone,
          itemIds: dishwasher ? [...itemIds, idOf(dishwasher)] : itemIds,
          revert: { kind: "sink" },
        });
      } else if (item.role === "fridge") {
        out.push({ id: "fridge", title: L.fridgeMoved(wall), reason: L.fridgeReason, itemIds, revert: null });
      } else if (item.role === "hob") {
        out.push({ id: "hob", title: L.hobMoved(wall), reason: L.hobReason, itemIds, revert: null });
      }
    }
    for (const m of run.dropped) {
      const name = templateModuleName(m, m.preferredMm);
      out.push({ id: `drop:${m.home}`, title: L.droppedTitle(name), reason: L.droppedReason(wall), itemIds: [], revert: null });
    }
  }
  out.push(...fillerChanges(fillers));
  if (info.removedUppers > 0) out.push({ id: "uppers", title: L.uppersTitle, reason: L.uppersReason(info.removedUppers, info.uppers), itemIds: [], revert: null });
  if (info.loweredMm > 0) out.push({ id: "low", title: L.lowTitle(info.loweredMm), reason: L.lowReason, itemIds: [], revert: null });
  return out;
}

const lengthOf = (items: readonly { widthMm: number }[]) => items.reduce((s, i) => s + i.widthMm, 0);

/** The one-line result on a template card. Filler strips and window gaps are normal and do not count as changes. */
export function fitBadge(info: Info, changes: FitChange[]): { badge: string; exact: boolean } {
  const real = changes.filter((c) => !/^(filler|uppers|low)/.test(c.id));
  if (real.length === 0) return { badge: L.exact, exact: true };
  const home = modulesFor(info.template.runs, info.plan.set).modules;
  const differences = sidesOf(info.plan.set).map((side) => {
    const from = (home[side] ?? []).reduce((s, m) => s + m.preferredMm, 0);
    const to = lengthOf(info.plan.plans[side]!.items);
    return { side, from, to, delta: Math.abs(from - to) };
  });
  const biggest = differences.sort((a, b) => b.delta - a.delta)[0];
  if (biggest.delta === 0) return { badge: L.adaptedOther(real.length), exact: false };
  return { badge: biggest.side === "main" ? L.adapted(biggest.from, biggest.to) : L.adaptedSide(biggest.side, biggest.from, biggest.to), exact: false };
}

