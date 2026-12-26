import "server-only";

import { loadActivePriceList } from "@/features/hardware/queries";
import { withListPrices } from "@/lib/hardware/prices";
import type { SupabaseClient } from "@supabase/supabase-js";

import { ilikeContains } from "@/features/customers/queries/customer-queries";
import { uuidSchema } from "@/lib/validation/common";
import type { Database } from "@/types/database";

import type { CatalogPrice, CostSource, PricingConfig } from "../pricing/engine";
import { QUOTATION_PAGE_SIZE, type QuotationSearchParams } from "../schemas";
import type { DiscountType, QuotationCategory, QuotationStatus, QuotationUnit } from "../status";

type Client = SupabaseClient<Database>;

// Reads use the caller's session. Quotations and every internal pricing table are admin-only by RLS.

/** numeric columns arrive as JSON numbers; keep them as exact decimal text from here on. */
export const numText = (value: number | string | null | undefined): string | null => (value === null || value === undefined ? null : String(value));
const PERSON = "id, full_name, email";

// ------------------------------------------------------------------------------------------- workshop settings

export type WorkshopSettings = {
  id: string;
  companyName: string | null;
  companyAddress: string | null;
  companyEmail: string | null;
  companyPhone: string | null;
  companyTaxId: string | null;
  currency: string;
  defaultMarginPct: string | null;
  defaultTaxRate: string | null;
  laborHourlyRate: string | null;
  laborMinutesPerPart: string | null;
  laborMinutesPerCabinet: string | null;
  installationPerCabinet: string | null;
  installationPerCountertop: string | null;
  transportCost: string | null;
  quotationValidityDays: number;
  quotationTerms: string | null;
  updatedAt: string;
};

export async function getWorkshopSettings(supabase: Client): Promise<WorkshopSettings | null> {
  const { data, error } = await supabase.from("workshop_settings").select("*").maybeSingle();
  if (error) throw new Error("Failed to load workshop settings", { cause: error });
  if (!data) return null;
  return {
    id: data.id,
    companyName: data.company_name,
    companyAddress: data.company_address,
    companyEmail: data.company_email,
    companyPhone: data.company_phone,
    companyTaxId: data.company_tax_id,
    currency: data.currency,
    defaultMarginPct: numText(data.default_margin_pct),
    defaultTaxRate: numText(data.default_tax_rate),
    laborHourlyRate: numText(data.labor_hourly_rate),
    laborMinutesPerPart: numText(data.labor_minutes_per_part),
    laborMinutesPerCabinet: numText(data.labor_minutes_per_cabinet),
    installationPerCabinet: numText(data.installation_per_cabinet),
    installationPerCountertop: numText(data.installation_per_countertop),
    transportCost: numText(data.transport_cost),
    quotationValidityDays: data.quotation_validity_days,
    quotationTerms: data.quotation_terms,
    updatedAt: data.updated_at,
  };
}

/** Pricing defaults for a new quotation, taken from the workshop settings. */
export function defaultPricingConfig(settings: WorkshopSettings): PricingConfig {
  return {
    currency: settings.currency,
    marginPct: settings.defaultMarginPct,
    laborHourlyRate: settings.laborHourlyRate,
    laborMinutesPerPart: settings.laborMinutesPerPart,
    laborMinutesPerCabinet: settings.laborMinutesPerCabinet,
    includeInstallation: true,
    installationPerCabinet: settings.installationPerCabinet,
    installationPerCountertop: settings.installationPerCountertop,
    includeTransport: true,
    transportCost: settings.transportCost,
    extras: [],
  };
}

/** Manual catalog prices, with the active supplier list on top for hardware. */
export async function listCatalogPrices(supabase: Client): Promise<CatalogPrice[]> {
  const [{ data, error }, list] = await Promise.all([
    supabase.from("catalog_prices").select("id, material_id, hardware_id, unit, unit_cost, currency"),
    loadActivePriceList(supabase),
  ]);
  if (error) throw new Error("Failed to load catalog prices", { cause: error });
  const manual = data.map((r) => ({
    id: r.id,
    materialId: r.material_id,
    hardwareId: r.hardware_id,
    unit: r.unit as CatalogPrice["unit"],
    unitCost: String(r.unit_cost),
    currency: r.currency,
  }));
  if (!list) return manual;
  const [products, settings] = await Promise.all([supabase.from("hardware_items").select("id, product_code, unit"), getWorkshopSettings(supabase)]);
  if (products.error) throw new Error("Failed to load hardware products", { cause: products.error });
  return withListPrices(manual, list.items, products.data.map((p) => ({ id: p.id, productCode: p.product_code, unit: p.unit })), settings?.currency ?? "EUR");
}

export type CatalogPriceRow = {
  kind: "material" | "hardware";
  itemId: string;
  name: string;
  category: string;
  /** Board size in mm, "2800 × 2070"; null for everything else. */
  size: string | null;
  units: readonly CatalogPrice["unit"][];
  prices: { id: string; unit: string; unitCost: string; currency: string; supplier: string | null; updatedAt: string }[];
};

/** Every active catalog item with its prices (admin price list). */
export async function listPriceList(supabase: Client): Promise<CatalogPriceRow[]> {
  const [materials, hardware, prices] = await Promise.all([
    supabase.from("materials").select("id, name, category, sheet_length_mm, sheet_width_mm").eq("is_active", true).order("name"),
    supabase.from("hardware_items").select("id, name, category, unit").eq("is_active", true).order("name"),
    supabase.from("catalog_prices").select("id, material_id, hardware_id, unit, unit_cost, currency, supplier, updated_at"),
  ]);
  const failed = materials.error ?? hardware.error ?? prices.error;
  if (failed) throw new Error("Failed to load the price list", { cause: failed });
  const priceRows = prices.data ?? [];
  const pricesFor = (kind: "material" | "hardware", id: string) =>
    priceRows
      .filter((p) => (kind === "material" ? p.material_id : p.hardware_id) === id)
      .map((p) => ({ id: p.id, unit: p.unit, unitCost: String(p.unit_cost), currency: p.currency, supplier: p.supplier, updatedAt: p.updated_at }));
  return [
    ...(materials.data ?? []).map((m) => ({
      kind: "material" as const,
      itemId: m.id,
      name: m.name,
      category: m.category,
      size: m.sheet_length_mm && m.sheet_width_mm ? `${m.sheet_length_mm} × ${m.sheet_width_mm}` : null,
      units: (m.category === "edge_banding" ? ["m"] : ["sheet", "m2"]) as CatalogPrice["unit"][],
      prices: pricesFor("material", m.id),
    })),
    ...(hardware.data ?? []).map((h) => ({
      kind: "hardware" as const,
      itemId: h.id,
      name: h.name,
      category: h.category,
      size: null,
      units: [h.unit as CatalogPrice["unit"]],
      prices: pricesFor("hardware", h.id),
    })),
  ];
}

// ------------------------------------------------------------------------------------------------- list

export type QuotationListRow = {
  id: string;
  quotation_number: string;
  version_number: number;
  status: QuotationStatus;
  currency: string;
  total_amount: number;
  pricing_complete: boolean;
  valid_until: string | null;
  created_at: string;
  superseded_at: string | null;
  archived_at: string | null;
  customer: { id: string; name: string } | null;
  project: { id: string; name: string; code: string } | null;
};

export async function listQuotations(supabase: Client, params: QuotationSearchParams) {
  const from = (params.page - 1) * QUOTATION_PAGE_SIZE;
  let query = supabase
    .from("quotations")
    .select(
      `id, quotation_number, version_number, status, currency, total_amount, pricing_complete, valid_until, created_at, superseded_at, archived_at,
       customer:customers!quotations_customer_id_fkey(id, name), project:projects!quotations_project_id_fkey(id, name, code)`,
      { count: "exact" },
    );

  if (params.view === "archived") query = query.not("archived_at", "is", null);
  else query = query.is("archived_at", null);
  if (params.view === "latest") query = query.is("superseded_at", null);
  if (params.status) query = query.eq("status", params.status);
  if (params.project) query = query.eq("project_id", params.project);

  const term = params.q.trim();
  if (term) {
    const value = ilikeContains(term);
    const [projects, customers] = await Promise.all([
      supabase.from("projects").select("id").or(`name.ilike.${value},code.ilike.${value}`).limit(100),
      supabase.from("customers").select("id").ilike("name", `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`).limit(100),
    ]);
    const filters = [`quotation_number.ilike.${value}`];
    if (projects.data?.length) filters.push(`project_id.in.(${projects.data.map((p) => p.id).join(",")})`);
    if (customers.data?.length) filters.push(`customer_id.in.(${customers.data.map((c) => c.id).join(",")})`);
    query = query.or(filters.join(","));
  }

  switch (params.sort) {
    case "oldest":
      query = query.order("created_at", { ascending: true });
      break;
    case "total_desc":
      query = query.order("total_amount", { ascending: false });
      break;
    case "total_asc":
      query = query.order("total_amount", { ascending: true });
      break;
    case "valid_until":
      query = query.order("valid_until", { ascending: true, nullsFirst: false });
      break;
    default:
      query = query.order("created_at", { ascending: false });
  }
  const { data, error, count } = await query.order("id").range(from, from + QUOTATION_PAGE_SIZE - 1);
  if (error) throw new Error("Failed to load quotations", { cause: error });
  const total = count ?? 0;
  return {
    rows: data as QuotationListRow[],
    total,
    pageCount: Math.ceil(total / QUOTATION_PAGE_SIZE),
    outOfRange: total > 0 && data.length === 0,
  };
}

// ------------------------------------------------------------------------------------------------- details

export type QuotationItem = {
  id: string;
  position: number;
  description: string;
  category: QuotationCategory;
  quantity: string;
  unit: QuotationUnit;
  unitPrice: string | null;
  totalPrice: string | null;
  sourceReference: string | null;
  /** Internal (admin-only tables). */
  unitCost: string | null;
  costTotal: string | null;
  costSource: CostSource | null;
};

export type QuotationDetails = {
  id: string;
  quotationNumber: string;
  versionNumber: number;
  previousVersionId: string | null;
  status: QuotationStatus;
  currency: string;
  subtotal: string;
  discountType: DiscountType;
  discountValue: string;
  discount: string;
  taxRate: string | null;
  taxAmount: string;
  total: string;
  pricingComplete: boolean;
  validUntil: string | null;
  notes: string | null;
  terms: string | null;
  manufacturingSnapshotId: string | null;
  sourceProjectVersion: number | null;
  changeSummary: Record<string, unknown> | null;
  sharedWithClient: boolean;
  sentAt: string | null;
  approvedAt: string | null;
  approvedBy: { id: string; full_name: string | null; email: string } | null;
  acceptedAt: string | null;
  rejectedAt: string | null;
  supersededAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: { id: string; full_name: string | null; email: string } | null;
  project: { id: string; name: string; code: string; status: string; site_address: string | null; deleted_at: string | null };
  customer: {
    id: string;
    name: string;
    company_name: string | null;
    email: string | null;
    phone: string | null;
    address_line1: string | null;
    address_line2: string | null;
    city: string | null;
    postal_code: string | null;
    country_code: string | null;
  };
  items: QuotationItem[];
  internal: { pricing: PricingConfig | null; costTotal: string | null; internalNotes: string | null };
};

export async function getQuotation(supabase: Client, id: string): Promise<QuotationDetails | null> {
  if (!uuidSchema.safeParse(id).success) return null;
  const { data: q, error } = await supabase
    .from("quotations")
    .select(
      `*, project:projects!quotations_project_id_fkey(id, name, code, status, site_address, deleted_at),
       customer:customers!quotations_customer_id_fkey(id, name, company_name, email, phone, address_line1, address_line2, city, postal_code, country_code),
       approver:profiles!quotations_approved_by_fkey(${PERSON}), creator:profiles!quotations_created_by_fkey(${PERSON})`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Failed to load the quotation", { cause: error });
  if (!q || !q.project || !q.customer) return null;

  const [items, costs, internals] = await Promise.all([
    supabase.from("quotation_items").select("*").eq("quotation_id", id).order("position"),
    supabase.from("quotation_item_costs").select("item_id, unit_cost, cost_total, cost_source").eq("quotation_id", id),
    supabase.from("quotation_internals").select("pricing, cost_total, internal_notes").eq("quotation_id", id).maybeSingle(),
  ]);
  const failed = items.error ?? costs.error ?? internals.error;
  if (failed) throw new Error("Failed to load quotation items", { cause: failed });
  const costById = new Map((costs.data ?? []).map((c) => [c.item_id, c]));
  const pricing = internals.data?.pricing as PricingConfig | undefined;

  return {
    id: q.id,
    quotationNumber: q.quotation_number,
    versionNumber: q.version_number,
    previousVersionId: q.previous_version_id,
    status: q.status as QuotationStatus,
    currency: q.currency,
    subtotal: String(q.subtotal),
    discountType: q.discount_type as DiscountType,
    discountValue: String(q.discount_value),
    discount: String(q.discount),
    taxRate: numText(q.tax_rate),
    taxAmount: String(q.tax_amount),
    total: String(q.total_amount),
    pricingComplete: q.pricing_complete,
    validUntil: q.valid_until,
    notes: q.notes,
    terms: q.terms,
    manufacturingSnapshotId: q.manufacturing_snapshot_id,
    sourceProjectVersion: q.source_project_version,
    changeSummary: (q.change_summary as Record<string, unknown> | null) ?? null,
    sharedWithClient: q.shared_with_client,
    sentAt: q.sent_at,
    approvedAt: q.approved_at,
    approvedBy: q.approver,
    acceptedAt: q.accepted_at,
    rejectedAt: q.rejected_at,
    supersededAt: q.superseded_at,
    archivedAt: q.archived_at,
    createdAt: q.created_at,
    updatedAt: q.updated_at,
    createdBy: q.creator,
    project: q.project,
    customer: q.customer,
    items: (items.data ?? []).map((i) => {
      const cost = costById.get(i.id);
      return {
        id: i.id,
        position: i.position,
        description: i.description,
        category: i.category as QuotationCategory,
        quantity: String(i.quantity),
        unit: i.unit as QuotationUnit,
        unitPrice: numText(i.unit_price),
        totalPrice: numText(i.total_price),
        sourceReference: i.source_reference,
        unitCost: numText(cost?.unit_cost),
        costTotal: numText(cost?.cost_total),
        costSource: (cost?.cost_source as CostSource | null) ?? null,
      };
    }),
    internal: { pricing: pricing && "currency" in pricing ? pricing : null, costTotal: numText(internals.data?.cost_total), internalNotes: internals.data?.internal_notes ?? null },
  };
}

export type QuotationVersionRow = {
  id: string;
  version_number: number;
  status: QuotationStatus;
  total_amount: number;
  currency: string;
  created_at: string;
  superseded_at: string | null;
  change_summary: Record<string, unknown> | null;
  creator: { id: string; full_name: string | null; email: string } | null;
};

/** By project too: staff who are a client of another firm may see a shared quotation there with the same number. */
export async function listQuotationVersions(supabase: Client, projectId: string, quotationNumber: string): Promise<QuotationVersionRow[]> {
  const { data, error } = await supabase
    .from("quotations")
    .select(`id, version_number, status, total_amount, currency, created_at, superseded_at, change_summary, creator:profiles!quotations_created_by_fkey(${PERSON})`)
    .eq("project_id", projectId)
    .eq("quotation_number", quotationNumber)
    .order("version_number", { ascending: false });
  if (error) throw new Error("Failed to load quotation versions", { cause: error });
  return data as QuotationVersionRow[];
}

export type QuotationEventRow = {
  id: string;
  event_type: string;
  version_number: number;
  from_status: string | null;
  to_status: string | null;
  details: Record<string, unknown>;
  created_at: string;
  actor: { id: string; full_name: string | null; email: string } | null;
};

export async function listQuotationEvents(supabase: Client, projectId: string, quotationNumber: string): Promise<QuotationEventRow[]> {
  const { data, error } = await supabase
    .from("quotation_events")
    .select(`id, event_type, version_number, from_status, to_status, details, created_at, actor:profiles!quotation_events_actor_id_fkey(${PERSON}), quotations!inner(project_id)`)
    .eq("quotations.project_id", projectId)
    .eq("quotation_number", quotationNumber)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("Failed to load quotation history", { cause: error });
  return data as QuotationEventRow[];
}

/** Accepted quotations of a project (for linking a production order). */
export async function listAcceptedQuotations(supabase: Client, projectId: string) {
  const { data, error } = await supabase
    .from("quotations")
    .select("id, quotation_number, version_number, total_amount, currency")
    .eq("project_id", projectId)
    .eq("status", "accepted")
    .is("archived_at", null)
    .order("created_at", { ascending: false });
  if (error) return [];
  return data;
}
