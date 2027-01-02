import type { PanelSpec } from "./build";
import { computeFronts, type FrontRect, type Layout } from "./layout";
import type { ConstructionProfile } from "./profiles";
import type { CabinetCategory, CabinetConfig, EdgePosition } from "./types";

/*
 * Filler strips ("mbushës"). A filler carries the height, base and fronts settings of the cabinet next to it, so the
 * same layout rules that size that cabinet's doors give the height of the strip. It has no carcass: a front board and
 * the batten behind it, screwed to the side of the cabinet. End panels and dishwasher fronts are made the same way, as
 * one board without a batten.
 */

/** Any width a carcass can have: only the vertical results of the layout are used. */
const FRAME_WIDTH_MM = 600;

export const SCRIBE_NOTE = "Prite sipas murit";

export const fillerFrame = (config: CabinetConfig): CabinetConfig => ({ ...config, width: FRAME_WIDTH_MM });

/** The dishwasher's front: as wide and as high as a door of the cabinets beside it. */
export function dishwasherFront(config: CabinetConfig, profile: ConstructionProfile, layout: Layout): FrontRect {
  const fronts = computeFronts(config, profile, layout);
  // One handle at the top, like a drawer: the door opens downwards.
  return { kind: "drawer", section: 0, index: 0, x0: Math.min(...fronts.map((f) => f.x0)), x1: Math.max(...fronts.map((f) => f.x1)), y0: Math.min(...fronts.map((f) => f.y0)), y1: Math.max(...fronts.map((f) => f.y1)) };
}

/** From the floor (or the lower edge of an upper cabinet) to the top, and over the edge of the fronts. */
function endPanel(config: CabinetConfig, category: CabinetCategory, layout: Layout): PanelSpec {
  const banded: EdgePosition[] = category === "base" ? ["front"] : category === "tall" ? ["front", "top"] : ["front", "top", "bottom"];
  return {
    key: "end-panel",
    type: "end_panel",
    group: "fronts",
    name: "End panel",
    plane: "YZ",
    lengthAxis: "y",
    at: [0, 0, 0],
    length: config.height,
    width: Math.max(config.depth, layout.frontZ1),
    thickness: config.width,
    slot: "front",
    banded: config.edgeBanding.fronts === "all" ? banded : [],
  };
}

export function fillerPanels(config: CabinetConfig, category: CabinetCategory, profile: ConstructionProfile, layout: Layout): PanelSpec[] {
  const { side, kind, scribe, battenWidth } = config.filler!;
  if (kind === "end") return [endPanel(config, category, layout)];
  if (kind === "dishwasher") {
    const { x0, x1, y0, y1 } = dishwasherFront(config, profile, layout);
    return [
      {
        key: "dishwasher-front",
        type: "dishwasher_front",
        group: "fronts",
        name: "Dishwasher front",
        plane: "XY",
        lengthAxis: "y",
        at: [x0, y0, layout.frontZ0],
        length: y1 - y0,
        width: x1 - x0,
        thickness: layout.ft,
        slot: "front",
        banded: config.edgeBanding.fronts === "all" ? ["top", "bottom", "left", "right"] : [],
      },
    ];
  }
  const fronts = computeFronts(fillerFrame(config), profile, layout);
  const y0 = Math.min(...fronts.map((f) => f.y0));
  const length = Math.max(...fronts.map((f) => f.y1)) - y0;
  // The edge at the wall is cut on site and stays raw; at a corner and between cabinets there is no wall edge.
  const wall = kind === "wall" && side !== "between" ? side : null;
  const banded: EdgePosition[] = ["top", "bottom", ...(["left", "right"] as const).filter((s) => s !== wall)];
  const allowance = wall ? scribe : 0;
  return [
    {
      key: "filler",
      type: "filler",
      group: "fronts",
      name: "Filler",
      plane: "XY",
      lengthAxis: "y",
      at: [0, y0, layout.frontZ0],
      length,
      width: config.width,
      scribe: allowance,
      thickness: layout.ft,
      slot: "front",
      banded: config.edgeBanding.fronts === "all" ? banded : [],
      notes: allowance > 0 ? [SCRIBE_NOTE] : [],
    },
    {
      key: "filler-batten",
      type: "filler_batten",
      group: "carcass",
      name: "Filler batten",
      plane: "YZ",
      lengthAxis: "y",
      // Against the cabinet: on the side away from the wall.
      at: [side === "left" ? Math.max(0, config.width - layout.t) : 0, y0, layout.frontZ0 - battenWidth],
      length,
      width: battenWidth,
      thickness: layout.t,
      slot: "body",
    },
  ];
}
