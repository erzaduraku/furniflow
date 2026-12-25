import { IncompletePricingError, type CustomerQuotationDocument } from "@/features/quotations/pdf/quotation-pdf";
import { formatQuantity } from "@/lib/money/decimal";
import type { Json } from "@/types/database";

import type { ClientQuotation } from "./queries/portal-queries";

type Header = {
  company?: { name?: string | null; address?: string | null; email?: string | null; phone?: string | null; tax_id?: string | null } | null;
  customer?: {
    name?: string;
    company_name?: string | null;
    email?: string | null;
    phone?: string | null;
    address_line1?: string | null;
    address_line2?: string | null;
    city?: string | null;
    postal_code?: string | null;
    country_code?: string | null;
  } | null;
  project?: { name?: string; code?: string; site_address?: string | null } | null;
};

/**
 * Builds the same customer-facing PDF document as the staff download, from data a client may read
 * (`getClientQuotation` + `quotation_document_header`). Only customer-facing fields are copied.
 */
export function clientQuotationDocument(q: ClientQuotation, headerJson: Json): CustomerQuotationDocument {
  // A typed price may have no listed lines: the total alone is the offer.
  if ((!q.manual && q.items.length === 0) || q.items.some((i) => i.unitPrice === null || i.totalPrice === null)) throw new IncompletePricingError();
  const h = (headerJson ?? {}) as Header;
  const c = h.customer ?? {};
  const cityLine = [c.postal_code, c.city].filter(Boolean).join(" ");
  return {
    manual: q.manual,
    company: {
      name: h.company?.name ?? null,
      address: h.company?.address ?? null,
      email: h.company?.email ?? null,
      phone: h.company?.phone ?? null,
      taxId: h.company?.tax_id ?? null,
    },
    customer: {
      name: c.name ?? "",
      companyName: c.company_name ?? null,
      addressLines: [c.address_line1, c.address_line2, cityLine || null, c.country_code].filter((l): l is string => !!l),
      email: c.email ?? null,
      phone: c.phone ?? null,
    },
    project: { name: h.project?.name ?? "", code: h.project?.code ?? "", siteAddress: h.project?.site_address ?? null },
    quotation: {
      number: q.quotationNumber,
      version: q.versionNumber,
      status: q.status,
      issueDate: (q.sentAt ?? q.createdAt).slice(0, 10),
      validUntil: q.validUntil,
      currency: q.currency,
      notes: q.notes,
      terms: q.terms,
      approvedBy: null,
      approvedAt: null,
      acceptedAt: q.acceptedAt?.slice(0, 10) ?? null,
    },
    items: q.items.map((i, index) => ({
      position: index + 1,
      description: i.description,
      quantity: i.quantity,
      unit: i.unit,
      unitPrice: i.unitPrice as string,
      totalPrice: i.totalPrice as string,
    })),
    totals: {
      subtotal: q.subtotal,
      discountLabel: q.discountType === "percent" ? `Discount (${formatQuantity(q.discountValue)} %)` : q.discountType === "amount" ? "Discount" : null,
      discount: q.discount,
      taxRate: q.taxRate,
      taxAmount: q.taxAmount,
      total: q.total,
    },
  };
}
