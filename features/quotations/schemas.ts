import { z } from "zod";

import { optionalText, requiredText } from "@/lib/validation/common";

import { DISCOUNT_TYPES, QUOTATION_CATEGORIES, QUOTATION_STATUSES, QUOTATION_UNITS } from "./status";

/** Non-negative decimal text with at most `places` decimals (exact: never parsed as a float). */
export function decimalText(places: number, maxWhole = 10) {
  return z
    .string()
    .trim()
    .regex(new RegExp(`^\\d{1,${maxWhole}}(\\.\\d{1,${places}})?$`), `Shkruaj një numër me më së shumti ${places} shifra pas pikës.`);
}

/** Same, but "" → null. */
export function optionalDecimal(places: number, maxWhole = 10) {
  return z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), decimalText(places, maxWhole).nullable());
}

const percent = (places: number) => decimalText(places, 3).refine((v) => Number(v) <= 100, "Më së shumti 100.");
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data nuk është e vlefshme.");
const currency = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Kodi i valutës ka tri shkronja, p.sh. EUR.");

export const pricingConfigSchema = z.object({
  currency,
  marginPct: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), decimalText(2, 4).refine((v) => Number(v) <= 1000, "Më së shumti 1000.").nullable()),
  laborHourlyRate: optionalDecimal(4),
  laborMinutesPerPart: optionalDecimal(2, 6),
  laborMinutesPerCabinet: optionalDecimal(2, 6),
  includeInstallation: z.boolean(),
  installationPerCabinet: optionalDecimal(4),
  installationPerCountertop: optionalDecimal(4),
  includeTransport: z.boolean(),
  transportCost: optionalDecimal(4),
  extras: z.array(z.object({ description: requiredText(200), amount: decimalText(4) })).max(20),
});

export const costSourceSchema = z
  .object({
    kind: z.enum(["catalog", "labor", "installation", "transport", "extra", "manual"]),
    priceId: z.string().max(100).optional(),
    itemId: z.string().max(100).nullable().optional(),
    unit: z.string().max(20).optional(),
    unitCost: z.string().max(30).optional(),
    currency: z.string().max(3).optional(),
    detail: z.string().max(300).optional(),
  })
  .nullable();

export const quotationItemSchema = z.object({
  id: z.uuid(),
  description: requiredText(500),
  category: z.enum(QUOTATION_CATEGORIES),
  quantity: decimalText(3, 9).refine((v) => Number(v) > 0, "Sasia duhet të jetë më e madhe se 0."),
  unit: z.enum(QUOTATION_UNITS),
  unitPrice: optionalDecimal(2),
  unitCost: optionalDecimal(4),
  sourceReference: z.string().trim().max(300).nullable(),
  costSource: costSourceSchema,
});
export type QuotationItemInput = z.output<typeof quotationItemSchema>;

export const quotationDraftSchema = z.object({
  items: z.array(quotationItemSchema).max(500),
  discountType: z.enum(DISCOUNT_TYPES),
  discountValue: decimalText(2),
  taxRate: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), percent(2).nullable()),
  validUntil: isoDate.nullable(),
  notes: optionalText(5000),
  terms: optionalText(10000),
  internalNotes: optionalText(5000),
  pricing: pricingConfigSchema,
});
export type QuotationDraftInput = z.input<typeof quotationDraftSchema>;
export type QuotationDraft = z.output<typeof quotationDraftSchema>;

export const workshopSettingsSchema = z.object({
  companyName: optionalText(200),
  companyAddress: optionalText(1000),
  companyEmail: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.email().nullable()),
  companyPhone: optionalText(50),
  companyTaxId: optionalText(100),
  currency,
  defaultMarginPct: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), decimalText(2, 4).nullable()),
  defaultTaxRate: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), percent(2).nullable()),
  laborHourlyRate: optionalDecimal(4),
  laborMinutesPerPart: optionalDecimal(2, 6),
  laborMinutesPerCabinet: optionalDecimal(2, 6),
  installationPerCabinet: optionalDecimal(4),
  installationPerCountertop: optionalDecimal(4),
  transportCost: optionalDecimal(4),
  quotationValidityDays: z.coerce.number().int().min(1).max(365),
  quotationTerms: optionalText(10000),
});
/** Used only by automatic pricing: shown, checked and saved only while it is on. */
export const AUTO_PRICING_FIELDS = {
  defaultMarginPct: true,
  laborHourlyRate: true,
  laborMinutesPerPart: true,
  laborMinutesPerCabinet: true,
  installationPerCabinet: true,
  installationPerCountertop: true,
  transportCost: true,
} as const;
export type WorkshopSettingsInput = z.input<typeof workshopSettingsSchema>;

export const catalogPriceSchema = z
  .object({
    materialId: z.string().min(1).max(100).nullable(),
    hardwareId: z.string().min(1).max(100).nullable(),
    unit: z.enum(["sheet", "m2", "m", "pcs", "pair", "set"]),
    unitCost: optionalDecimal(4),
    currency,
    supplier: optionalText(200),
  })
  .refine((v) => (v.materialId === null) !== (v.hardwareId === null), "Zgjidh saktësisht një artikull të katalogut.")
  .refine((v) => (v.materialId ? ["sheet", "m2", "m"] : ["pcs", "pair", "set"]).includes(v.unit), "Njësia nuk i përshtatet artikullit.");

// ---------------------------------------------------------------------------------------------------- list search

export const QUOTATION_SORTS = ["newest", "oldest", "total_desc", "total_asc", "valid_until"] as const;
export const QUOTATION_PAGE_SIZE = 20;

const firstValue = (value: unknown) => (Array.isArray(value) ? value[0] : value);
const text = (max: number) => z.preprocess(firstValue, z.string().trim().max(max).catch("")).default("");

export const quotationSearchSchema = z.object({
  q: text(100),
  status: z.preprocess(firstValue, z.enum(QUOTATION_STATUSES).or(z.literal("")).catch("")).default(""),
  project: z.preprocess(firstValue, z.uuid().or(z.literal("")).catch("")).default(""),
  view: z.preprocess(firstValue, z.enum(["latest", "all", "archived"]).catch("latest")).default("latest"),
  sort: z.preprocess(firstValue, z.enum(QUOTATION_SORTS).catch("newest")).default("newest"),
  page: z.preprocess(firstValue, z.coerce.number().int().min(1).max(100_000).catch(1)).default(1),
});
export type QuotationSearchParams = z.output<typeof quotationSearchSchema>;

export function parseQuotationSearch(params: Record<string, string | string[] | undefined>): QuotationSearchParams {
  return quotationSearchSchema.parse(params);
}

export function quotationListHref(params: Partial<QuotationSearchParams>): string {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.status) search.set("status", params.status);
  if (params.project) search.set("project", params.project);
  if (params.view && params.view !== "latest") search.set("view", params.view);
  if (params.sort && params.sort !== "newest") search.set("sort", params.sort);
  if (params.page && params.page > 1) search.set("page", String(params.page));
  const query = search.toString();
  return query ? `/quotations?${query}` : "/quotations";
}
