import { TERMS } from "@/lib/i18n/terms";

export const QUOTATION_STATUSES = ["draft", "pending_approval", "sent", "viewed", "accepted", "rejected", "expired", "cancelled"] as const;
export type QuotationStatus = (typeof QUOTATION_STATUSES)[number];

export const QUOTATION_STATUS_LABELS: Record<QuotationStatus, string> = {
  draft: "Draft",
  pending_approval: "Në pritje të miratimit",
  sent: "E dërguar",
  viewed: "E parë",
  accepted: "E pranuar",
  rejected: "E refuzuar",
  expired: "E skaduar",
  cancelled: "E anuluar",
};

/** Allowed status changes. Mirrors `private.quotation_status_allowed` in the database. */
export const QUOTATION_TRANSITIONS: Record<QuotationStatus, readonly QuotationStatus[]> = {
  draft: ["pending_approval", "sent", "cancelled"],
  pending_approval: ["draft", "sent", "cancelled"],
  sent: ["viewed", "accepted", "rejected", "expired", "cancelled"],
  viewed: ["accepted", "rejected", "expired", "cancelled"],
  accepted: ["cancelled"],
  rejected: [],
  expired: [],
  cancelled: [],
};

export function canTransitionQuotation(from: QuotationStatus, to: QuotationStatus): boolean {
  return from === to || QUOTATION_TRANSITIONS[from].includes(to);
}

/** Statuses that need complete prices and a future validity date (leaving the draft stage). */
export const RELEASE_STATUSES: readonly QuotationStatus[] = ["pending_approval", "sent"];

/** Only drafts are edited in place; everything else is revised as a new version. */
export const isEditableQuotation = (status: QuotationStatus) => status === "draft";

/** Statuses in which a client may see a quotation that was explicitly shared. */
export const CLIENT_VISIBLE_STATUSES: readonly QuotationStatus[] = ["sent", "viewed", "accepted", "rejected", "expired"];

export const QUOTATION_CATEGORIES = [
  "boards",
  "panels",
  "edge_banding",
  "hardware",
  "handles",
  "hinges",
  "drawer_systems",
  "countertops",
  "accessories",
  "labor",
  "installation",
  "transport",
  "other",
] as const;
export type QuotationCategory = (typeof QUOTATION_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<QuotationCategory, string> = {
  boards: "Pllaka (iverica)",
  panels: "MDF dhe panele",
  edge_banding: TERMS.edgeBanding,
  hardware: TERMS.hardware,
  handles: TERMS.handles,
  hinges: TERMS.hinges,
  drawer_systems: TERMS.drawerRunners,
  countertops: TERMS.countertop,
  accessories: "Aksesorët",
  labor: "Puna",
  installation: "Montimi",
  transport: "Transporti",
  other: "Tjetër",
};

export const QUOTATION_UNITS = ["sheet", "m2", "m", "pcs", "pair", "set", "h", "lump"] as const;
export type QuotationUnit = (typeof QUOTATION_UNITS)[number];

export const UNIT_LABELS: Record<QuotationUnit, string> = {
  sheet: "fletë",
  m2: "m²",
  m: "m",
  pcs: "copë",
  pair: "palë",
  set: "set",
  h: "orë",
  lump: "paushall",
};

export const DISCOUNT_TYPES = ["none", "percent", "amount"] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];
