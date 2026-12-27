import { formatDate } from "@/features/projects/format";
import { formatMoney, formatQuantity } from "@/lib/money/decimal";
import { PdfDocument, wrapText } from "@/lib/pdf/simple-pdf";

import { hasManualTotal, isManualQuotation, isTotalItem } from "../manual";
import type { QuotationDetails, WorkshopSettings } from "../queries/quotation-queries";
import { QUOTATION_STATUS_LABELS, UNIT_LABELS, type QuotationStatus, type QuotationUnit } from "../status";

/*
 * Customer-facing quotation PDF. `toCustomerDocument` is the only bridge from stored data to the PDF and copies
 * customer-facing fields one by one: unit costs, cost totals, cost sources, margins, pricing configuration, internal
 * notes and source references never reach the document.
 */

export type CustomerQuotationDocument = {
  /** Typed price: the client sees what is included and the total, no amounts per line. */
  manual: boolean;
  company: { name: string | null; address: string | null; email: string | null; phone: string | null; taxId: string | null };
  customer: { name: string; companyName: string | null; addressLines: string[]; email: string | null; phone: string | null };
  project: { name: string; code: string; siteAddress: string | null };
  quotation: {
    number: string;
    version: number;
    status: QuotationStatus;
    issueDate: string;
    validUntil: string | null;
    currency: string;
    notes: string | null;
    terms: string | null;
    approvedBy: string | null;
    approvedAt: string | null;
    acceptedAt: string | null;
  };
  items: { position: number; description: string; quantity: string; unit: QuotationUnit; unitPrice: string; totalPrice: string }[];
  totals: { subtotal: string; discountLabel: string | null; discount: string; taxRate: string | null; taxAmount: string; total: string };
};

export class IncompletePricingError extends Error {
  constructor() {
    super("The quotation has items without a price.");
  }
}

export function toCustomerDocument(q: QuotationDetails, settings: WorkshopSettings | null): CustomerQuotationDocument {
  const manual = isManualQuotation(q.items);
  if (!q.pricingComplete || (manual && !hasManualTotal(q.items)) || q.items.some((i) => i.unitPrice === null || i.totalPrice === null)) throw new IncompletePricingError();
  const c = q.customer;
  const cityLine = [c.postal_code, c.city].filter(Boolean).join(" ");
  return {
    manual,
    company: {
      name: settings?.companyName ?? null,
      address: settings?.companyAddress ?? null,
      email: settings?.companyEmail ?? null,
      phone: settings?.companyPhone ?? null,
      taxId: settings?.companyTaxId ?? null,
    },
    customer: {
      name: c.name,
      companyName: c.company_name,
      addressLines: [c.address_line1, c.address_line2, cityLine || null, c.country_code].filter((l): l is string => !!l),
      email: c.email,
      phone: c.phone,
    },
    project: { name: q.project.name, code: q.project.code, siteAddress: q.project.site_address },
    quotation: {
      number: q.quotationNumber,
      version: q.versionNumber,
      status: q.status,
      issueDate: (q.sentAt ?? q.createdAt).slice(0, 10),
      validUntil: q.validUntil,
      currency: q.currency,
      notes: q.notes,
      terms: q.terms,
      approvedBy: q.approvedBy ? q.approvedBy.full_name || q.approvedBy.email : null,
      approvedAt: q.approvedAt?.slice(0, 10) ?? null,
      acceptedAt: q.acceptedAt?.slice(0, 10) ?? null,
    },
    // The typed total is printed as the total, not as a line of its own.
    items: q.items.filter((i) => !manual || !isTotalItem(i)).map((i, index) => ({
      position: index + 1,
      description: i.description,
      quantity: i.quantity,
      unit: i.unit,
      unitPrice: i.unitPrice as string,
      totalPrice: i.totalPrice as string,
    })),
    totals: {
      subtotal: q.subtotal,
      discountLabel: q.discountType === "percent" ? `Zbritja (${formatQuantity(q.discountValue)} %)` : q.discountType === "amount" ? "Zbritja" : null,
      discount: q.discount,
      taxRate: q.taxRate,
      taxAmount: q.taxAmount,
      total: q.total,
    },
  };
}

const MARGIN = 48;
const COLUMNS = { pos: MARGIN, desc: MARGIN + 24, qty: 380, unit: 386, unitPrice: 478, total: 547 } as const;
const DESC_WIDTH = 300;

export function renderQuotationPdf(doc: CustomerQuotationDocument): Uint8Array {
  const q = doc.quotation;
  const money = (value: string) => formatMoney(value, q.currency);
  const pdf = new PdfDocument({ title: `Oferta ${q.number} v${q.version}`, author: doc.company.name ?? undefined });
  const right = pdf.width - MARGIN;
  pdf.addPage();
  let y = MARGIN;

  // Header: company (left), quotation identity (right).
  pdf.text(MARGIN, y + 14, doc.company.name ?? "Oferta", { size: 16, font: "bold" });
  let companyY = y + 30;
  for (const line of [...(doc.company.address?.split(/\r?\n/) ?? []), doc.company.email, doc.company.phone, doc.company.taxId ? `Numri fiskal: ${doc.company.taxId}` : null]) {
    if (!line) continue;
    pdf.text(MARGIN, companyY, line, { size: 9, gray: 0.3 });
    companyY += 12;
  }
  pdf.text(right, y + 14, "OFERTË", { size: 18, font: "bold", align: "right" });
  const meta: [string, string][] = [
    ["Numri", `${q.number}${q.version > 1 ? ` (versioni ${q.version})` : ""}`],
    ["Data", formatDate(q.issueDate)],
    ["Vlen deri më", q.validUntil ? formatDate(q.validUntil) : "—"],
  ];
  let metaY = y + 32;
  for (const [label, value] of meta) {
    pdf.text(right - 150, metaY, label, { size: 9, gray: 0.4 });
    pdf.text(right, metaY, value, { size: 9, font: "bold", align: "right" });
    metaY += 13;
  }
  if (q.status === "draft" || q.status === "pending_approval") {
    pdf.text(right, metaY + 4, `${QUOTATION_STATUS_LABELS[q.status].toUpperCase()} – NUK VLEN SI OFERTË`, { size: 9, font: "bold", align: "right", gray: 0.45 });
    metaY += 14;
  }
  y = Math.max(companyY, metaY) + 16;
  pdf.line(MARGIN, y, right, y, { gray: 0.75 });
  y += 18;

  // Customer and project.
  pdf.text(MARGIN, y, "Klienti", { size: 9, font: "bold", gray: 0.4 });
  pdf.text(310, y, "Projekti", { size: 9, font: "bold", gray: 0.4 });
  let custY = y + 14;
  for (const line of [doc.customer.name, doc.customer.companyName, ...doc.customer.addressLines, doc.customer.email, doc.customer.phone]) {
    if (!line) continue;
    pdf.text(MARGIN, custY, line, { size: 10, font: line === doc.customer.name ? "bold" : "regular" });
    custY += 13;
  }
  let projY = y + 14;
  pdf.text(310, projY, doc.project.name, { size: 10, font: "bold" });
  projY += 13;
  pdf.text(310, projY, doc.project.code, { size: 10 });
  projY += 13;
  for (const line of doc.project.siteAddress ? wrapText(`Vendi i montimit: ${doc.project.siteAddress}`, right - 310, 10) : []) {
    pdf.text(310, projY, line, { size: 10 });
    projY += 13;
  }
  y = Math.max(custY, projY) + 14;

  // Items table with repeated header on each page.
  const tableHeader = () => {
    pdf.rect(MARGIN, y - 11, right - MARGIN, 16, { gray: 0.92 });
    pdf.text(COLUMNS.pos, y, "#", { size: 9, font: "bold" });
    pdf.text(COLUMNS.desc, y, "Përshkrimi", { size: 9, font: "bold" });
    if (!doc.manual) {
      pdf.text(COLUMNS.qty, y, "Sasia", { size: 9, font: "bold", align: "right" });
      pdf.text(COLUMNS.unit, y, "Njësia", { size: 9, font: "bold" });
      pdf.text(COLUMNS.unitPrice, y, "Çmimi/njësi", { size: 9, font: "bold", align: "right" });
      pdf.text(COLUMNS.total, y, "Vlera", { size: 9, font: "bold", align: "right" });
    }
    y += 18;
  };
  const bottom = pdf.height - MARGIN - 30;
  const newPage = () => {
    pdf.addPage();
    y = MARGIN + 10;
  };
  const ensure = (height: number, withHeader = false) => {
    if (y + height <= bottom) return;
    newPage();
    if (withHeader) tableHeader();
  };

  tableHeader();
  for (const item of doc.items) {
    const lines = wrapText(item.description, DESC_WIDTH, 9);
    ensure(lines.length * 11 + 6, true);
    pdf.text(COLUMNS.pos, y, String(item.position), { size: 9, gray: 0.4 });
    lines.forEach((line, i) => pdf.text(COLUMNS.desc, y + i * 11, line, { size: 9 }));
    if (!doc.manual) {
      pdf.text(COLUMNS.qty, y, formatQuantity(item.quantity), { size: 9, align: "right" });
      pdf.text(COLUMNS.unit, y, UNIT_LABELS[item.unit], { size: 9 });
      pdf.text(COLUMNS.unitPrice, y, money(item.unitPrice), { size: 9, align: "right" });
      pdf.text(COLUMNS.total, y, money(item.totalPrice), { size: 9, align: "right" });
    }
    y += lines.length * 11 + 6;
    pdf.line(MARGIN, y - 4, right, y - 4, { gray: 0.88, width: 0.3 });
  }

  // Totals.
  const totals: [string, string, boolean][] = doc.manual ? [] : [["Nëntotali", money(doc.totals.subtotal), false]];
  if (!doc.manual && doc.totals.discountLabel) totals.push([doc.totals.discountLabel, `-${money(doc.totals.discount)}`, false]);
  if (!doc.manual && doc.totals.taxRate !== null) totals.push([`TVSH (${formatQuantity(doc.totals.taxRate)} %)`, money(doc.totals.taxAmount), false]);
  totals.push([`Totali (${q.currency})`, money(doc.totals.total), true]);
  ensure(totals.length * 15 + 20);
  y += 8;
  for (const [label, value, strong] of totals) {
    if (strong) pdf.line(360, y - 10, right, y - 10, { width: 0.8 });
    pdf.text(COLUMNS.unitPrice, y, label, { size: strong ? 11 : 10, font: strong ? "bold" : "regular", align: "right" });
    pdf.text(COLUMNS.total, y, value, { size: strong ? 11 : 10, font: strong ? "bold" : "regular", align: "right" });
    y += 15;
  }
  y += 10;

  const section = (title: string, body: string | null) => {
    if (!body) return;
    const lines = wrapText(body, right - MARGIN, 9);
    ensure(28);
    pdf.text(MARGIN, y, title, { size: 10, font: "bold" });
    y += 14;
    for (const line of lines) {
      ensure(12);
      pdf.text(MARGIN, y, line, { size: 9 });
      y += 12;
    }
    y += 8;
  };
  section("Shënime", q.notes);
  section("Kushtet", q.terms);

  // Approval information and customer acceptance.
  ensure(80);
  pdf.text(MARGIN, y, "Miratimi", { size: 10, font: "bold" });
  y += 14;
  const approval = [
    q.approvedBy && q.approvedAt ? `Miratuar nga ${q.approvedBy} më ${formatDate(q.approvedAt)}.` : "Ende e pamiratuar për dërgim.",
    q.acceptedAt ? `Pranuar nga klienti më ${formatDate(q.acceptedAt)}.` : null,
  ].filter((l): l is string => !!l);
  for (const line of approval) {
    pdf.text(MARGIN, y, line, { size: 9 });
    y += 12;
  }
  if (!q.acceptedAt) {
    y += 22;
    pdf.line(MARGIN, y, MARGIN + 200, y, { gray: 0.5 });
    pdf.line(310, y, 310 + 150, y, { gray: 0.5 });
    pdf.text(MARGIN, y + 11, "Nënshkrimi i klientit", { size: 8, gray: 0.4 });
    pdf.text(310, y + 11, "Data", { size: 8, gray: 0.4 });
  }

  // Footer on every page.
  for (let page = 0; page < pdf.pageCount; page++) {
    pdf.text(MARGIN, pdf.height - MARGIN + 18, `${q.number} v${q.version}`, { size: 8, gray: 0.5, page });
    pdf.text(right, pdf.height - MARGIN + 18, `Faqja ${page + 1} nga ${pdf.pageCount}`, { size: 8, gray: 0.5, align: "right", page });
  }
  return pdf.toBytes();
}

export function quotationFileName(doc: CustomerQuotationDocument): string {
  return `Oferta_${doc.quotation.number}_v${doc.quotation.version}.pdf`.replace(/[^\w.-]/g, "_");
}
