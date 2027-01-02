import type { z } from "zod";

import { CABINET_DEFINITIONS, CATEGORY_LIMITS, DISHWASHER_FRONT_WIDTH_RANGE, END_PANEL_WIDTH_RANGE, FILLER_WIDTH_RANGE, type CabinetDefinition } from "./definitions";
import { floatingShelfIssues, isFloatingShelf } from "./floating-shelf";
import { getProfile, type ConstructionProfile } from "./profiles";
import { cabinetConfigSchema } from "./schema";
import type { CabinetCategory, CabinetConfig, CabinetIssue, CabinetPart } from "./types";

/*
 * Reusable validation. Every function returns structured issues ({ code, path, message }); the engine refuses to
 * generate geometry while any issue exists.
 */

export const BASE_HEIGHT_RANGE: [number, number] = [50, 250];
/** Two boxes count as overlapping only when they intersect by more than this on every axis (touching is fine). */
export const COLLISION_TOLERANCE = 0.05;

const issue = (path: string, code: string, message: string): CabinetIssue => ({ path, code, message });

export function zodIssues(error: z.ZodError): CabinetIssue[] {
  return error.issues.map((i) => issue(i.path.join("."), `invalid_${i.code}`, i.message));
}

function inRange(path: string, label: string, value: number, [min, max]: [number, number]): CabinetIssue[] {
  if (value < min) return [issue(path, `${path}_too_small`, `${label} must be at least ${min} mm (now ${value} mm).`)];
  if (value > max) return [issue(path, `${path}_too_large`, `${label} must be at most ${max} mm (now ${value} mm).`)];
  return [];
}

export const validateWidth = (category: CabinetCategory, width: number) => inRange("width", "Width", width, CATEGORY_LIMITS[category].width);
export const validateHeight = (category: CabinetCategory, height: number) => inRange("height", "Height", height, CATEGORY_LIMITS[category].height);
export const validateDepth = (category: CabinetCategory, depth: number) => inRange("depth", "Depth", depth, CATEGORY_LIMITS[category].depth);

export function validateBoardThickness(config: Pick<CabinetConfig, "boardThickness" | "backThickness" | "width" | "depth">): CabinetIssue[] {
  const out: CabinetIssue[] = [];
  if (config.boardThickness * 2 >= config.width) out.push(issue("boardThickness", "board_too_thick", "Two side panels are wider than the cabinet."));
  if (config.backThickness >= config.depth / 2) out.push(issue("backThickness", "back_too_thick", "The back panel is too thick for the cabinet depth."));
  return out;
}

export function validateShelfSpacing(openingHeight: number, shelfCount: number, shelfThickness: number, minSpacing: number, path: string): CabinetIssue[] {
  if (shelfCount === 0) return [];
  const spacing = (openingHeight - shelfCount * shelfThickness) / (shelfCount + 1);
  return spacing < minSpacing
    ? [issue(path, "shelf_spacing_too_small", `${shelfCount} shelves leave ${Math.round(spacing * 10) / 10} mm between them; the minimum is ${minSpacing} mm.`)]
    : [];
}

export function validateFrontSize(kind: string, width: number, height: number, profile: ConstructionProfile, path: string): CabinetIssue[] {
  const out: CabinetIssue[] = [];
  if (width < profile.fronts.minWidth) out.push(issue(path, "front_too_narrow", `The ${kind} would be ${width} mm wide; the minimum is ${profile.fronts.minWidth} mm.`));
  if (height < profile.fronts.minHeight) out.push(issue(path, "front_too_low", `The ${kind} would be ${height} mm high; the minimum is ${profile.fronts.minHeight} mm.`));
  if (kind === "door" && width > profile.fronts.maxDoorWidth) {
    out.push(issue(path, "door_too_wide", `The door would be ${width} mm wide; the maximum is ${profile.fronts.maxDoorWidth} mm (use two doors).`));
  }
  return out;
}

/** Type- and profile-dependent rules that do not need the derived layout. */
export function validateRules(config: CabinetConfig, def: CabinetDefinition, profile: ConstructionProfile): CabinetIssue[] {
  if (Boolean(config.filler) !== def.filler) return [issue("filler", "filler_mismatch", def.filler ? "A filler needs its kind and side." : "Only fillers have a filler kind.")];
  if (def.filler) {
    const range = config.filler?.kind === "end" ? END_PANEL_WIDTH_RANGE : config.filler?.kind === "dishwasher" ? DISHWASHER_FRONT_WIDTH_RANGE : FILLER_WIDTH_RANGE;
    return [...inRange("width", "Width", config.width, range), ...validateHeight(def.category, config.height), ...validateDepth(def.category, config.depth)];
  }
  const out: CabinetIssue[] = [
    ...validateWidth(def.category, config.width),
    ...(isFloatingShelf(config) ? floatingShelfIssues(config) : validateHeight(def.category, config.height)),
    ...validateDepth(def.category, config.depth),
    ...validateBoardThickness(config),
  ];

  if (def.category === "wall" && config.base.type !== "none") out.push(issue("base.type", "wall_cabinet_base", "Wall cabinets have no plinth or legs."));
  if (config.base.type !== "none") out.push(...inRange("base.height", "Plinth/leg height", config.base.height, BASE_HEIGHT_RANGE));

  if (def.blindCorner && !config.blindCorner) out.push(issue("blindCorner", "blind_corner_required", "Corner cabinets need a blind side and width."));
  if (!def.blindCorner && config.blindCorner) out.push(issue("blindCorner", "blind_corner_not_allowed", "Only corner cabinets have a blind panel."));
  if (config.type === "base_l_corner") {
    if (config.sections.length !== 1 || config.frontMounting !== "overlay") out.push(issue("sections", "l_corner_one_door", "An L-shaped corner has one folding door in front of the box."));
    if (config.width < config.depth + config.frontThickness + profile.fronts.gap + profile.fronts.edgeGap + profile.fronts.minWidth) out.push(issue("width", "l_corner_too_small", "The arms are too short for the folding door."));
  } else if (config.blindCorner && config.blindCorner.width + profile.fronts.minWidth >= config.width) {
    out.push(issue("blindCorner.width", "blind_too_wide", "The blind width leaves no room for a door."));
  }

  config.sections.forEach((s, i) => {
    const p = `sections.${i}`;
    if (!def.allowedFronts.includes(s.front)) out.push(issue(`${p}.front`, "front_not_allowed", `A ${def.label} cannot have a "${s.front}" section.`));
    if ((s.front === "doors" || s.front === "flap") && s.doorCount < 1) out.push(issue(`${p}.doorCount`, "no_doors", "Choose one or two fronts, or make the section open."));
    if (s.front === "doors" && def.blindCorner && s.doorCount !== 1) out.push(issue(`${p}.doorCount`, "corner_single_door", "Blind corner cabinets have one door."));
    if (s.front === "drawers") {
      if (s.drawerCount < 1) out.push(issue(`${p}.drawerCount`, "no_drawers", "A drawer section needs at least one drawer."));
      if (s.shelfCount > 0) out.push(issue(`${p}.shelfCount`, "drawer_section_shelves", "Drawer sections cannot have shelves."));
      if (s.partitionCount > 0) out.push(issue(`${p}.partitionCount`, "drawer_section_partitions", "Drawer sections cannot have partitions."));
    }
    if ((s.front === "niche" || s.appliance === "fridge" || s.appliance === "oven") && (s.shelfCount > 0 || s.partitionCount > 0)) {
      out.push(issue(`${p}.shelfCount`, "appliance_section_interior", "Appliance sections cannot have shelves or partitions."));
    }
    if (s.appliance === "sink" && s.shelfCount > 0) out.push(issue(`${p}.shelfCount`, "sink_shelves", "Sink cabinets have no shelves (pipes)."));
  });

  return out;
}

/** Every board must have a positive size; anything under 1 mm counts as zero-sized. */
export function validatePartDimensions(parts: CabinetPart[]): CabinetIssue[] {
  const out: CabinetIssue[] = [];
  for (const p of parts) {
    for (const [label, v] of [
      ["length", p.length],
      ["width", p.width],
      ["thickness", p.thickness],
      ["cut length", p.cutLength],
      ["cut width", p.cutWidth],
    ] as const) {
      if (!Number.isFinite(v) || v <= 0) out.push(issue(p.key, "negative_dimension", `${p.name}: ${label} is ${v} mm.`));
      else if (v < 1) out.push(issue(p.key, "zero_dimension", `${p.name}: ${label} is below 1 mm.`));
    }
  }
  return out;
}

type Box = Pick<CabinetPart, "position" | "size">;

function overlap(a: Box, b: Box, axis: "x" | "y" | "z") {
  return Math.min(a.position[axis] + a.size[axis], b.position[axis] + b.size[axis]) - Math.max(a.position[axis], b.position[axis]);
}

/** An L-shaped board as two boxes: the whole strip behind the notch, and what stands beside it. */
export function boxesOf({ position, size, notch }: Pick<CabinetPart, "position" | "size" | "notch">): Box[] {
  if (!notch) return [{ position, size }];
  const behind = size.z - notch.z;
  return [
    { position, size: { ...size, z: behind } },
    { position: { ...position, x: notch.side === "left" ? position.x + notch.x : position.x, z: position.z + behind }, size: { ...size, x: size.x - notch.x, z: notch.z } },
  ];
}

/** Pairs of parts whose boxes intersect, ignoring declared housings (grooves). */
export function findCollisions(parts: CabinetPart[]): [CabinetPart, CabinetPart][] {
  const hits: [CabinetPart, CabinetPart][] = [];
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j < parts.length; j++) {
      const a = parts[i];
      const b = parts[j];
      if (a.housedIn.includes(b.key) || b.housedIn.includes(a.key)) continue;
      if (boxesOf(a).some((p) => boxesOf(b).some((q) => (["x", "y", "z"] as const).every((axis) => overlap(p, q, axis) > COLLISION_TOLERANCE)))) hits.push([a, b]);
    }
  }
  return hits;
}

export function validateCollisions(parts: CabinetPart[]): CabinetIssue[] {
  return findCollisions(parts).map(([a, b]) => issue(a.key, "component_collision", `${a.name} overlaps ${b.name}.`));
}

/** Parses the raw configuration and resolves its definition and profile. */
export function parseConfig(input: unknown):
  | { ok: true; config: CabinetConfig; def: CabinetDefinition; profile: ConstructionProfile }
  | { ok: false; errors: CabinetIssue[] } {
  const parsed = cabinetConfigSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: zodIssues(parsed.error) };
  const config = parsed.data;
  const profile = getProfile(config.profileId);
  if (!profile) return { ok: false, errors: [issue("profileId", "unknown_profile", `Unknown construction profile "${config.profileId}".`)] };
  return { ok: true, config, def: CABINET_DEFINITIONS[config.type], profile };
}
