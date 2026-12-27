import { drawerCount, TERMS } from "@/lib/i18n/terms";
import { dec, sub, toFixed } from "@/lib/money/decimal";
import { HANDLE_FINISH_OPTIONS, HANDLE_OPTIONS, type HandleFinishId, type HandleStyle } from "@/lib/hardware/options";

/*
 * What changed between two design snapshots (`private.project_design_snapshot`). Pure: no database, no React.
 * Changes are applied to the older design one by one; each price delta is the difference that step makes, so the
 * deltas always add up to the difference between the two totals.
 */

type Row = Record<string, unknown>;
export type DesignSnapshot = {
  rooms: {
    room: Row & { id: string };
    walls?: Row[];
    openings?: Row[];
    obstacles?: Row[];
    furniture: (Row & { id: string })[];
    countertops: (Row & { id: string })[];
  }[];
};

export type PricedCabinet = Row & { id: string; roomMaterials: Row | null };
export type PricedCountertop = Row & { id: string; roomMaterials: Row | null };
/** The part of a design that has a price. */
export type PricedDesign = { cabinets: PricedCabinet[]; countertops: PricedCountertop[] };

export type ChangeKind = "added" | "removed" | "size" | "layout" | "material" | "hardware" | "worktop" | "room" | "moved" | "other";

export type DesignChange = {
  kind: ChangeKind;
  /** "Pjesa" column. */
  part: string;
  before: string;
  after: string;
  /** Null when prices are unknown or not shown to this user. */
  delta: string | null;
};

export type DesignDiff = { changes: DesignChange[]; totalBefore: string | null; totalAfter: string | null; delta: string | null };

export type DiffOptions = { price?: (design: PricedDesign) => string | null; materialName?: (id: string) => string };

const NONE = "—";
/** Stable text of a value: jsonb round trips reorder object keys. */
const stable = (value: unknown): string =>
  JSON.stringify(value, (_key, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)) ?? "null";
const same = (a: unknown, b: unknown) => stable(a) === stable(b);
const config = (row: Row) => (row.config ?? {}) as Row;
const pick = (row: Row, keys: readonly string[]) => Object.fromEntries(keys.map((k) => [k, row[k]]));

export function pricedDesign(snapshot: DesignSnapshot): PricedDesign {
  const design: PricedDesign = { cabinets: [], countertops: [] };
  for (const room of snapshot.rooms) {
    const roomMaterials = (room.room.material_defaults ?? null) as Row | null;
    for (const f of room.furniture) design.cabinets.push({ ...f, roomMaterials });
    for (const c of room.countertops) design.countertops.push({ ...c, roomMaterials });
  }
  return design;
}

const SIZE_ROW = ["width_mm", "height_mm", "depth_mm"] as const;
const SIZE_CONFIG = ["width", "height", "depth", "base", "ceilingExtension"] as const;
const LAYOUT_ROW = ["cabinet_type", "category"] as const;
const LAYOUT_CONFIG = ["type", "sections", "frontMounting", "blindCorner"] as const;
const MATERIAL_CONFIG = ["materials", "cabinetMaterial", "colors"] as const;
const HARDWARE_CONFIG = ["handle", "hardwareStyle", "hardware"] as const;
const POSITION_ROW = ["room_id", "position_x_mm", "position_y_mm", "elevation_mm", "rotation_deg", "allow_overlap"] as const;

const sizeText = (c: Row) => `${c.width_mm} × ${c.height_mm} × ${c.depth_mm} mm`;

function frontsText(row: Row): string {
  const sections = (config(row).sections ?? []) as { front?: string; doorCount?: number; drawerCount?: number }[];
  const parts = sections.map((s) => {
    if (s.front === "drawers") return drawerCount(s.drawerCount ?? 0);
    if (s.front === "doors") return s.doorCount === 2 ? "2 dyer" : "Derë";
    if (s.front === "flap") return "Kapak që hapet lart";
    if (s.front === "niche") return "Vend për pajisje";
    return "Raft i hapur";
  });
  return parts.join(" + ") || NONE;
}

function handleText(row: Row): string {
  const handle = config(row).handle as { type?: string; length?: number } | undefined;
  const style = (config(row).hardwareStyle as { handle?: { style: HandleStyle; finish: HandleFinishId } } | undefined)?.handle;
  if (style) {
    if (style.style === "gola" || style.style === "push") return HANDLE_OPTIONS[style.style].label;
    const name = `${HANDLE_OPTIONS[style.style].label} · ${HANDLE_FINISH_OPTIONS[style.finish].label.toLowerCase()}`;
    return style.style === "bar" && handle?.length ? `${name} ${handle.length} mm` : name;
  }
  if (!handle || handle.type === "none") return "Pa doreza";
  if (handle.type === "knob") return HANDLE_OPTIONS.knob.label;
  if (handle.type === "edge-profile") return HANDLE_OPTIONS.edge.label;
  return `${HANDLE_OPTIONS.bar.label} ${handle.length} mm`;
}

function materialText(row: Row, name: (id: string) => string): string {
  const c = config(row);
  const materials = (c.materials ?? {}) as Record<string, string | null>;
  const id = materials.front ?? (c.cabinetMaterial as string | null) ?? materials.body;
  return id ? name(id) : "Materiali i dhomës";
}

/** Its own material, else the one chosen for the room. */
const worktopMaterial = (c: Row) => (c.material_id ?? (c.roomMaterials as Row | null)?.countertop ?? null) as string | null;

function worktopText(list: Row[], name: (id: string) => string): string {
  if (!list.length) return NONE;
  const names = [...new Set(list.map(worktopMaterial).map((id) => (id ? name(id) : "pa material")))];
  const metres = list.reduce((sum, c) => sum + Number(c.length_mm ?? 0), 0) / 1000;
  return `${names.join(", ")} · ${metres.toFixed(2)} m`;
}

type Step = { kind: ChangeKind; part: string; before: string; after: string; ids: string[]; apply: (design: PricedDesign) => void };

const WORKTOP_FIELDS = ["position_x_mm", "position_y_mm", "elevation_mm", "rotation_deg", "length_mm", "depth_mm", "thickness_mm", "overhang_front_mm", "overhang_back_mm", "overhang_left_mm", "overhang_right_mm", "material_id"] as const;

export function diffDesignVersions(previous: DesignSnapshot, next: DesignSnapshot, options: DiffOptions = {}): DesignDiff {
  const name = options.materialName ?? ((id: string) => id);
  const a = pricedDesign(previous);
  const b = pricedDesign(next);
  const before = new Map(a.cabinets.map((c) => [c.id, c]));
  const after = new Map(b.cabinets.map((c) => [c.id, c]));
  const steps: Step[] = [];

  const edit = (design: PricedDesign, id: string, change: (c: PricedCabinet) => PricedCabinet) => {
    design.cabinets = design.cabinets.map((c) => (c.id === id ? change(c) : c));
  };
  const copy = (id: string, rowKeys: readonly string[], configKeys: readonly string[]) => (design: PricedDesign) => {
    const target = after.get(id)!;
    edit(design, id, (c) => ({ ...c, ...pick(target, rowKeys), config: { ...config(c), ...pick(config(target), configKeys) } }));
  };
  /** Same change on several cabinets (handles, materials) becomes one row "… × n". */
  const grouped = new Map<string, Step>();
  const group = (step: Step) => {
    const key = `${step.kind}|${step.part}|${step.before}|${step.after}`;
    const existing = grouped.get(key);
    if (!existing) return void grouped.set(key, step);
    const applyFirst = existing.apply;
    existing.ids.push(...step.ids);
    existing.apply = (design) => (applyFirst(design), step.apply(design));
  };

  for (const [id, old] of before) {
    if (!after.has(id))
      steps.push({ kind: "removed", part: String(old.name), before: sizeText(old), after: "U hoq", ids: [id], apply: (d) => void (d.cabinets = d.cabinets.filter((c) => c.id !== id)) });
  }
  for (const [id, cabinet] of after) {
    const old = before.get(id);
    if (!old) {
      steps.push({ kind: "added", part: String(cabinet.name), before: NONE, after: sizeText(cabinet), ids: [id], apply: (d) => void d.cabinets.push(cabinet) });
      continue;
    }
    const changed = (rowKeys: readonly string[], configKeys: readonly string[]) => !same(pick(old, rowKeys), pick(cabinet, rowKeys)) || !same(pick(config(old), configKeys), pick(config(cabinet), configKeys));
    const part = String(cabinet.name);
    if (changed(SIZE_ROW, SIZE_CONFIG)) steps.push({ kind: "size", part, before: sizeText(old), after: sizeText(cabinet), ids: [id], apply: copy(id, SIZE_ROW, SIZE_CONFIG) });
    if (changed(LAYOUT_ROW, LAYOUT_CONFIG)) steps.push({ kind: "layout", part, before: frontsText(old), after: frontsText(cabinet), ids: [id], apply: copy(id, LAYOUT_ROW, LAYOUT_CONFIG) });
    if (changed([], MATERIAL_CONFIG))
      group({ kind: "material", part: "Materiali", before: materialText(old, name), after: materialText(cabinet, name), ids: [id], apply: copy(id, [], MATERIAL_CONFIG) });
    if (changed([], HARDWARE_CONFIG)) {
      const handles = handleText(old) !== handleText(cabinet);
      group({ kind: "hardware", part: handles ? TERMS.handles : TERMS.hardware, before: handleText(old), after: handleText(cabinet), ids: [id], apply: copy(id, [], HARDWARE_CONFIG) });
    }
    if (!same(old.roomMaterials, cabinet.roomMaterials))
      group({ kind: "material", part: "Materialet e dhomës", before: NONE, after: "Të ndryshuara", ids: [id], apply: (d) => edit(d, id, (c) => ({ ...c, roomMaterials: cabinet.roomMaterials })) });
    if (changed(POSITION_ROW, [])) group({ kind: "moved", part: "Pozicioni", before: NONE, after: "Të zhvendosura", ids: [id], apply: copy(id, POSITION_ROW, []) });
  }

  const tops = (list: Row[]) => list.map((c) => ({ ...pick(c, WORKTOP_FIELDS), material_id: worktopMaterial(c) })).map(stable).sort();
  const [topsBefore, topsAfter] = [worktopText(a.countertops, name), worktopText(b.countertops, name)];
  if (!same(tops(a.countertops), tops(b.countertops)))
    steps.push({ kind: "worktop", part: TERMS.countertop, before: topsBefore, after: topsAfter === topsBefore ? "Masat ose vendi ndryshuan" : topsAfter, ids: [], apply: (d) => void (d.countertops = [...b.countertops]) });

  const measures = (s: DesignSnapshot) =>
    s.rooms.map((r) => [r.room.id, r.room.ceiling_height_mm, r.walls ?? [], r.openings ?? [], r.obstacles ?? []]);
  if (!same(measures(previous), measures(next))) steps.push({ kind: "room", part: "Dhoma", before: NONE, after: "Masat ose hapjet ndryshuan", ids: [], apply: () => {} });

  steps.push(...grouped.values());

  // Whatever the specific steps did not copy (board thickness, edge banding …) closes the gap to the newer design.
  const working: PricedDesign = { cabinets: [...a.cabinets], countertops: [...a.countertops] };
  const price = options.price;
  const totalBefore = price ? price(working) : null;
  let current = totalBefore;
  const measure = (apply: Step["apply"]) => {
    apply(working);
    const total = price ? price(working) : null;
    const delta = total === null || current === null ? null : toFixed(sub(dec(total), dec(current)), 2);
    current = total;
    return delta;
  };
  const changes: DesignChange[] = steps.map((step) => ({
    kind: step.kind,
    part: step.part,
    before: step.before,
    after: step.ids.length > 1 ? `${step.after} × ${step.ids.length}` : step.after,
    delta: measure(step.apply),
  }));

  const rest = [...after.values()].filter((cabinet) => {
    const done = working.cabinets.find((c) => c.id === cabinet.id);
    return !!done && !same({ ...config(done), id: null }, { ...config(cabinet), id: null });
  });
  if (rest.length) {
    const delta = measure((d) => rest.forEach((cabinet) => edit(d, cabinet.id, () => cabinet)));
    changes.push({ kind: "other", part: "Detaje të tjera", before: NONE, after: rest.map((c) => String(c.name)).join(", "), delta });
  }

  const totalAfter = current;
  const delta = totalBefore === null || totalAfter === null ? null : toFixed(sub(dec(totalAfter), dec(totalBefore)), 2);
  return { changes, totalBefore, totalAfter, delta };
}
