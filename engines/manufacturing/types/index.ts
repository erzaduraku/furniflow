import type { PriceItem } from "@/lib/hardware/price-item";
import type { ChoiceRules } from "@/lib/hardware/rules";
import type { CabinetConfig, EdgeName, EdgePosition, HardwareSlot, MaterialSlot, PartType, RoomMaterialDefaults } from "@/engines/cabinet";

/*
 * Manufacturing engine types. All lengths in millimeters (integers or 0.5 mm steps as produced by the cabinet engine),
 * areas in m², lengths of linear goods in m. No React, no database: callers pass plain data in and store plain data out.
 */

// ---------------------------------------------------------------------------- catalog

export type BoardCategory = "melamine" | "mdf" | "hdf" | "plywood" | "solid_wood" | "worktop";
export type MaterialCategory = BoardCategory | "edge_banding" | "other";

export type ManufacturingMaterial = {
  id: string;
  name: string;
  productCode: string | null;
  category: MaterialCategory;
  /** Board / worktop thickness, or edge banding thickness. Null = unknown (blocks production). */
  thicknessMm: number | null;
  /** Stock sheet size; `length` runs along the grain. Null = unknown (no cutting layout). */
  sheet: { length: number; width: number } | null;
  /** True when the decor/structure has a direction: grain-constrained parts are never rotated on the sheet. */
  hasGrain: boolean;
  /** Extra quantity in percent added to the net requirement (null = none configured). */
  wastePct: number | null;
  /** "preview" = appearance-only finish without manufacturing data. */
  source: "database" | "preview";
};

export type HardwareCategory =
  | "hinge"
  | "runner"
  | "handle"
  | "legs"
  | "lift"
  | "pullout"
  | "connector"
  | "screw"
  | "shelf_support"
  | "other";

/** "m" only comes from supplier list articles sold by length (gola profile). */
export type HardwareUnit = "pcs" | "pair" | "set" | "m";

export type ManufacturingHardware = {
  id: string;
  name: string;
  productCode: string | null;
  category: HardwareCategory;
  unit: HardwareUnit;
};

export type ManufacturingCatalog = { materials: ManufacturingMaterial[]; hardware: ManufacturingHardware[] };

// ---------------------------------------------------------------------------- settings and rules

export type CuttingSettings = {
  /** Saw blade width removed between two parts. */
  kerfMm: number;
  /** Trim removed along every sheet edge before parts are placed. */
  trimMm: number;
};

export type HardwareRules = {
  /** Handle length, two-handle and leg rules used with a supplier price list (defaults when missing). */
  choice?: ChoiceRules;
  /** Hinges per door by door height (defaults to the cabinet engine's table). */
  hinges: readonly { maxDoorHeight: number | null; count: number }[];
  /** Runner pairs per drawer box. */
  runnerPairsPerDrawer: number;
  /** Lift mechanism sets per flap. */
  liftSetsPerFlap: number;
  /** Pull-out sets per cabinet of these types. */
  pulloutCabinetTypes: readonly string[];
  /** Shelf supports per adjustable shelf (null = rule not configured: not counted, reported). */
  shelfSupports: { hardwareId: string; perShelf: number } | null;
  /** Fixed extra items per cabinet (connectors, screws, …). Empty = not configured: reported, never invented. */
  perCabinet: readonly { hardwareId: string; quantity: number; categories?: readonly string[] }[];
  /** Screws that hold one filler and its batten (default: 4, no product). */
  fillerScrews?: { hardwareId?: string; quantity: number };
};

export type ManufacturingSettings = {
  cutting: CuttingSettings;
  /** Extra banding length added per banded edge (trimming allowance). */
  edgeBandingAllowanceMm: number;
  hardware: HardwareRules;
};

// ---------------------------------------------------------------------------- input

export type CabinetSource = {
  instanceId: string;
  name: string;
  /** Stored configuration (validated by the cabinet engine, never trusted). */
  config: unknown;
  engineVersion: number;
  /** Defaults of the cabinet's room; only set when the room has some (keeps older input hashes unchanged). */
  roomMaterials?: RoomMaterialDefaults;
};

export type CountertopSource = {
  id: string;
  name: string;
  lengthMm: number;
  depthMm: number;
  thicknessMm: number;
  overhang: { front: number; back: number; left: number; right: number };
  materialId: string | null;
  /** Defaults of the countertop's room; only set when the room has some. */
  roomMaterials?: RoomMaterialDefaults;
};

export type ManufacturingInput = {
  project: { id: string; name: string; code: string | null; version: number | null };
  cabinets: CabinetSource[];
  countertops: CountertopSource[];
  /** Articles of the active supplier list; when present, handles, runners, hinges and legs are chosen from it. */
  priceList?: PriceItem[];
  catalog: ManufacturingCatalog;
  settings: ManufacturingSettings;
};

// ---------------------------------------------------------------------------- validation

export type IssueSeverity = "error" | "warning" | "info";

export type ManufacturingIssue = {
  severity: IssueSeverity;
  code: string;
  message: string;
  instanceId?: string;
  partId?: string;
  materialId?: string;
  /** Kind of hardware a `hardware_missing` issue asks for. */
  hardwareCategory?: string;
};

// ---------------------------------------------------------------------------- parts

export type BandedEdge = { edge: EdgeName; position: EdgePosition; materialId: string | null; thicknessMm: number; lengthMm: number };

/** One manufactured part (quantity 1), traceable to its cabinet instance and engine part. */
export type ManufacturingPart = {
  /** Engine part id (`<instanceId>:<key>`) or `<countertopId>:countertop`. */
  id: string;
  instanceId: string;
  instanceName: string;
  source: "cabinet" | "countertop";
  type: PartType | "countertop";
  name: string;
  materialSlot: MaterialSlot | "worktop";
  materialId: string | null;
  /** Finished size (incl. banding) and cut size (what the saw cuts). Length runs along the grain. */
  length: number;
  width: number;
  cutLength: number;
  cutWidth: number;
  thickness: number;
  grain: "length" | "none";
  edges: BandedEdge[];
  notes: string[];
};

export type CuttingListRow = {
  /** First part id of the group: stable for the same configuration. */
  id: string;
  projectId: string;
  instanceId: string;
  cabinetName: string;
  componentName: string;
  partType: ManufacturingPart["type"];
  materialId: string | null;
  materialName: string | null;
  cutLength: number;
  cutWidth: number;
  length: number;
  width: number;
  thickness: number;
  quantity: number;
  grain: "length" | "none";
  /** True when the part may be turned 90° on the sheet. */
  canRotate: boolean;
  edges: BandedEdge[];
  partIds: string[];
  notes: string[];
};

// ---------------------------------------------------------------------------- BOM

export type BomUnit = "sheet" | "m2" | "m" | HardwareUnit;

export type BomSource = { instanceId: string; instanceName: string; quantity: number; partIds: string[] };

export type BomItem = {
  key: string;
  kind: "board" | "edge_banding" | "hardware";
  itemId: string | null;
  name: string;
  productCode: string | null;
  category: string;
  thicknessMm: number | null;
  /** Purchase quantity: sheets (when a layout exists), m², m or pieces/pairs/sets. */
  quantity: number;
  unit: BomUnit;
  /** Net requirement: board area (m²) or banding length (m). */
  netAreaM2: number | null;
  netLengthM: number | null;
  wastePct: number | null;
  /** Net requirement plus the configured waste allowance (same unit as `netAreaM2` / `netLengthM` / quantity). */
  requiredWithWaste: number | null;
  sources: BomSource[];
};

// ---------------------------------------------------------------------------- edge banding

export type EdgeBandingLine = {
  instanceId: string;
  cabinetName: string;
  partId: string;
  componentName: string;
  edges: string;
  lengthMm: number;
};

export type EdgeBandingGroup = {
  materialId: string | null;
  materialName: string | null;
  thicknessMm: number;
  edgeCount: number;
  netLengthM: number;
  allowanceM: number;
  totalLengthM: number;
  wastePct: number | null;
  requiredWithWasteM: number;
  lines: EdgeBandingLine[];
};

// ---------------------------------------------------------------------------- hardware

export type HardwareLine = {
  key: string;
  category: HardwareCategory;
  hardwareId: string | null;
  name: string;
  productCode: string | null;
  unit: HardwareUnit;
  quantity: number;
  /** Rule that produced the count, e.g. "2 hinges per door ≤ 900 mm". */
  rule: string;
  sources: BomSource[];
};

// ---------------------------------------------------------------------------- cutting optimization

export type CutPiece = {
  /** Unique per physical piece: the part id. */
  id: string;
  label: string;
  length: number;
  width: number;
  canRotate: boolean;
};

export type Placement = {
  pieceId: string;
  label: string;
  /** Position of the piece's min corner; x along the sheet length (grain), y along the sheet width. */
  x: number;
  y: number;
  /** Extents on the sheet after rotation. */
  sizeX: number;
  sizeY: number;
  rotated: boolean;
};

export type FreeRect = { x: number; y: number; w: number; h: number };

export type BoardLayout = {
  index: number;
  sheetLength: number;
  sheetWidth: number;
  placements: Placement[];
  /** Unused rectangles left by the guillotine cuts (offcuts). */
  freeRects: FreeRect[];
  boardAreaM2: number;
  usedAreaM2: number;
  wasteAreaM2: number;
  utilizationPct: number;
};

export type CuttingPlan = {
  key: string;
  materialId: string;
  materialName: string;
  thicknessMm: number;
  sheet: { length: number; width: number };
  settings: CuttingSettings;
  boards: BoardLayout[];
  unplaced: { pieceId: string; label: string; length: number; width: number; reason: string }[];
  usedAreaM2: number;
  boardAreaM2: number;
  wasteAreaM2: number;
  utilizationPct: number;
  warnings: string[];
};

// ---------------------------------------------------------------------------- result

export type ManufacturingStatus = "blocked" | "review" | "ready";

export type ManufacturingSummary = {
  /** Fillers are not cabinets: they are counted apart, and only when there are any. */
  cabinets: number;
  fillers?: number;
  /** End panels and dishwasher fronts, counted like fillers. */
  panels?: number;
  countertops: number;
  parts: number;
  boardMaterials: number;
  sheets: number;
  netBoardAreaM2: number;
  edgeBandingM: number;
  hardwareItems: number;
  utilizationPct: number | null;
  errors: number;
  warnings: number;
  infos: number;
};

export type ManufacturingResult = {
  calculationVersion: number;
  engineVersion: number;
  inputHash: string;
  project: ManufacturingInput["project"];
  settings: ManufacturingSettings;
  status: ManufacturingStatus;
  summary: ManufacturingSummary;
  parts: ManufacturingPart[];
  cuttingList: CuttingListRow[];
  bom: BomItem[];
  edgeBanding: EdgeBandingGroup[];
  hardware: HardwareLine[];
  cuttingPlans: CuttingPlan[];
  issues: ManufacturingIssue[];
};

export type { CabinetConfig, HardwareSlot };
