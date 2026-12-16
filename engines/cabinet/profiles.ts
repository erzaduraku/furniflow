import { z } from "zod";

/*
 * Construction profiles: how a workshop builds a carcass. Every construction allowance used by the engine lives here,
 * so a workshop with different methods gets a new profile instead of changes to the calculations.
 * All values in millimeters.
 */

export const constructionProfileSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  /** between-sides: the top fits between the sides; over-sides: the top covers the sides (full width). */
  topJoint: z.enum(["between-sides", "over-sides"]),
  /** between-sides: the bottom fits between the sides; under-sides: the sides stand on the bottom (full width). */
  bottomJoint: z.enum(["between-sides", "under-sides"]),
  back: z.object({
    /** overlay: back fixed onto the rear edges (full carcass size); grooved: back let into grooves in sides/top/bottom. */
    mode: z.enum(["overlay", "grooved"]),
    grooveDepth: z.number().min(0).max(20),
    /** Grooved backs: distance from the rear edge of the sides to the rear face of the back panel. */
    setback: z.number().min(0).max(50),
  }),
  fronts: z.object({
    /** Reveal at the outer edges of the front area (overlay) or around the opening (inset). */
    edgeGap: z.number().min(0).max(10),
    /** Gap between neighbouring fronts. */
    gap: z.number().min(0).max(10),
    minWidth: z.number().positive(),
    minHeight: z.number().positive(),
    /** Widest single door leaf the workshop accepts (hinge load). */
    maxDoorWidth: z.number().positive(),
  }),
  shelf: z.object({
    /** Distance from the front edge of the carcass (or the inset front) back to the shelf front edge. */
    frontSetback: z.number().min(0).max(100),
    /** Clearance per side between an adjustable shelf and the side/partition. */
    sideClearance: z.number().min(0).max(5),
    /** Minimum clear height between shelves (and between a shelf and the panel above/below). */
    minSpacing: z.number().positive(),
  }),
  drawer: z.object({
    /** Clearance per side between the carcass side and the drawer box (runner space). */
    runnerSideClearance: z.number().min(0).max(50),
    /** Space kept free behind the runner. */
    rearClearance: z.number().min(0).max(100),
    /** Available runner (and drawer box) lengths. */
    runnerLengths: z.array(z.number().positive()).min(1),
    /** Clearance below and above the box inside its slot. */
    bottomClearance: z.number().min(0).max(50),
    topClearance: z.number().min(0).max(80),
    minBoxHeight: z.number().positive(),
    maxBoxHeight: z.number().positive(),
    sideThickness: z.number().positive(),
    bottomThickness: z.number().positive(),
    bottomGrooveDepth: z.number().min(0).max(15),
    /** Height of the drawer bottom's underside above the underside of the box. */
    bottomRecess: z.number().min(0).max(30),
  }),
  /** Sink cabinets: depth of the front and rear rails that replace the top panel. */
  sinkRailDepth: z.number().positive(),
  plinth: z.object({ setback: z.number().min(0).max(150), legSize: z.number().positive(), legInset: z.number().min(0) }),
  /** Minimum clear width of a column between sides/partitions. */
  minColumnWidth: z.number().positive(),
  /** Minimum clear height of a section between fixed panels. */
  minSectionHeight: z.number().positive(),
  /** When true, cut sizes are reduced by the edge banding thickness on banded edges. */
  subtractBandingFromCutSize: z.boolean(),
});

export type ConstructionProfile = z.infer<typeof constructionProfileSchema>;

const STANDARD: ConstructionProfile = {
  id: "standard-grooved",
  name: "Standard (top/bottom between sides, grooved back)",
  topJoint: "between-sides",
  bottomJoint: "between-sides",
  back: { mode: "grooved", grooveDepth: 8, setback: 16 },
  fronts: { edgeGap: 1.5, gap: 3, minWidth: 100, minHeight: 80, maxDoorWidth: 600 },
  shelf: { frontSetback: 20, sideClearance: 1, minSpacing: 80 },
  drawer: {
    runnerSideClearance: 13,
    rearClearance: 10,
    runnerLengths: [270, 300, 350, 400, 450, 500, 550, 600],
    bottomClearance: 12,
    topClearance: 25,
    minBoxHeight: 60,
    maxBoxHeight: 250,
    sideThickness: 16,
    bottomThickness: 8,
    bottomGrooveDepth: 6,
    bottomRecess: 10,
  },
  sinkRailDepth: 100,
  plinth: { setback: 50, legSize: 40, legInset: 40 },
  minColumnWidth: 100,
  minSectionHeight: 100,
  subtractBandingFromCutSize: true,
};

const OVERLAY_BACK: ConstructionProfile = {
  ...STANDARD,
  id: "overlay-back",
  name: "Top over sides, sides on bottom, back fixed on the rear",
  topJoint: "over-sides",
  bottomJoint: "under-sides",
  back: { mode: "overlay", grooveDepth: 0, setback: 0 },
  subtractBandingFromCutSize: false,
};

export const CONSTRUCTION_PROFILES: Record<string, ConstructionProfile> = {
  [STANDARD.id]: STANDARD,
  [OVERLAY_BACK.id]: OVERLAY_BACK,
};

export const DEFAULT_PROFILE_ID = STANDARD.id;

export function getProfile(id: string): ConstructionProfile | null {
  return CONSTRUCTION_PROFILES[id] ?? null;
}
