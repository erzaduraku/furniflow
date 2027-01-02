import type { CabinetDefinition } from "./definitions";
import type { ConstructionProfile } from "./profiles";
import type { CabinetConfig, CabinetDimensions, CabinetIssue, SectionLayout } from "./types";

/*
 * Derived carcass layout: the construction rules that turn external dimensions into carcass, interior, section and
 * front rectangles. Pure arithmetic in millimeters; problems are reported as issues, never clamped away.
 */

/** Rounds to 0.1 mm so repeated additions do not leak floating-point noise into part sizes. */
export const r = (v: number) => Math.round(v * 10) / 10;

export type Layout = {
  t: number;
  bt: number;
  ft: number;
  /** Height of the plinth/legs (0 for none); also the y of the carcass underside. */
  baseH: number;
  carcassH: number;
  topY: number;
  /** Side panels' vertical extent (depends on the top/bottom joints). */
  sideY0: number;
  sideY1: number;
  /** Rear edge of sides/top/bottom (overlay backs sit behind it). */
  carcassZ0: number;
  backZ0: number;
  backZ1: number;
  /** Usable interior depth range: from the front face of the back panel to the carcass front (or behind inset fronts). */
  interiorZ0: number;
  interiorZ1: number;
  interiorY0: number;
  interiorY1: number;
  innerW: number;
  sections: SectionLayout[];
  /** z range of the fronts. */
  frontZ0: number;
  frontZ1: number;
  rails: boolean;
};

export type FrontKind = "door" | "flap" | "drawer" | "blind";
export type FrontRect = { kind: FrontKind; section: number; index: number; x0: number; x1: number; y0: number; y1: number };

export function baseHeight(config: CabinetConfig) {
  return config.base.type === "none" ? 0 : config.base.height;
}

export function computeLayout(config: CabinetConfig, profile: ConstructionProfile, def: CabinetDefinition, issues: CabinetIssue[]): Layout | null {
  const { width: W, depth: D, boardThickness: t, backThickness: bt, frontThickness: ft } = config;
  const baseH = baseHeight(config);
  const carcassH = config.height - baseH;
  const topY = baseH + carcassH;
  const rails = def.top === "rails" || (profile.baseTopRails && def.category === "base");
  const innerW = r(W - 2 * t);
  const innerH = r(carcassH - 2 * t);

  const grooved = profile.back.mode === "grooved";
  const carcassZ0 = grooved ? 0 : bt;
  const backZ0 = grooved ? profile.back.setback : 0;
  const backZ1 = backZ0 + bt;
  const interiorZ0 = backZ1;
  const interiorZ1 = config.frontMounting === "inset" ? D - ft : D;

  const add = (path: string, code: string, message: string) => issues.push({ path, code, message });

  if (carcassH <= 2 * t) add("height", "carcass_too_low", `The carcass (height minus base, ${r(carcassH)} mm) must be higher than two board thicknesses.`);
  if (innerW < profile.minColumnWidth) add("width", "interior_too_narrow", `Interior width ${innerW} mm is below the minimum of ${profile.minColumnWidth} mm.`);
  if (grooved && profile.back.grooveDepth >= t) add("boardThickness", "groove_too_deep", `The back groove (${profile.back.grooveDepth} mm) must be shallower than the board (${t} mm).`);
  const usableDepth = r(interiorZ1 - interiorZ0);
  if (usableDepth < 100) add("depth", "interior_too_shallow", `Usable interior depth ${usableDepth} mm is below 100 mm.`);
  if (rails && 2 * profile.sinkRailDepth > interiorZ1 - interiorZ0) add("depth", "rails_do_not_fit", "The sink rails do not fit into the cabinet depth.");
  if (issues.length) return null;

  // Sections: clear openings stacked from the bottom, separated by fixed dividers of board thickness.
  const n = config.sections.length;
  const fixed = config.sections.reduce((sum, s) => sum + (s.height ?? 0), 0);
  const autoCount = config.sections.filter((s) => s.height === null).length;
  const free = innerH - (n - 1) * t - fixed;
  if (autoCount === 0 && Math.abs(free) > 0.05) {
    add("sections", "section_heights_mismatch", `Fixed section heights must add up to ${r(innerH - (n - 1) * t)} mm (now ${r(fixed)} mm); leave one section on "auto".`);
    return null;
  }
  const autoH = autoCount ? free / autoCount : 0;
  const sections: SectionLayout[] = [];
  let y = baseH + t;
  config.sections.forEach((s, index) => {
    const height = r(s.height ?? autoH);
    if (height < profile.minSectionHeight) {
      add(`sections.${index}.height`, "section_too_low", `Section ${index + 1} would be ${height} mm high; the minimum is ${profile.minSectionHeight} mm.`);
    }
    const p = s.partitionCount;
    const colW = r((innerW - p * t) / (p + 1));
    if (colW < profile.minColumnWidth) {
      add(`sections.${index}.partitionCount`, "column_too_narrow", `With ${p} partition(s) each column is ${colW} mm wide; the minimum is ${profile.minColumnWidth} mm.`);
    }
    const columns = Array.from({ length: p + 1 }, (_, i) => {
      const x0 = r(t + i * (colW + t));
      return { x0, x1: r(x0 + colW), width: colW };
    });
    sections.push({ index, y0: r(y), y1: r(y + height), height, columns });
    y += height + t;
  });
  if (issues.length) return null;

  const frontZ0 = config.frontMounting === "inset" ? D - ft : D;
  return {
    t,
    bt,
    ft,
    baseH,
    carcassH,
    topY,
    sideY0: profile.bottomJoint === "under-sides" ? baseH + t : baseH,
    sideY1: profile.topJoint === "over-sides" && !rails ? topY - t : topY,
    carcassZ0,
    backZ0,
    backZ1,
    interiorZ0,
    interiorZ1,
    interiorY0: baseH + t,
    interiorY1: topY - t,
    innerW,
    sections,
    frontZ0,
    frontZ1: frontZ0 + ft,
    rails,
  };
}

export function layoutDimensions(config: CabinetConfig, layout: Layout): CabinetDimensions {
  const frontDepth = config.frontMounting === "overlay" && config.sections.some((s) => s.front !== "open" && s.front !== "niche") ? layout.ft : 0;
  return {
    // An L-shaped corner reaches as far along the second wall as along the first.
    external: { width: config.width, height: config.height, depth: config.type === "base_l_corner" ? config.width : r(config.depth + frontDepth) },
    carcass: { width: config.width, height: r(layout.carcassH), depth: config.depth, bottomY: layout.baseH },
    internal: { width: layout.innerW, height: r(layout.interiorY1 - layout.interiorY0), depth: r(layout.interiorZ1 - layout.interiorZ0) },
    sections: layout.sections,
  };
}

/** Splits [a, b] into parts proportional to `weights`, with `gap` between neighbours. */
function split(a: number, b: number, weights: number[], gap: number): [number, number][] {
  const total = weights.reduce((s, w) => s + w, 0);
  const usable = b - a - gap * (weights.length - 1);
  const out: [number, number][] = [];
  let pos = a;
  weights.forEach((w, i) => {
    const end = i === weights.length - 1 ? b : pos + (usable * w) / total;
    out.push([r(pos), r(end)]);
    pos = end + gap;
  });
  return out;
}

/**
 * Front rectangles (x/y in cabinet space). Overlay fronts cover the carcass edges with `edgeGap` at the outside and
 * meet at divider centre lines with `gap`; inset fronts sit inside each section opening with `edgeGap` all round.
 */
export function computeFronts(config: CabinetConfig, profile: ConstructionProfile, layout: Layout): FrontRect[] {
  const { edgeGap, gap } = profile.fronts;
  const { t } = layout;
  const last = layout.sections.length - 1;
  const fronts: FrontRect[] = [];

  for (const s of layout.sections) {
    const sec = config.sections[s.index];
    if (sec.front === "open" || sec.front === "niche") continue;

    let x0: number, x1: number, y0: number, y1: number;
    if (config.frontMounting === "overlay") {
      x0 = edgeGap;
      x1 = config.width - edgeGap;
      y0 = s.index === 0 ? layout.baseH + edgeGap : s.y0 - t / 2 + gap / 2;
      y1 = s.index === last ? layout.topY - edgeGap : s.y1 + t / 2 - gap / 2;
    } else {
      x0 = t + edgeGap;
      x1 = config.width - t - edgeGap;
      y0 = s.y0 + edgeGap;
      y1 = s.y1 - edgeGap;
    }

    if (sec.front === "drawers") {
      const weights = sec.drawerWeights ?? Array.from({ length: sec.drawerCount }, () => 1);
      split(y0, y1, weights, gap).forEach(([a, b], index) => fronts.push({ kind: "drawer", section: s.index, index, x0: r(x0), x1: r(x1), y0: a, y1: b }));
      continue;
    }
    if (sec.front === "flap") {
      // Bi-fold flaps are stacked; the upper one is index 1.
      split(y0, y1, Array.from({ length: sec.doorCount }, () => 1), gap).forEach(([a, b], index) =>
        fronts.push({ kind: "flap", section: s.index, index, x0: r(x0), x1: r(x1), y0: a, y1: b }),
      );
      continue;
    }

    // Doors, optionally beside a blind-corner panel.
    if (config.blindCorner) {
      const edge = config.blindCorner.side === "left" ? config.blindCorner.width : config.width - config.blindCorner.width;
      const [blind, door]: [number, number][] =
        config.blindCorner.side === "left"
          ? [
              [x0, edge - gap / 2],
              [edge + gap / 2, x1],
            ]
          : [
              [edge + gap / 2, x1],
              [x0, edge - gap / 2],
            ];
      fronts.push({ kind: "blind", section: s.index, index: 0, x0: r(blind[0]), x1: r(blind[1]), y0: r(y0), y1: r(y1) });
      fronts.push({ kind: "door", section: s.index, index: 0, x0: r(door[0]), x1: r(door[1]), y0: r(y0), y1: r(y1) });
      continue;
    }
    split(x0, x1, Array.from({ length: sec.doorCount }, () => 1), gap).forEach(([a, b], index) =>
      fronts.push({ kind: "door", section: s.index, index, x0: a, x1: b, y0: r(y0), y1: r(y1) }),
    );
  }
  return fronts;
}
