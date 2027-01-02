import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const session = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/auth/session", () => session);
const supabaseServer = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => supabaseServer);
const projects = vi.hoisted(() => ({ getProject: vi.fn(), getProjectPermissions: vi.fn() }));
vi.mock("@/features/projects/queries/project-queries", () => projects);
const freshness = vi.hoisted(() => ({ getSnapshotFreshness: vi.fn() }));
vi.mock("@/features/manufacturing/queries/freshness", () => freshness);
const workshop = vi.hoisted(() => ({ ensureManufacturing: vi.fn() }));
vi.mock("@/features/manufacturing/queries/ensure", () => workshop);
const queries = vi.hoisted(() => ({
  getQuotation: vi.fn(),
  getWorkshopSettings: vi.fn(),
  listCatalogPrices: vi.fn(),
  defaultPricingConfig: vi.fn(),
}));
vi.mock("@/features/quotations/queries/quotation-queries", () => queries);

import type { BomItem, ManufacturingResult } from "@/engines/manufacturing";
import { add, dec, formatMoney, mul, round2, toFixed } from "@/lib/money/decimal";
import { textWidth, wrapText } from "@/lib/pdf/simple-pdf";
import { formatDate } from "@/features/projects/format";
import {
  changeQuotationStatus,
  createQuotation,
  createQuotationRevision,
  saveQuotationDraft,
} from "@/features/quotations/actions/quotation-actions";
import { buildQuotationPayload, diffVersions } from "@/features/quotations/payload";
import { IncompletePricingError, renderQuotationPdf, toCustomerDocument } from "@/features/quotations/pdf/quotation-pdf";
import { calculateTotals, customerUnitPrice, generateQuotationLines, type CatalogPrice, type PricingConfig } from "@/features/quotations/pricing/engine";
import type { QuotationDetails, WorkshopSettings } from "@/features/quotations/queries/quotation-queries";
import { TOTAL_SOURCE } from "@/features/quotations/manual";
import { quotationDraftSchema } from "@/features/quotations/schemas";
import { canTransitionQuotation, QUOTATION_STATUSES, QUOTATION_TRANSITIONS } from "@/features/quotations/status";

// ------------------------------------------------------------------------------------------------ fixtures

const PROJECT = "11111111-1111-4111-8111-111111111111";
const Q_ID = "33333333-3333-4333-8333-333333333333";
const SNAP = "44444444-4444-4444-8444-444444444444";
const admin = { id: "a", email: "a@x.io", fullName: "Ada Admin", isActive: true, roles: ["admin"] };
const employee = { id: "e", email: "e@x.io", fullName: null, isActive: true, roles: ["employee"] };

const bom = (over: Partial<BomItem> & Pick<BomItem, "key" | "kind" | "itemId" | "name" | "category" | "quantity" | "unit">): BomItem => ({
  productCode: null,
  thicknessMm: null,
  netAreaM2: null,
  netLengthM: null,
  wastePct: null,
  requiredWithWaste: null,
  sources: [],
  ...over,
});

const BOM: BomItem[] = [
  bom({ key: "board|white18", kind: "board", itemId: "white18", name: "White melamine", category: "melamine", thicknessMm: 18, quantity: 2, unit: "sheet", requiredWithWaste: 9.1234 }),
  bom({ key: "board|mdf16", kind: "board", itemId: "mdf16", name: "MDF", category: "mdf", thicknessMm: 16, quantity: 1.25, unit: "m2", requiredWithWaste: 1.25 }),
  bom({ key: "board|oak-top", kind: "board", itemId: "oak-top", name: "Oak worktop", category: "worktop", thicknessMm: 38, quantity: 0.9, unit: "m2", requiredWithWaste: 0.9 }),
  bom({ key: "banding|white|1", kind: "edge_banding", itemId: "edge-white", name: "White ABS", category: "edge_banding", thicknessMm: 1, quantity: 24.3456, unit: "m", requiredWithWaste: 24.3456 }),
  bom({ key: "hardware|hinge|hinge-110|pcs", kind: "hardware", itemId: "hinge-110", name: "Hinge 110°", category: "hinge", quantity: 8, unit: "pcs" }),
  bom({ key: "hardware|runner|runner-500|pair", kind: "hardware", itemId: "runner-500", name: "Runner 500", category: "runner", quantity: 3, unit: "pair" }),
  bom({ key: "hardware|handle|bar-160|pcs", kind: "hardware", itemId: "bar-160", name: "Bar handle 160", category: "handle", quantity: 7, unit: "pcs" }),
];

const summary = { cabinets: 4, countertops: 1, parts: 40 } as ManufacturingResult["summary"];

const PRICES: CatalogPrice[] = [
  { id: "p1", materialId: "white18", hardwareId: null, unit: "sheet", unitCost: "45.5", currency: "EUR" },
  { id: "p2", materialId: "mdf16", hardwareId: null, unit: "m2", unitCost: "12.3333", currency: "EUR" },
  { id: "p3", materialId: "oak-top", hardwareId: null, unit: "m2", unitCost: "180", currency: "EUR" },
  { id: "p4", materialId: "edge-white", hardwareId: null, unit: "m", unitCost: "0.35", currency: "EUR" },
  { id: "p5", materialId: null, hardwareId: "hinge-110", unit: "pcs", unitCost: "2.1", currency: "EUR" },
  { id: "p6", materialId: null, hardwareId: "runner-500", unit: "pair", unitCost: "14.99", currency: "EUR" },
  { id: "p7", materialId: null, hardwareId: "bar-160", unit: "pcs", unitCost: "3.75", currency: "EUR" },
];

const CONFIG: PricingConfig = {
  currency: "EUR",
  marginPct: "25",
  laborHourlyRate: "40",
  laborMinutesPerPart: "6",
  laborMinutesPerCabinet: "30",
  includeInstallation: true,
  installationPerCabinet: "35",
  installationPerCountertop: "60",
  includeTransport: true,
  transportCost: "80",
  extras: [{ description: "Waste disposal", amount: "15" }],
};

const line = (lines: ReturnType<typeof generateQuotationLines>["lines"], ref: string) => {
  const found = lines.find((l) => l.sourceReference === ref);
  if (!found) throw new Error(`missing line ${ref}`);
  return found;
};

// ------------------------------------------------------------------------------------------------ decimal

describe("decimal money", () => {
  it("adds and multiplies exactly", () => {
    expect(toFixed(add(dec("0.1"), dec("0.2")), 2)).toBe("0.30");
    expect(toFixed(mul(dec("19.99"), dec("3")), 2)).toBe("59.97");
    expect(toFixed(mul(dec("1.005"), dec("1000")), 2)).toBe("1005.00");
  });

  it("rounds half away from zero like Postgres round()", () => {
    expect(toFixed(round2(dec("2.345")), 2)).toBe("2.35");
    expect(toFixed(round2(dec("2.344999")), 2)).toBe("2.34");
    expect(toFixed(round2(dec("-2.345")), 2)).toBe("-2.35");
    expect(toFixed(round2(dec("1.005")), 2)).toBe("1.01");
  });

  it("formats money without floating point", () => {
    expect(formatMoney("1234567.5", "EUR")).toBe("1.234.567,50 €");
    expect(formatMoney("0.1", "CHF")).toBe("0,10 CHF");
    expect(formatMoney(null, "EUR")).toBe("—");
  });
});

// ------------------------------------------------------------------------------------------------ pricing engine

describe("quotation pricing engine", () => {
  const { lines, issues } = generateQuotationLines({ bom: BOM, summary }, PRICES, CONFIG);

  it("prices boards per sheet when a cutting layout exists, otherwise per m², with the margin applied", () => {
    const sheet = line(lines, "bom:board|white18");
    expect(sheet).toMatchObject({ unit: "sheet", quantity: "2.000", unitCost: "45.5000", unitPrice: "56.88", category: "boards" });
    const mdf = line(lines, "bom:board|mdf16");
    expect(mdf).toMatchObject({ unit: "m2", quantity: "1.250", unitCost: "12.3333", unitPrice: "15.42", category: "panels" });
    expect(line(lines, "bom:board|oak-top")).toMatchObject({ category: "countertops", unitPrice: "225.00" });
  });

  it("falls back to an m² price for sheet BOM rows using the area with waste", () => {
    const prices = PRICES.filter((p) => p.id !== "p1").concat({ id: "p8", materialId: "white18", hardwareId: null, unit: "m2", unitCost: "8", currency: "EUR" });
    const result = generateQuotationLines({ bom: BOM, summary }, prices, CONFIG);
    expect(line(result.lines, "bom:board|white18")).toMatchObject({ unit: "m2", quantity: "9.123", unitPrice: "10.00" });
  });

  it("prices edge banding per metre and hardware per unit by category", () => {
    expect(line(lines, "bom:banding|white|1")).toMatchObject({ unit: "m", quantity: "24.346", unitCost: "0.3500", unitPrice: "0.44", category: "edge_banding" });
    expect(line(lines, "bom:hardware|hinge|hinge-110|pcs")).toMatchObject({ category: "hinges", unitPrice: "2.63", quantity: "8.000" });
    expect(line(lines, "bom:hardware|runner|runner-500|pair")).toMatchObject({ category: "drawer_systems", unit: "pair", unitPrice: "18.74" });
    expect(line(lines, "bom:hardware|handle|bar-160|pcs")).toMatchObject({ category: "handles", unitPrice: "4.69" });
  });

  it("calculates labor hours from parts and cabinets, plus installation, transport and extras", () => {
    // (40 parts × 6 min + 4 cabinets × 30 min) / 60 = 6 h
    expect(line(lines, "labor:workshop")).toMatchObject({ unit: "h", quantity: "6.000", unitCost: "40.0000", unitPrice: "50.00" });
    expect(line(lines, "installation:cabinets")).toMatchObject({ quantity: "4.000", unitPrice: "43.75" });
    expect(line(lines, "installation:countertops")).toMatchObject({ quantity: "1.000", unitPrice: "75.00" });
    expect(line(lines, "transport")).toMatchObject({ unit: "lump", unitPrice: "100.00" });
    expect(line(lines, "extra:0")).toMatchObject({ description: "Waste disposal", unitPrice: "18.75" });
    expect(issues).toEqual([]);
  });

  it("omits installation and transport when excluded", () => {
    const result = generateQuotationLines({ bom: BOM, summary }, PRICES, { ...CONFIG, includeInstallation: false, includeTransport: false });
    expect(result.lines.some((l) => l.category === "installation" || l.category === "transport")).toBe(false);
  });

  it("reports missing prices instead of guessing", () => {
    const prices = PRICES.filter((p) => p.id !== "p5" && p.id !== "p2");
    const result = generateQuotationLines(
      { bom: [...BOM, bom({ key: "hardware|legs|-|pcs", kind: "hardware", itemId: null, name: "Legs", category: "legs", quantity: 16, unit: "pcs" })], summary },
      prices,
      { ...CONFIG, laborHourlyRate: null, transportCost: null },
    );
    expect(line(result.lines, "bom:hardware|hinge|hinge-110|pcs")).toMatchObject({ unitPrice: null, missingReason: expect.stringMatching(/Pa çmim për copë/) });
    expect(line(result.lines, "bom:board|mdf16").unitPrice).toBeNull();
    expect(line(result.lines, "bom:hardware|legs|-|pcs").missingReason).toBe("Produkti i hekurishtes nuk është caktuar");
    expect(line(result.lines, "labor:workshop").missingReason).toMatch(/për orë/);
    expect(line(result.lines, "transport").missingReason).toMatch(/transportit/);
    expect(result.issues.filter((i) => i.code === "price_missing")).toHaveLength(5);
  });

  it("treats a price in another currency as missing", () => {
    const prices = PRICES.map((p) => (p.id === "p7" ? { ...p, currency: "USD" } : p));
    expect(line(generateQuotationLines({ bom: BOM, summary }, prices, CONFIG).lines, "bom:hardware|handle|bar-160|pcs").missingReason).toMatch(/USD/);
  });

  it("blocks every customer price when the profit margin is not configured", () => {
    const result = generateQuotationLines({ bom: BOM, summary }, PRICES, { ...CONFIG, marginPct: null });
    expect(result.lines.every((l) => l.unitPrice === null)).toBe(true);
    expect(result.issues[0]).toMatchObject({ code: "margin_missing", severity: "error" });
  });

  it("applies the margin to costs exactly", () => {
    expect(customerUnitPrice("10", "33.333")).toBe("13.33");
    expect(customerUnitPrice("0.35", "0")).toBe("0.35");
    expect(customerUnitPrice("99.995", "0")).toBe("100.00");
  });
});

// ------------------------------------------------------------------------------------------------ totals

describe("quotation totals", () => {
  const items = [
    { quantity: "3", unitPrice: "19.99", unitCost: "12.5" },
    { quantity: "24.346", unitPrice: "0.44", unitCost: "0.35" },
  ];

  it("sums rounded line totals and applies percent discount and tax", () => {
    const t = calculateTotals({ items, discountType: "percent", discountValue: "10", taxRate: "18" });
    // 59.97 + round2(10.71224) = 70.68; discount 7.07; taxable 63.61; tax round2(11.4498) = 11.45
    expect(t.lines.map((l) => l.totalPrice)).toEqual(["59.97", "10.71"]);
    expect(t).toMatchObject({ subtotal: "70.68", discount: "7.07", taxAmount: "11.45", total: "75.06", costTotal: "46.02", pricingComplete: true, errors: [] });
  });

  it("supports amount discounts, no tax and rejects discounts above the subtotal", () => {
    expect(calculateTotals({ items, discountType: "amount", discountValue: "0.68", taxRate: null })).toMatchObject({ discount: "0.68", taxAmount: "0.00", total: "70.00" });
    expect(calculateTotals({ items, discountType: "amount", discountValue: "100", taxRate: null }).errors).toContain("Zbritja nuk mund ta kalojë nëntotalin.");
    expect(calculateTotals({ items, discountType: "percent", discountValue: "101", taxRate: null }).errors).toContain("Zbritja në përqindje nuk mund të kalojë 100 %.");
  });

  it("marks totals incomplete when prices are missing", () => {
    const t = calculateTotals({ items: [...items, { quantity: "2", unitPrice: null, unitCost: null }], discountType: "none", discountValue: "0", taxRate: "20" });
    expect(t).toMatchObject({ pricingComplete: false, missingPrices: 1, subtotal: "70.68", costTotal: null });
  });

  it("builds the stored payload from recomputed totals only", () => {
    const draft = quotationDraftSchema.parse({
      items: [
        { id: crypto.randomUUID(), description: "Hinge", category: "hinges", quantity: "8", unit: "pcs", unitPrice: "2.63", unitCost: "2.1", sourceReference: "bom:x", costSource: { kind: "catalog" } },
      ],
      discountType: "none",
      discountValue: "99",
      taxRate: "",
      validUntil: "2027-01-31",
      notes: "",
      terms: "",
      internalNotes: "Supplier rebate 5 %",
      pricing: CONFIG,
    });
    const p = buildQuotationPayload(draft, { manufacturingSnapshotId: SNAP, sourceProjectVersion: 3 });
    expect(p.header).toMatchObject({ subtotal: "21.04", discount: "0.00", discount_value: "0", tax_rate: null, total_amount: "21.04", pricing_complete: true, manufacturing_snapshot_id: SNAP, source_project_version: 3 });
    expect(p.items[0]).toMatchObject({ total_price: "21.04", cost_total: "16.80" });
    expect(p.internal).toMatchObject({ cost_total: "16.80", internal_notes: "Supplier rebate 5 %" });
    expect(JSON.stringify(p.header)).not.toMatch(/rebate|margin|unit_cost/);
  });
});

// ------------------------------------------------------------------------------------------------ status and versions

describe("quotation status and versioning", () => {
  it("allows only the documented transitions", () => {
    expect(canTransitionQuotation("draft", "sent")).toBe(true);
    expect(canTransitionQuotation("draft", "accepted")).toBe(false);
    expect(canTransitionQuotation("sent", "accepted")).toBe(true);
    expect(canTransitionQuotation("accepted", "draft")).toBe(false);
    for (const terminal of ["rejected", "expired", "cancelled"] as const) expect(QUOTATION_TRANSITIONS[terminal]).toEqual([]);
    for (const s of QUOTATION_STATUSES) expect(canTransitionQuotation(s, s)).toBe(true);
  });

  it("diffs versions by source reference", () => {
    const diff = diffVersions(
      [
        { description: "Hinge", quantity: "8", unitPrice: "2.63", sourceReference: "bom:h" },
        { description: "Delivery", quantity: "1", unitPrice: "50", sourceReference: null },
      ],
      [
        { description: "Hinge", quantity: "10.000", unitPrice: "2.63", sourceReference: "bom:h" },
        { description: "Sink cut-out", quantity: "1", unitPrice: "40", sourceReference: null },
      ],
    );
    expect(diff).toEqual({ added: ["Sink cut-out"], removed: ["Delivery"], changed: [{ description: "Hinge", field: "quantity", from: "8", to: "10.000" }] });
  });
});

// ------------------------------------------------------------------------------------------------ PDF

const settings: WorkshopSettings = {
  id: "s",
  companyName: "Oak & Co Workshop",
  companyAddress: "Rruga 1\nPrishtinë",
  companyEmail: "info@oak.example",
  companyPhone: "+383 44 000 000",
  companyTaxId: "VAT-1",
  currency: "EUR",
  defaultMarginPct: "25",
  defaultTaxRate: "18",
  laborHourlyRate: "40",
  laborMinutesPerPart: "6",
  laborMinutesPerCabinet: "30",
  installationPerCabinet: "35",
  installationPerCountertop: "60",
  transportCost: "80",
  quotationValidityDays: 30,
  quotationTerms: "50 % deposit on acceptance.",
  updatedAt: "2026-12-16T00:00:00Z",
};

function quotation(over: Partial<QuotationDetails> = {}): QuotationDetails {
  return {
    id: Q_ID,
    quotationNumber: "Q26-0007",
    versionNumber: 2,
    previousVersionId: null,
    status: "sent",
    currency: "EUR",
    subtotal: "70.68",
    discountType: "percent",
    discountValue: "10",
    discount: "7.07",
    taxRate: "18",
    taxAmount: "11.45",
    total: "75.06",
    pricingComplete: true,
    validUntil: "2027-01-15",
    notes: "Delivery in week 3.",
    terms: "50 % deposit on acceptance.",
    manufacturingSnapshotId: SNAP,
    sourceProjectVersion: 3,
    changeSummary: null,
    sharedWithClient: false,
    sentAt: "2026-12-16T10:00:00Z",
    approvedAt: "2026-12-16T10:00:00Z",
    approvedBy: { id: "a", full_name: "Ada Admin", email: "a@x.io" },
    acceptedAt: null,
    rejectedAt: null,
    supersededAt: null,
    archivedAt: null,
    createdAt: "2026-12-15T09:00:00Z",
    updatedAt: "2026-12-16T10:00:00Z",
    createdBy: null,
    project: { id: PROJECT, name: "Kitchen Berisha", code: "P26-0001", status: "approved", site_address: "Rruga 2, Prishtinë", deleted_at: null },
    customer: { id: "c", name: "Arta Berisha", company_name: null, email: "arta@example.com", phone: "+383 49 111 222", address_line1: "Rruga 2", address_line2: null, city: "Prishtinë", postal_code: "10000", country_code: "XK" },
    items: [
      { id: "i1", position: 0, description: "White melamine 18 mm", category: "boards", quantity: "3.000", unit: "sheet", unitPrice: "19.99", totalPrice: "59.97", sourceReference: "bom:board|white18", unitCost: "12.3456", costTotal: "37.04", costSource: { kind: "catalog", priceId: "p1" } },
      { id: "i2", position: 1, description: "Edge banding White ABS 1 mm", category: "edge_banding", quantity: "24.346", unit: "m", unitPrice: "0.44", totalPrice: "10.71", sourceReference: "bom:banding", unitCost: "0.3511", costTotal: "8.55", costSource: null },
    ],
    internal: { pricing: CONFIG, costTotal: "45.59", internalNotes: "SECRET supplier rebate" },
    ...over,
  };
}

const pdfText = (bytes: Uint8Array) => Array.from(bytes, (b) => String.fromCharCode(b)).join("");

describe("quotation PDF", () => {
  it("contains only customer-facing information", () => {
    const doc = toCustomerDocument(quotation(), settings);
    expect(JSON.stringify(doc)).not.toMatch(/unitCost|costTotal|cost_source|SECRET|bom:|12\.3456|45\.59|marginPct/);
    const text = pdfText(renderQuotationPdf(doc));
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("%%EOF");
    for (const s of ["Q26-0007", "Oak & Co Workshop", "Arta Berisha", "Kitchen Berisha", formatDate("2027-01-15"), "Kushtet", "Miratuar nga Ada Admin", "Zbritja \\(10 %\\)", "TVSH \\(18 %\\)"]) expect(text).toContain(s);
    // € is WinAnsi 0x80 in the content stream.
    expect(text).toContain("75,06 \x80");
    for (const secret of ["12.3456", "37.04", "45.59", "SECRET", "bom:board", "0.3511"]) expect(text).not.toContain(secret);
  });

  it("with a typed price, lists what is included and only the total", () => {
    const line = (id: string, description: string, sourceReference: string, amount: string) =>
      ({ ...quotation().items[0], id, description, sourceReference, category: "other" as const, quantity: "1", unit: "lump" as const, unitPrice: amount, totalPrice: amount });
    const items = [line("t", "Kuzhina sipas dizajnit", TOTAL_SOURCE, "4000.00"), line("x", "Montim special", "manual:extra", "200.00"), line("n", "Kabinete: 8", "included:0", "0.00")];
    const q = quotation({ items, subtotal: "4200.00", discountType: "amount", discountValue: "100", discount: "100.00", taxRate: null, taxAmount: "0.00", total: "4100.00" });
    const text = pdfText(renderQuotationPdf(toCustomerDocument(q, settings)));
    expect(text).toContain("Kabinete: 8");
    expect(text).toContain("4.100,00 \x80");
    for (const amount of ["Kuzhina sipas dizajnit", "4.000,00", "200,00", "4.200,00", "Nëntotali", "Çmimi/njësi"]) expect(text).not.toContain(amount);
    expect(() => toCustomerDocument(quotation({ items: [line("t", "Kuzhina", TOTAL_SOURCE, "0.00")] }), settings)).toThrow(IncompletePricingError);
  });

  it("refuses incomplete pricing and marks drafts as not valid offers", () => {
    expect(() => toCustomerDocument(quotation({ pricingComplete: false }), settings)).toThrow(IncompletePricingError);
    const draft = pdfText(renderQuotationPdf(toCustomerDocument(quotation({ status: "draft", approvedAt: null, approvedBy: null }), settings)));
    expect(draft).toContain("NUK VLEN SI OFERTË");
    expect(draft).toContain("Ende e pamiratuar");
  });

  it("paginates long item lists with a valid cross-reference table", () => {
    const many = Array.from({ length: 80 }, (_, i) => ({ ...quotation().items[0], id: `i${i}`, position: i, description: `Cabinet part ${i} with a long description that wraps onto a second line in the table` }));
    const bytes = renderQuotationPdf(toCustomerDocument(quotation({ items: many }), settings));
    const text = pdfText(bytes);
    const pages = (text.match(/\/Type \/Page /g) ?? []).length;
    expect(pages).toBeGreaterThan(2);
    expect(text).toContain(`Faqja ${pages} nga ${pages}`);
    const xref = Number(/startxref\n(\d+)/.exec(text)?.[1]);
    expect(text.slice(xref, xref + 4)).toBe("xref");
  });

  it("wraps text by measured width", () => {
    expect(textWidth("0000", 10)).toBeCloseTo(22.24);
    const lines = wrapText("one two three four five six seven", 50, 10);
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines) expect(textWidth(l, 10)).toBeLessThanOrEqual(50);
  });
});

// ------------------------------------------------------------------------------------------------ actions

function mockSupabase(rpcResult: { data?: unknown; error?: { code: string; message: string } | null } = { data: Q_ID }, autoPricing = true) {
  const rpc = vi.fn(async () => ({ data: rpcResult.data ?? null, error: rpcResult.error ?? null }));
  const updates: unknown[] = [];
  const chain: Record<string, unknown> = {};
  for (const m of ["eq", "select"]) chain[m] = vi.fn(() => chain);
  chain.update = vi.fn((row: unknown) => {
    updates.push(row);
    return chain;
  });
  // The same row answers the settings read (`auto_pricing`) and the status update.
  chain.maybeSingle = vi.fn(async () => ({ data: { id: Q_ID, auto_pricing: autoPricing }, error: null }));
  const supabase = { rpc, from: vi.fn(() => chain) };
  supabaseServer.createClient.mockResolvedValue(supabase);
  return { rpc, updates };
}

const usableSnapshot = { snapshot: { id: SNAP, projectVersion: 3, result: { bom: BOM, summary, issues: [] } }, current: true, usable: true, reason: null };

beforeEach(() => {
  vi.clearAllMocks();
  session.getCurrentUser.mockResolvedValue(admin);
  workshop.ensureManufacturing.mockResolvedValue({ ok: true, snapshot: usableSnapshot.snapshot, materials: [] });
  projects.getProject.mockResolvedValue({ id: PROJECT, name: "Kitchen", code: "P26-0001", deleted_at: null });
  queries.getWorkshopSettings.mockResolvedValue(settings);
  queries.defaultPricingConfig.mockReturnValue(CONFIG);
  queries.listCatalogPrices.mockResolvedValue(PRICES);
  freshness.getSnapshotFreshness.mockResolvedValue(usableSnapshot);
});

describe("quotation actions", () => {
  it("only lets admins manage quotations", async () => {
    mockSupabase();
    session.getCurrentUser.mockResolvedValue(employee);
    expect(await createQuotation(PROJECT, true)).toMatchObject({ ok: false, error: expect.stringMatching(/administratori/) });
    expect(await saveQuotationDraft(Q_ID, "t", {})).toMatchObject({ ok: false });
  });

  it("creates a quotation from current manufacturing data with server-side totals", async () => {
    const { rpc } = mockSupabase();
    const res = await createQuotation(PROJECT, true);
    expect(res).toMatchObject({ ok: true, id: Q_ID, issues: [] });
    const [name, args] = rpc.mock.calls[0] as unknown as [string, { p_header: Record<string, unknown>; p_items: Record<string, unknown>[] }];
    expect(name).toBe("create_quotation");
    expect(args.p_header).toMatchObject({ manufacturing_snapshot_id: SNAP, source_project_version: 3, tax_rate: "18", pricing_complete: true, currency: "EUR" });
    expect(args.p_header).not.toHaveProperty("change_summary");
    expect(args.p_items).toHaveLength(BOM.length + 5);
    const subtotal = args.p_items.reduce((s, i) => add(s, dec(i.total_price as string)), dec(0));
    expect(args.p_header.subtotal).toBe(toFixed(subtotal, 2));
  });

  it("leaves out an unknown cost source instead of sending JSON null", async () => {
    const { rpc } = mockSupabase();
    queries.listCatalogPrices.mockResolvedValue([]);
    expect(await createQuotation(PROJECT, true)).toMatchObject({ ok: true });
    const { p_items: items } = (rpc.mock.calls[0] as unknown as [string, { p_items: Record<string, unknown>[] }])[1];
    expect(items.some((i) => !("cost_source" in i))).toBe(true);
    expect(items.every((i) => !("cost_source" in i) || i.cost_source !== null)).toBe(true);
  });

  it("hides the database error of a failed creation and logs it", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = { code: "23514", message: 'new row for relation "quotations" violates check constraint "quotations_change_summary_check"' };
    mockSupabase({ error });
    expect(await createQuotation(PROJECT, true)).toEqual({ ok: false, error: "Oferta nuk u krijua. Provo prapë." });
    expect(log).toHaveBeenCalledWith(expect.any(String), error);
    log.mockRestore();
  });

  it("calculates the workshop data first, accepts blocked data and refuses when it cannot be calculated", async () => {
    const { rpc } = mockSupabase();
    workshop.ensureManufacturing.mockResolvedValue({ ok: false, error: "Nuk u ruajt." });
    expect(await createQuotation(PROJECT, true)).toEqual({ ok: false, error: "Nuk u ruajt." });
    expect(rpc).not.toHaveBeenCalled();
    // Blocked data still makes a draft; only the order stays blocked.
    workshop.ensureManufacturing.mockResolvedValue({ ok: true, snapshot: { ...usableSnapshot.snapshot, status: "blocked" }, materials: [] });
    expect(await createQuotation(PROJECT, true)).toMatchObject({ ok: true });
    // Manual-only drafts are still possible.
    expect(await createQuotation(PROJECT, false)).toMatchObject({ ok: true });
  });

  it("saves drafts with recomputed totals and maps stale saves to a conflict", async () => {
    queries.getQuotation.mockResolvedValue(quotation({ status: "draft" }));
    const draft = {
      items: [{ id: crypto.randomUUID(), description: "Delivery", category: "transport", quantity: "1", unit: "lump", unitPrice: "100", unitCost: "80", sourceReference: null, costSource: { kind: "manual" } }],
      discountType: "amount",
      discountValue: "10",
      taxRate: "18",
      validUntil: "2027-01-31",
      notes: "",
      terms: "",
      internalNotes: "",
      pricing: CONFIG,
      // Client-sent totals are ignored.
      subtotal: "1",
      total: "1",
    };
    const { rpc } = mockSupabase({ data: "2026-12-16T11:00:00Z" });
    expect(await saveQuotationDraft(Q_ID, "2026-12-16T10:00:00Z", draft)).toEqual({ ok: true, updatedAt: "2026-12-16T11:00:00Z" });
    const args = (rpc.mock.calls[0] as unknown as [string, { p_header: Record<string, unknown> }])[1];
    expect(args.p_header).toMatchObject({ subtotal: "100.00", discount: "10.00", tax_amount: "16.20", total_amount: "106.20" });

    mockSupabase({ error: { code: "40001", message: "changed" } });
    expect(await saveQuotationDraft(Q_ID, "old", draft)).toMatchObject({ ok: false, error: expect.stringMatching(/ndryshoi dikush tjetër/) });

    queries.getQuotation.mockResolvedValue(quotation({ status: "sent" }));
    expect(await saveQuotationDraft(Q_ID, "t", draft)).toMatchObject({ ok: false, error: expect.stringMatching(/version të ri/) });
  });

  it("releases only complete, current quotations and validates transitions", async () => {
    const { updates } = mockSupabase();
    queries.getQuotation.mockResolvedValue(quotation({ status: "draft", pricingComplete: false }));
    expect(await changeQuotationStatus(Q_ID, "t", "sent")).toMatchObject({ ok: false, error: expect.stringMatching(/çmim/) });
    queries.getQuotation.mockResolvedValue(quotation({ status: "draft", validUntil: "2020-01-01" }));
    expect(await changeQuotationStatus(Q_ID, "t", "sent")).toMatchObject({ ok: false, error: expect.stringMatching(/vlefshmërie/) });
    queries.getQuotation.mockResolvedValue(quotation({ status: "draft", validUntil: "2099-01-01" }));
    freshness.getSnapshotFreshness.mockResolvedValue({ snapshot: null, usable: false, reason: "Ka të dhëna prodhimi më të reja." });
    expect(await changeQuotationStatus(Q_ID, "t", "sent")).toMatchObject({ ok: false, error: expect.stringMatching(/vjetruara/) });
    freshness.getSnapshotFreshness.mockResolvedValue(usableSnapshot);
    expect(await changeQuotationStatus(Q_ID, "t", "sent")).toEqual({ ok: true });
    expect(updates).toEqual([{ status: "sent" }]);
    queries.getQuotation.mockResolvedValue(quotation({ status: "accepted" }));
    expect(await changeQuotationStatus(Q_ID, "t", "draft")).toMatchObject({ ok: false, error: expect.stringMatching(/nuk lejohet/) });
  });

  it("with a typed price, releases only when the total is filled in", async () => {
    const items = (amount: string | null) => quotation().items.map((i, n) => (n === 0 ? { ...i, sourceReference: TOTAL_SOURCE, unitPrice: amount, totalPrice: amount } : i));
    const { updates } = mockSupabase(undefined, false);
    // No typed total at all, an empty one, and zero.
    for (const q of [{ items: quotation().items }, { items: items(null) }, { items: items("0") }]) {
      queries.getQuotation.mockResolvedValue(quotation({ status: "draft", validUntil: "2099-01-01", ...q }));
      expect(await changeQuotationStatus(Q_ID, "t", "sent")).toMatchObject({ ok: false, error: expect.stringMatching(/çmimin total/) });
    }
    queries.getQuotation.mockResolvedValue(quotation({ status: "draft", validUntil: "2099-01-01", items: items("4000") }));
    expect(await changeQuotationStatus(Q_ID, "t", "sent")).toEqual({ ok: true });
    expect(updates).toEqual([{ status: "sent" }]);
  });

  it("creates a new version instead of overwriting a sent quotation", async () => {
    const { rpc } = mockSupabase({ data: "55555555-5555-4555-8555-555555555555" });
    queries.getQuotation.mockResolvedValue(quotation({ status: "accepted" }));
    const res = await createQuotationRevision(Q_ID, "Customer changed the worktop");
    expect(res).toMatchObject({ ok: true });
    const args = (rpc.mock.calls[0] as unknown as [string, { p_previous_version_id: string; p_header: Record<string, unknown>; p_items: Record<string, unknown>[] }])[1];
    expect(args.p_previous_version_id).toBe(Q_ID);
    expect(args.p_header.change_summary).toMatchObject({ kind: "revision", reason: "Customer changed the worktop", from_version: 2, from_status: "accepted" });
    // Historical prices are copied, item ids are new.
    expect(args.p_items.map((i) => i.unit_price)).toEqual(["19.99", "0.44"]);
    expect(args.p_items.map((i) => i.id)).not.toContain("i1");

    queries.getQuotation.mockResolvedValue(quotation({ supersededAt: "2026-12-16T12:00:00Z" }));
    expect(await createQuotationRevision(Q_ID, "")).toMatchObject({ ok: false, error: expect.stringMatching(/version më të ri/) });
  });
});
