import { handleLengthFor, handlesPerFront } from "@/lib/hardware/rules";

import { dishwasherFront, fillerFrame, fillerPanels } from "./filler";
import { computeFronts, computeLayout, layoutDimensions, r, type FrontRect, type Layout } from "./layout";
import { floatingShelfDimensions, floatingShelfPanels, isFloatingShelf } from "./floating-shelf";
import { cutCornerNote, foldingLeaf, isLCorner, lCornerLegs, lCornerPanels } from "./l-corner";
import { resolveFinishColor, resolveMaterial, WORKSHOP_EDGE_BANDING, type RoomMaterialDefaults } from "./materials";
import type { ConstructionProfile } from "./profiles";
import type { CabinetDefinition } from "./definitions";
import type {
  Axis,
  CabinetConfig,
  CabinetIssue,
  CabinetPart,
  CabinetResult,
  EdgePosition,
  GrainConstraint,
  HardwareSlot,
  MaterialSlot,
  PartEdge,
  PartGroup,
  PartNotch,
  PartType,
  Plane,
} from "./types";
import {
  parseConfig,
  validateCollisions,
  validateFrontSize,
  validatePartDimensions,
  validateRules,
  validateShelfSpacing,
} from "./validation";

/** Bump when the construction rules change, so stored component snapshots can be recognised as outdated. */
export const ENGINE_VERSION = 1;

const PLANE_AXES: Record<Plane, [Axis, Axis]> = { XY: ["x", "y"], XZ: ["x", "z"], YZ: ["y", "z"] };
const AXIS_ENDS: Record<Axis, [EdgePosition, EdgePosition]> = { x: ["left", "right"], y: ["bottom", "top"], z: ["back", "front"] };
const ALL_EDGES: EdgePosition[] = ["left", "right", "bottom", "top", "back", "front"];

const HANDLE = { barSection: 12, barProjection: 30, knob: 30, knobProjection: 25, edgeInset: 40 };

export const MANUFACTURING_DISCLAIMER =
  "Calculated part sizes only. Machining (hinge bores, shelf-pin holes, connectors, groove positions) is described in notes and is not defined as production data.";

export type PanelSpec = {
  key: string;
  type: PartType;
  group: PartGroup;
  name: string;
  plane: Plane;
  lengthAxis: Axis;
  /** Min corner. */
  at: [number, number, number];
  length: number;
  width: number;
  /** Added to the board's width but not to its place in the cabinet: it is cut off on site. */
  scribe?: number;
  thickness: number;
  slot: MaterialSlot;
  grain?: GrainConstraint;
  banded?: EdgePosition[];
  /** Edges without a band of their own that lie under the band of the board glued on: cut back like banded ones. */
  underBand?: EdgePosition[];
  section?: number | null;
  housedIn?: string[];
  notch?: PartNotch;
  facing?: "left" | "right";
  notes?: string[];
};

type Ctx = { config: CabinetConfig; profile: ConstructionProfile; parts: CabinetPart[]; issues: CabinetIssue[]; room: RoomMaterialDefaults | null };

function axisSizes(plane: Plane, lengthAxis: Axis, length: number, width: number, thickness: number) {
  const [a, b] = PLANE_AXES[plane];
  const widthAxis = lengthAxis === a ? b : a;
  const thicknessAxis = (["x", "y", "z"] as Axis[]).find((ax) => ax !== a && ax !== b)!;
  const size = { x: 0, y: 0, z: 0 };
  size[lengthAxis] = length;
  size[widthAxis] = width;
  size[thicknessAxis] = thickness;
  return { size, widthAxis };
}

function addPanel(ctx: Ctx, s: PanelSpec) {
  const { config, profile } = ctx;
  const length = r(s.length);
  const width = r(s.width);
  const { size, widthAxis } = axisSizes(s.plane, s.lengthAxis, length, width, s.thickness);
  const boardWidth = r(width + (s.scribe ?? 0));
  const bandThickness = config.edgeBanding.thickness;
  const band = (pos: EdgePosition) => (bandThickness > 0 && s.banded?.includes(pos) ? { materialId: config.materials.edgeBanding ?? WORKSHOP_EDGE_BANDING, thickness: bandThickness } : null);
  const edges: PartEdge[] = [
    { edge: "L1", position: AXIS_ENDS[widthAxis][1], band: band(AXIS_ENDS[widthAxis][1]) },
    { edge: "L2", position: AXIS_ENDS[widthAxis][0], band: band(AXIS_ENDS[widthAxis][0]) },
    { edge: "W1", position: AXIS_ENDS[s.lengthAxis][1], band: band(AXIS_ENDS[s.lengthAxis][1]) },
    { edge: "W2", position: AXIS_ENDS[s.lengthAxis][0], band: band(AXIS_ENDS[s.lengthAxis][0]) },
  ];
  const finishColor = resolveFinishColor(config, s.slot);
  const bandOn = (names: string[]) =>
    profile.subtractBandingFromCutSize && !s.notch ? edges.filter((e) => names.includes(e.edge)).reduce((sum, e) => sum + (e.band || s.underBand?.includes(e.position) ? bandThickness : 0), 0) : 0;

  ctx.parts.push({
    id: `${config.id}:${s.key}`,
    cabinetId: config.id,
    key: s.key,
    type: s.type,
    kind: "panel",
    group: s.group,
    name: s.name,
    length,
    width: boardWidth,
    thickness: s.thickness,
    cutLength: r(length - bandOn(["W1", "W2"])),
    cutWidth: r(boardWidth - bandOn(["L1", "L2"])),
    quantity: 1,
    materialSlot: s.slot,
    materialId: resolveMaterial({ part: s.type === "plinth" ? "plinth" : s.slot }, config, ctx.room),
    finishColor,
    hardwareSlot: null,
    hardwareId: null,
    grain: s.grain ?? "length",
    edges,
    position: { x: r(s.at[0]), y: r(s.at[1]), z: r(s.at[2]) },
    size,
    orientation: { plane: s.plane, lengthAxis: s.lengthAxis },
    ...(s.facing ? { facing: s.facing } : {}),
    ...(s.notch ? { notch: { ...s.notch, x: r(s.notch.x), z: r(s.notch.z) } } : {}),
    sectionIndex: s.section ?? null,
    housedIn: s.housedIn ?? [],
    notes: [
      ...(s.notes ?? []),
      ...(s.notch ? [cutCornerNote(s.notch, profile.subtractBandingFromCutSize && s.banded?.length ? bandThickness : 0)] : []),
      ...(finishColor ? [`Finish colour ${finishColor}.`] : []),
    ],
  });
}

function addHardware(
  ctx: Ctx,
  h: { key: string; type: PartType; name: string; at: [number, number, number]; size: [number, number, number]; slot: HardwareSlot; section?: number | null; notes?: string[] },
) {
  const axes: Axis[] = ["x", "y", "z"];
  const sorted = axes.map((a, i) => ({ a, v: h.size[i] })).sort((p, q) => q.v - p.v);
  const plane = ([sorted[0].a, sorted[1].a].sort().join("").toUpperCase() as Plane);
  ctx.parts.push({
    id: `${ctx.config.id}:${h.key}`,
    cabinetId: ctx.config.id,
    key: h.key,
    type: h.type,
    kind: "hardware",
    group: h.type === "leg" ? "base" : "hardware",
    name: h.name,
    length: sorted[0].v,
    width: sorted[1].v,
    thickness: sorted[2].v,
    cutLength: sorted[0].v,
    cutWidth: sorted[1].v,
    quantity: 1,
    // Handles carry the visible finish chosen for them; other hardware has no material slot.
    materialSlot: h.slot === "handle" ? "handle" : null,
    materialId: h.slot === "handle" ? resolveMaterial({ part: "handle" }, ctx.config, ctx.room) : null,
    finishColor: h.slot === "handle" ? resolveFinishColor(ctx.config, "handle") : null,
    hardwareSlot: h.slot,
    hardwareId: ctx.config.hardware[h.slot],
    grain: "none",
    edges: [],
    position: { x: r(h.at[0]), y: r(h.at[1]), z: r(h.at[2]) },
    size: { x: h.size[0], y: h.size[1], z: h.size[2] },
    orientation: { plane, lengthAxis: sorted[0].a },
    sectionIndex: h.section ?? null,
    housedIn: [],
    notes: h.notes ?? [],
  });
}

/** Hinges per door by door height (first rule whose `maxDoorHeight` is not exceeded; null = no upper limit). */
export const HINGE_RULES: readonly { maxDoorHeight: number | null; count: number }[] = [
  { maxDoorHeight: 900, count: 2 },
  { maxDoorHeight: 1600, count: 3 },
  { maxDoorHeight: 2000, count: 4 },
  { maxDoorHeight: null, count: 5 },
];

function hingeCount(doorHeight: number) {
  return HINGE_RULES.find((rule) => rule.maxDoorHeight === null || doorHeight <= rule.maxDoorHeight)!.count;
}

function buildCarcass(ctx: Ctx, L: Layout) {
  const { config, profile } = ctx;
  const { width: W, depth: D } = config;
  const { t, bt } = L;
  const front: EdgePosition[] = config.edgeBanding.carcass === "front" ? ["front"] : [];
  const grooved = profile.back.mode === "grooved";
  const g = profile.back.grooveDepth;
  const grooveNote = grooved ? [`Groove ${g} mm deep for the ${bt} mm back, ${profile.back.setback} mm from the rear edge.`] : [];
  const depth = D - L.carcassZ0;

  for (const [key, type, x, name] of [
    ["side-left", "side_left", 0, "Left side"],
    ["side-right", "side_right", W - t, "Right side"],
  ] as const) {
    addPanel(ctx, {
      key,
      type,
      group: "carcass",
      name,
      plane: "YZ",
      lengthAxis: "y",
      at: [x, L.sideY0, L.carcassZ0],
      length: L.sideY1 - L.sideY0,
      width: depth,
      thickness: t,
      slot: "side",
      banded: front,
      notes: grooveNote,
    });
  }

  const bottomFull = profile.bottomJoint === "under-sides";
  addPanel(ctx, {
    key: "bottom",
    type: "bottom",
    group: "carcass",
    name: "Bottom",
    plane: "XZ",
    lengthAxis: "x",
    at: [bottomFull ? 0 : t, L.baseH, L.carcassZ0],
    length: bottomFull ? W : W - 2 * t,
    width: depth,
    thickness: t,
    slot: "body",
    banded: bottomFull && front.length ? ["front", "left", "right"] : front,
    notes: grooveNote,
  });

  if (L.rails) {
    const railDepth = profile.sinkRailDepth;
    addPanel(ctx, { key: "rail-front", type: "rail_front", group: "carcass", name: "Front rail", plane: "XZ", lengthAxis: "x", at: [t, L.topY - t, D - railDepth], length: W - 2 * t, width: railDepth, thickness: t, slot: "body", banded: front });
    addPanel(ctx, { key: "rail-back", type: "rail_back", group: "carcass", name: "Rear rail", plane: "XZ", lengthAxis: "x", at: [t, L.topY - t, L.interiorZ0], length: W - 2 * t, width: railDepth, thickness: t, slot: "body" });
  } else {
    const topFull = profile.topJoint === "over-sides";
    addPanel(ctx, {
      key: "top",
      type: "top",
      group: "carcass",
      name: "Top",
      plane: "XZ",
      lengthAxis: "x",
      at: [topFull ? 0 : t, L.topY - t, L.carcassZ0],
      length: topFull ? W : W - 2 * t,
      width: depth,
      thickness: t,
      slot: "body",
      banded: topFull && front.length ? ["front", "left", "right"] : front,
      notes: grooveNote,
    });
  }

  if (grooved) {
    const y1 = L.rails ? L.topY : L.topY - t + g;
    addPanel(ctx, {
      key: "back",
      type: "back",
      group: "back",
      name: "Back panel",
      plane: "XY",
      lengthAxis: "y",
      at: [t - g, L.baseH + t - g, L.backZ0],
      length: y1 - (L.baseH + t - g),
      width: W - 2 * t + 2 * g,
      thickness: bt,
      slot: "back",
      grain: "none",
      housedIn: ["side-left", "side-right", "bottom", ...(L.rails ? [] : ["top"])],
      notes: [`Fits into ${g} mm grooves.`],
    });
  } else {
    addPanel(ctx, {
      key: "back",
      type: "back",
      group: "back",
      name: "Back panel",
      plane: "XY",
      lengthAxis: "y",
      at: [0, L.baseH, 0],
      length: L.carcassH,
      width: W,
      thickness: bt,
      slot: "back",
      grain: "none",
      notes: ["Fixed onto the rear edges of the carcass."],
    });
  }
}

function buildInterior(ctx: Ctx, L: Layout) {
  const { config, profile } = ctx;
  const { t } = L;
  const front: EdgePosition[] = config.edgeBanding.carcass === "front" ? ["front"] : [];
  const shelfFront: EdgePosition[] = config.edgeBanding.shelves === "front" ? ["front"] : [];

  L.sections.forEach((s, i) => {
    const sec = config.sections[i];
    if (i < L.sections.length - 1) {
      addPanel(ctx, {
        key: `divider-${i}`,
        type: "divider",
        group: "interior",
        name: `Fixed divider ${i + 1}`,
        plane: "XZ",
        lengthAxis: "x",
        at: [t, s.y1, L.interiorZ0],
        length: L.innerW,
        width: L.interiorZ1 - L.interiorZ0,
        thickness: t,
        slot: "body",
        banded: front,
        notes: ["Fixed (connectors not defined)."],
      });
    }

    s.columns.slice(0, -1).forEach((c, p) =>
      addPanel(ctx, {
        key: `partition-${i}-${p}`,
        type: "partition",
        group: "interior",
        name: `Partition ${p + 1} (section ${i + 1})`,
        plane: "YZ",
        lengthAxis: "y",
        at: [c.x1, s.y0, L.interiorZ0],
        length: s.height,
        width: L.interiorZ1 - L.interiorZ0,
        thickness: t,
        slot: "body",
        banded: front,
        section: i,
      }),
    );

    if (sec.shelfCount > 0) {
      ctx.issues.push(...validateShelfSpacing(s.height, sec.shelfCount, t, profile.shelf.minSpacing, `sections.${i}.shelfCount`));
      const spacing = (s.height - sec.shelfCount * t) / (sec.shelfCount + 1);
      const clr = profile.shelf.sideClearance;
      s.columns.forEach((c, ci) => {
        for (let k = 0; k < sec.shelfCount; k++) {
          addPanel(ctx, {
            key: `shelf-${i}-${ci}-${k}`,
            type: "shelf",
            group: "interior",
            name: `Shelf ${k + 1}${s.columns.length > 1 ? `, column ${ci + 1}` : ""} (section ${i + 1})`,
            plane: "XZ",
            lengthAxis: "x",
            at: [c.x0 + clr, s.y0 + spacing * (k + 1) + t * k, L.interiorZ0],
            length: c.width - 2 * clr,
            width: L.interiorZ1 - profile.shelf.frontSetback - L.interiorZ0,
            thickness: t,
            slot: "shelf",
            banded: shelfFront,
            section: i,
            notes: ["Adjustable on shelf pins (pin-hole rows not defined)."],
          });
        }
      });
    }
  });
}

function frontName(f: FrontRect, sectionsWithFronts: number) {
  const where = sectionsWithFronts > 1 ? ` (section ${f.section + 1})` : "";
  switch (f.kind) {
    case "door":
      return `Door ${f.index + 1}${where}`;
    case "flap":
      return `Lift-up flap ${f.index + 1}${where}`;
    case "drawer":
      return `Drawer front ${f.index + 1}${where}`;
    case "blind":
      return `Blind panel${where}`;
  }
}

function buildFronts(ctx: Ctx, L: Layout, def: CabinetDefinition, fronts: FrontRect[]) {
  const { config, profile } = ctx;
  const banded = config.edgeBanding.fronts === "all" ? ALL_EDGES : [];
  const sectionsWithFronts = new Set(fronts.map((f) => f.section)).size;

  for (const f of fronts) {
    const w = r(f.x1 - f.x0);
    const h = r(f.y1 - f.y0);
    const sec = config.sections[f.section];
    const key = `${f.kind}-${f.section}-${f.index}`;
    const name = frontName(f, sectionsWithFronts);
    if (f.kind !== "blind") ctx.issues.push(...validateFrontSize(f.kind === "door" ? "door" : f.kind === "flap" ? "flap" : "drawer front", w, h, profile, `sections.${f.section}`));

    const notes: string[] = [];
    if (f.kind === "door") {
      const hingeSide = sec.doorCount === 2 ? (f.index === 0 ? "left" : "right") : config.blindCorner ? (config.blindCorner.side === "left" ? "right" : "left") : sec.hingeSide;
      notes.push(`${hingeCount(h)} hinges on the ${hingeSide} (cup bores not defined).`);
      if (sec.appliance === "fridge") notes.push("Decor door for an integrated fridge (door-on-door fixings not defined).");
    }
    if (f.kind === "flap") notes.push("Lift mechanism fixing not defined.");
    if (f.kind === "blind") notes.push("Fixed blind panel; covered by the adjoining cabinet run.");

    addPanel(ctx, {
      key,
      type: f.kind === "door" ? "door" : f.kind === "flap" ? "flap" : f.kind === "drawer" ? "drawer_front" : "blind_panel",
      group: "fronts",
      name,
      plane: "XY",
      // Doors and blind panels: vertical grain; drawer fronts and flaps: horizontal grain.
      lengthAxis: f.kind === "door" || f.kind === "blind" ? "y" : "x",
      at: [f.x0, f.y0, L.frontZ0],
      length: f.kind === "door" || f.kind === "blind" ? h : w,
      width: f.kind === "door" || f.kind === "blind" ? w : h,
      thickness: L.ft,
      slot: f.kind === "door" || f.kind === "flap" ? "door" : f.kind === "drawer" ? "drawerFront" : "front",
      banded,
      section: f.section,
      notes,
    });

    if (f.kind !== "blind") addHandle(ctx, L, def, f, key, name);
  }
}

function addHandle(ctx: Ctx, L: Layout, def: CabinetDefinition, f: FrontRect, frontKey: string, label: string, onRight?: boolean) {
  const { config } = ctx;
  const { type, auto } = config.handle;
  if (type === "none" || type === "edge-profile") return;
  const frontWidth = f.x1 - f.x0;
  const length = auto ? handleLengthFor(frontWidth) : config.handle.length;
  // Wide horizontal fronts carry two handles, a quarter in from each side.
  const count = auto && f.kind !== "door" ? handlesPerFront(frontWidth) : 1;
  const sec = config.sections[f.section];
  const inset = HANDLE.edgeInset;
  const z = L.frontZ1;
  const vertical = f.kind === "door";

  // Anchor point (handle centre on the front face).
  let cx: number;
  let cy: number;
  if (vertical) {
    const handleOnRight = onRight ?? (sec.doorCount === 2 ? f.index === 0 : (config.blindCorner ? config.blindCorner.side === "right" : sec.hingeSide === "left"));
    cx = handleOnRight ? f.x1 - inset : f.x0 + inset;
    const half = type === "bar" ? length / 2 : HANDLE.knob / 2;
    const lo = f.y0 + inset + half;
    const hi = f.y1 - inset - half;
    cy = def.category === "base" ? hi : def.category === "wall" ? lo : Math.min(Math.max(1050, lo), hi);
  } else {
    cx = (f.x0 + f.x1) / 2;
    cy = f.kind === "flap" ? f.y0 + inset : f.y1 - f.y0 > 300 ? f.y1 - inset : (f.y0 + f.y1) / 2;
  }

  const span = vertical ? f.y1 - f.y0 : f.x1 - f.x0;
  if (type === "bar" && length + 2 * inset > span) {
    ctx.issues.push({ path: "handle.length", code: "handle_too_long", message: `A ${length} mm handle does not fit on ${label.toLowerCase()} (${r(span)} mm).` });
    return;
  }
  const size: [number, number, number] =
    type === "bar"
      ? vertical
        ? [HANDLE.barSection, length, HANDLE.barProjection]
        : [length, HANDLE.barSection, HANDLE.barProjection]
      : [HANDLE.knob, HANDLE.knob, HANDLE.knobProjection];
  const centres = count === 2 ? [f.x0 + frontWidth / 4, f.x1 - frontWidth / 4] : [cx];
  centres.forEach((x, i) =>
    addHardware(ctx, {
      key: i === 0 ? `handle-${frontKey}` : `handle-${frontKey}-${i + 1}`,
      type: "handle",
      name: `Handle, ${label.toLowerCase()}`,
      at: [x - size[0] / 2, cy - size[1] / 2, z],
      size,
      slot: "handle",
      section: f.section,
      notes: ["Drilling positions not defined."],
    }),
  );
}

function buildDrawerBoxes(ctx: Ctx, L: Layout, fronts: FrontRect[]) {
  const { config, profile } = ctx;
  const d = profile.drawer;
  const { t } = L;
  const sT = d.sideThickness;
  const gap = profile.fronts.gap;
  const usable = L.interiorZ1 - L.interiorZ0 - d.rearClearance;
  const runner = Math.max(0, ...d.runnerLengths.filter((len) => len <= usable));

  for (const s of L.sections) {
    const sec = config.sections[s.index];
    if (sec.front !== "drawers") continue;
    if (!runner) {
      ctx.issues.push({ path: "depth", code: "runner_does_not_fit", message: `No runner length fits the usable depth of ${r(usable)} mm.` });
      return;
    }
    const drawerFronts = fronts.filter((f) => f.kind === "drawer" && f.section === s.index);
    const bx0 = t + d.runnerSideClearance;
    const bx1 = config.width - t - d.runnerSideClearance;
    const zFront = L.interiorZ1;
    const zBack = zFront - runner;
    const g = d.bottomGrooveDepth;

    drawerFronts.forEach((f, i) => {
      const last = i === drawerFronts.length - 1;
      const slotY0 = i === 0 ? s.y0 : Math.max(s.y0, f.y0 - gap / 2);
      const slotY1 = last ? s.y1 : Math.min(s.y1, f.y1 + gap / 2);
      const boxY0 = slotY0 + d.bottomClearance;
      const boxH = Math.floor(Math.min(d.maxBoxHeight, slotY1 - d.topClearance - boxY0));
      const path = `sections.${s.index}.drawerCount`;
      if (boxH < d.minBoxHeight) {
        ctx.issues.push({ path, code: "drawer_box_too_low", message: `Drawer ${i + 1} leaves room for a ${Math.max(boxH, 0)} mm box; the minimum is ${d.minBoxHeight} mm.` });
        return;
      }
      if (bx1 - bx0 - 2 * sT < profile.minColumnWidth) {
        ctx.issues.push({ path: "width", code: "drawer_too_narrow", message: "The cabinet is too narrow for a drawer box." });
        return;
      }
      const k = `${s.index}-${i}`;
      const label = drawerFronts.length > 1 ? ` (drawer ${i + 1})` : "";
      const runnerNote = `Runner length ${runner} mm.`;
      for (const [side, x] of [
        ["left", bx0],
        ["right", bx1 - sT],
      ] as const) {
        addPanel(ctx, { key: `drawer-side-${side}-${k}`, type: "drawer_side", group: "drawers", name: `Drawer side ${side}${label}`, plane: "YZ", lengthAxis: "z", at: [x, boxY0, zBack], length: runner, width: boxH, thickness: sT, slot: "drawerBox", banded: config.edgeBanding.carcass === "front" ? ["top"] : [], section: s.index, notes: side === "left" ? [runnerNote] : [] });
      }
      const innerW = bx1 - bx0 - 2 * sT;
      addPanel(ctx, { key: `drawer-box-front-${k}`, type: "drawer_box_front", group: "drawers", name: `Drawer box front${label}`, plane: "XY", lengthAxis: "x", at: [bx0 + sT, boxY0, zFront - sT], length: innerW, width: boxH, thickness: sT, slot: "drawerBox", section: s.index });
      addPanel(ctx, { key: `drawer-box-back-${k}`, type: "drawer_box_back", group: "drawers", name: `Drawer box back${label}`, plane: "XY", lengthAxis: "x", at: [bx0 + sT, boxY0, zBack], length: innerW, width: boxH, thickness: sT, slot: "drawerBox", section: s.index });
      addPanel(ctx, {
        key: `drawer-bottom-${k}`,
        type: "drawer_bottom",
        group: "drawers",
        name: `Drawer bottom${label}`,
        plane: "XZ",
        lengthAxis: "x",
        at: [bx0 + sT - g, boxY0 + d.bottomRecess, zBack + sT - g],
        length: innerW + 2 * g,
        width: runner - 2 * sT + 2 * g,
        thickness: d.bottomThickness,
        slot: "drawerBottom",
        grain: "none",
        section: s.index,
        housedIn: [`drawer-side-left-${k}`, `drawer-side-right-${k}`, `drawer-box-front-${k}`, `drawer-box-back-${k}`],
        notes: [`Fits into ${g} mm grooves.`],
      });
    });
  }
}

function buildBase(ctx: Ctx, L: Layout) {
  const { config, profile } = ctx;
  if (config.base.type === "none") return;
  const { setback, legSize, legInset } = profile.plinth;
  const frontZ = config.depth - setback;
  if (config.base.type === "plinth") {
    addPanel(ctx, {
      key: "plinth",
      type: "plinth",
      group: "base",
      name: "Plinth",
      plane: "XY",
      lengthAxis: "x",
      at: [0, 0, frontZ - L.t],
      length: config.width,
      width: L.baseH,
      thickness: L.t,
      slot: "body",
      notes: ["Plinth fixing (clips or legs) not defined."],
    });
    return;
  }
  const xs = [legInset, config.width - legInset - legSize];
  const zs = [L.carcassZ0 + legInset, frontZ - legSize];
  zs.forEach((z, zi) =>
    xs.forEach((x, xi) =>
      addHardware(ctx, { key: `leg-${zi}-${xi}`, type: "leg", name: `Leg ${zi === 0 ? "rear" : "front"} ${xi === 0 ? "left" : "right"}`, at: [x, 0, z], size: [legSize, L.baseH, legSize], slot: "legs" }),
    ),
  );
}

function buildLCorner(ctx: Ctx, L: Layout, def: CabinetDefinition) {
  const { config, profile } = ctx;
  for (const panel of lCornerPanels(config, profile, L)) addPanel(ctx, panel);
  const leaf = foldingLeaf(config, profile, L);
  ctx.issues.push(
    ...validateShelfSpacing(L.sections[0].height, config.sections[0].shelfCount, L.t, profile.shelf.minSpacing, "sections.0.shelfCount"),
    ...validateFrontSize("door", r(leaf.x1 - leaf.x0), r(leaf.y1 - leaf.y0), profile, "sections.0"),
  );
  addHandle(ctx, L, def, leaf, "door-fold", "Folding leaf", config.blindCorner?.side !== "right");
  if (config.base.type === "plinth" || config.base.type === "none") return;
  const { legSize } = profile.plinth;
  lCornerLegs(config, profile).forEach(({ x, z }, i) => addHardware(ctx, { key: `leg-${i}`, type: "leg", name: `Leg ${i + 1}`, at: [x, 0, z], size: [legSize, L.baseH, legSize], slot: "legs" }));
}

/**
 * Generates every component of a cabinet from its configuration. Returns structured errors instead of geometry when
 * the configuration, a derived dimension or a generated part is invalid.
 */
/** `room`: the room's default materials (rooms.material_defaults), the third level of resolveMaterial. */
export function generateCabinet(input: unknown, options: { room?: RoomMaterialDefaults | null } = {}): CabinetResult {
  const parsed = parseConfig(input);
  if (!parsed.ok) return parsed;
  const { config, def, profile } = parsed;

  const ruleIssues = validateRules(config, def, profile);
  if (ruleIssues.length) return { ok: false, errors: ruleIssues };

  const issues: CabinetIssue[] = [];
  if (isFloatingShelf(config)) {
    const ctx: Ctx = { config, profile, parts: [], issues, room: options.room ?? null };
    for (const panel of floatingShelfPanels(config)) addPanel(ctx, panel);
    issues.push(...validatePartDimensions(ctx.parts));
    if (issues.length) return { ok: false, errors: issues };
    return { ok: true, cabinet: { id: config.id, engineVersion: ENGINE_VERSION, config, category: def.category, profileId: profile.id, dimensions: floatingShelfDimensions(config), parts: ctx.parts, notes: [MANUFACTURING_DISCLAIMER] } };
  }
  const layout = computeLayout(def.filler ? fillerFrame(config) : config, profile, def, issues);
  if (!layout) return { ok: false, errors: issues };

  const ctx: Ctx = { config, profile, parts: [], issues, room: options.room ?? null };
  if (def.filler) {
    for (const panel of fillerPanels(config, def.category, profile, layout)) addPanel(ctx, panel);
    if (config.filler?.kind === "dishwasher") addHandle(ctx, layout, def, dishwasherFront(config, profile, layout), "dishwasher-front", "Dishwasher front");
    issues.push(...validatePartDimensions(ctx.parts));
    if (issues.length) return { ok: false, errors: issues };
    return {
      ok: true,
      cabinet: { id: config.id, engineVersion: ENGINE_VERSION, config, category: def.category, profileId: profile.id, dimensions: layoutDimensions(config, layout), parts: ctx.parts, notes: [MANUFACTURING_DISCLAIMER] },
    };
  }
  if (isLCorner(config)) buildLCorner(ctx, layout, def);
  else {
    const fronts = computeFronts(config, profile, layout);
    buildCarcass(ctx, layout);
    buildInterior(ctx, layout);
    buildFronts(ctx, layout, def, fronts);
    buildDrawerBoxes(ctx, layout, fronts);
    buildBase(ctx, layout);
  }

  issues.push(...validatePartDimensions(ctx.parts));
  if (!issues.length) issues.push(...validateCollisions(ctx.parts));
  if (issues.length) return { ok: false, errors: issues };

  const notes = [MANUFACTURING_DISCLAIMER];
  if (def.note) notes.push(def.note);
  if (config.handle.type === "edge-profile") notes.push("Handleless edge profile: profile machining is not defined.");

  return {
    ok: true,
    cabinet: {
      id: config.id,
      engineVersion: ENGINE_VERSION,
      config,
      category: def.category,
      profileId: profile.id,
      dimensions: layoutDimensions(config, layout),
      parts: ctx.parts,
      notes,
    },
  };
}
