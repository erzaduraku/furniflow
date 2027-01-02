import type { PanelSpec } from "./build";
import { computeFronts, type FrontRect, type Layout } from "./layout";
import type { ConstructionProfile } from "./profiles";
import type { Axis, CabinetConfig, EdgePosition, PartNotch } from "./types";

/*
 * L-shaped corner ("këndi L"): two equal arms along two walls, `width` long and `depth` deep, and a folding door of two
 * leaves in the inside corner. Everything is worked out for a corner on the left (the second arm runs along x = 0) and
 * mirrored for one on the right. Bottom and shelf are one L-shaped board; the back is two boards.
 */

export const isLCorner = (config: Pick<CabinetConfig, "type">) => config.type === "base_l_corner";

/** What the workshop does with an L-shaped board after the saw; the note starts with it. */
export const CUT_CORNER = "Prite këndin";
/** `bandMm`: what the bands along the cut-out add, when the sizes of the cut list leave it out. */
export const cutCornerNote = ({ x, z }: PartNotch, bandMm: number) => `${CUT_CORNER} ${Math.round(x + bandMm)} × ${Math.round(z + bandMm)} mm (forma L)`;

/** Left edge of a box of this width after mirroring. */
const mirrorX = (config: CabinetConfig, x: number, sizeX: number) => (config.blindCorner?.side === "right" ? config.width - x - sizeX : x);
const MIRRORED: Partial<Record<EdgePosition, EdgePosition>> = { left: "right", right: "left" };

function sizeX(s: PanelSpec): number {
  if (s.plane === "YZ") return s.thickness;
  return s.lengthAxis === "x" ? s.length : s.width;
}

function placed(config: CabinetConfig, s: PanelSpec): PanelSpec {
  if (config.blindCorner?.side !== "right") return s;
  return {
    ...s,
    type: s.type === "side_left" ? "side_right" : s.type === "side_right" ? "side_left" : s.type,
    at: [mirrorX(config, s.at[0], sizeX(s)), s.at[1], s.at[2]],
    banded: s.banded?.map((e) => MIRRORED[e] ?? e),
    notch: s.notch && { ...s.notch, side: "left" },
    facing: s.facing && (s.facing === "left" ? "right" : "left"),
  };
}

/** The leaf along the first wall; it folds onto the other leaf and carries the handle at its far edge. */
export function foldingLeaf(config: CabinetConfig, profile: ConstructionProfile, L: Layout): FrontRect {
  const { edgeGap, gap } = profile.fronts;
  const fronts = computeFronts({ ...config, blindCorner: null }, profile, L);
  const [from, to] = [config.depth + L.ft + gap, config.width - edgeGap];
  const x0 = mirrorX(config, from, to - from);
  return { kind: "door", section: 0, index: 0, x0, x1: x0 + to - from, y0: Math.min(...fronts.map((f) => f.y0)), y1: Math.max(...fronts.map((f) => f.y1)) };
}

export function lCornerPanels(config: CabinetConfig, profile: ConstructionProfile, L: Layout): PanelSpec[] {
  const { width: W, depth: D } = config;
  const { t, bt, carcassZ0: c0, interiorZ0: i0 } = L;
  const front = config.edgeBanding.carcass === "front";
  const on = (...edges: EdgePosition[]) => (front ? edges : []);
  const grooved = profile.back.mode === "grooved";
  const g = profile.back.grooveDepth;
  const rail = profile.sinkRailDepth;
  const under = profile.bottomJoint === "under-sides";
  const end = under ? W : W - t;
  const inner = W - t;
  const notch = (to: number, from: number): PartNotch => ({ x: to - from, z: to - from, side: "right" });
  const sideHeight = L.sideY1 - L.sideY0;
  const bottomNotch = notch(end, D);
  const out: PanelSpec[] = [
    { key: "side-right", type: "side_right", group: "carcass", name: "Side, first arm", plane: "YZ", lengthAxis: "y", at: [W - t, L.sideY0, c0], length: sideHeight, width: D - c0, thickness: t, slot: "side", banded: on("front") },
    { key: "side-left", type: "side_left", group: "carcass", name: "Side, second arm", plane: "XY", lengthAxis: "y", at: [c0, L.sideY0, W - t], length: sideHeight, width: D - c0, thickness: t, slot: "side", banded: on("right") },
    { key: "bottom", type: "bottom", group: "carcass", name: "Bottom, L-shaped", plane: "XZ", lengthAxis: "x", at: [c0, L.baseH, c0], length: end - c0, width: end - c0, thickness: t, slot: "body", banded: on("front", "right"), notch: bottomNotch },
  ];

  const railAt = (key: string, type: "rail_front" | "rail_back", name: string, lengthAxis: Axis, x: number, z: number, length: number, banded: EdgePosition[] = []): PanelSpec => ({
    key, type, group: "carcass", name, plane: "XZ", lengthAxis, at: [x, L.topY - t, z], length, width: rail, thickness: t, slot: "body", banded,
  });
  out.push(
    railAt("rail-front", "rail_front", "Front rail, first arm", "x", D - rail, D - rail, inner - D + rail, on("front")),
    railAt("rail-front-2", "rail_front", "Front rail, second arm", "z", D - rail, D, inner - D, on("right")),
    railAt("rail-back", "rail_back", "Rear rail, first arm", "x", i0, i0, inner - i0),
    railAt("rail-back-2", "rail_back", "Rear rail, second arm", "z", i0, i0 + rail, inner - i0 - rail),
  );

  const backY0 = grooved ? L.baseH + t - g : L.baseH;
  const backTo = grooved ? inner + g : W;
  const back = (key: string, name: string, plane: "XY" | "YZ", at: [number, number, number], width: number, facing?: "left"): PanelSpec => ({
    facing, key, type: "back", group: "back", name, plane, lengthAxis: "y", at, length: L.topY - backY0, width, thickness: bt, slot: "back", grain: "none", housedIn: grooved ? ["side-left", "side-right", "bottom"] : [],
  });
  out.push(
    back("back", "Back, first arm", "XY", [L.backZ0, backY0, L.backZ0], backTo - L.backZ0),
    back("back-2", "Back, second arm", "YZ", [L.backZ0, backY0, L.backZ1], backTo - L.backZ1, "left"),
  );

  const { shelfCount } = config.sections[0];
  const { y0, height } = L.sections[0];
  const spacing = (height - shelfCount * t) / (shelfCount + 1);
  const clr = profile.shelf.sideClearance;
  const shelfNotch = notch(inner - clr, D - profile.shelf.frontSetback);
  for (let k = 0; k < shelfCount; k++) {
    out.push({
      key: `shelf-0-0-${k}`, type: "shelf", group: "interior", name: `Shelf ${k + 1}, L-shaped`, plane: "XZ", lengthAxis: "x", at: [i0 + clr, y0 + spacing * (k + 1) + t * k, i0 + clr], length: inner - i0 - 2 * clr, width: inner - i0 - 2 * clr, thickness: t,
      slot: "shelf", banded: on("front", "right"), section: 0, notch: shelfNotch,
    });
  }

  const leaf = foldingLeaf({ ...config, blindCorner: null }, profile, L);
  const door = { type: "door" as const, group: "fronts" as const, lengthAxis: "y" as const, length: leaf.y1 - leaf.y0, thickness: L.ft, slot: "door" as const, section: 0 };
  const all: EdgePosition[] = config.edgeBanding.fronts === "all" ? ["left", "right", "top", "bottom", "front", "back"] : [];
  const [z0, z1] = [D + profile.fronts.edgeGap, W - profile.fronts.edgeGap];
  out.push(
    { ...door, key: "door-fold", name: "Folding leaf", plane: "XY", at: [leaf.x0, leaf.y0, D], width: leaf.x1 - leaf.x0, banded: all },
    { ...door, facing: "right", key: "door-body", name: "Leaf on the cabinet", plane: "YZ", at: [D, leaf.y0, z0], width: z1 - z0, banded: all },
  );

  if (config.base.type === "plinth") {
    const at = D - profile.plinth.setback - t;
    const plinth = { type: "plinth" as const, group: "base" as const, lengthAxis: "x" as Axis, width: L.baseH, thickness: t, slot: "body" as const };
    out.push(
      { ...plinth, key: "plinth", name: "Plinth, first arm", plane: "XY", at: [at, 0, at], length: W - at },
      { ...plinth, key: "plinth-2", name: "Plinth, second arm", plane: "YZ", lengthAxis: "z", at: [at, 0, at + t], length: W - at - t },
    );
  }
  return out.map((s) => placed(config, s));
}

/** Also under a plinth, which is clipped to them. */
export const L_CORNER_LEGS = 6;

/** Two legs at the end of each arm, one in the corner of the walls and one in the inside corner. */
export function lCornerLegs(config: CabinetConfig, profile: ConstructionProfile): { x: number; z: number }[] {
  const { setback, legSize, legInset } = profile.plinth;
  const far = config.width - legInset - legSize;
  const inside = config.depth - setback - legSize;
  return [[legInset, legInset], [far, legInset], [far, inside], [legInset, far], [inside, far], [inside, inside]].map(([x, z]) => ({ x: mirrorX(config, x, legSize), z }));
}
