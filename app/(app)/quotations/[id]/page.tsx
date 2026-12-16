import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getSnapshotFreshness } from "@/features/manufacturing/queries/freshness";
import { formatDate, formatDateTime, personName } from "@/features/projects/format";
import { QuotationActionsBar } from "@/features/quotations/components/quotation-actions-bar";
import { QuotationEditor } from "@/features/quotations/components/quotation-editor";
import { QuotationEvents, QuotationItemsTable, QuotationVersions } from "@/features/quotations/components/quotation-history";
import { QuotationStatusBadge } from "@/features/quotations/components/quotation-list";
import { diffVersions } from "@/features/quotations/payload";
import {
  defaultPricingConfig,
  getQuotation,
  getWorkshopSettings,
  listQuotationEvents,
  listQuotationVersions,
} from "@/features/quotations/queries/quotation-queries";
import { formatMoney } from "@/lib/money/decimal";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Quotation" };

export default async function QuotationPage({ params }: PageProps<"/quotations/[id]">) {
  await requireUser(["admin"]);
  const { id } = await params;
  const supabase = await createClient();
  const q = await getQuotation(supabase, id);
  if (!q) notFound();

  const [versions, events, settings, previous, freshness] = await Promise.all([
    listQuotationVersions(supabase, q.quotationNumber),
    listQuotationEvents(supabase, q.quotationNumber),
    getWorkshopSettings(supabase),
    q.previousVersionId ? getQuotation(supabase, q.previousVersionId) : Promise.resolve(null),
    q.manufacturingSnapshotId && (q.status === "draft" || q.status === "pending_approval") ? getSnapshotFreshness(supabase, q.project, q.manufacturingSnapshotId) : Promise.resolve(null),
  ]);
  const latest = versions.find((v) => !v.superseded_at);
  const isLatest = !q.supersededAt;
  const editable = q.status === "draft" && isLatest && !q.archivedAt;
  const diff = previous ? diffVersions(previous.items, q.items) : null;
  const pricing = q.internal.pricing ?? (settings ? defaultPricingConfig(settings) : null);

  return (
    <>
      <Link href="/quotations" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Quotations
      </Link>

      <section className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
            {q.quotationNumber} <span className="text-base font-normal text-muted-foreground">version {q.versionNumber}</span>
            <QuotationStatusBadge status={q.status} />
            {q.archivedAt && <span className="text-sm font-normal text-muted-foreground">(archived)</span>}
          </h2>
          <p className="text-sm text-muted-foreground">
            {q.customer.name} ·{" "}
            <Link href={`/projects/${q.project.id}`} className="hover:underline">
              {q.project.code} {q.project.name}
            </Link>{" "}
            · created {formatDate(q.createdAt)} by {personName(q.createdBy)}
            {q.validUntil && ` · valid until ${formatDate(q.validUntil)}`}
          </p>
        </div>
        <p className="text-2xl font-semibold tabular-nums">{formatMoney(q.total, q.currency)}</p>
      </section>

      <QuotationActionsBar id={q.id} status={q.status} updatedAt={q.updatedAt} isLatest={isLatest} archived={!!q.archivedAt} shared={q.sharedWithClient} pricingComplete={q.pricingComplete} />

      {!isLatest && latest && (
        <Alert>
          <AlertTriangle aria-hidden />
          <AlertDescription>
            This version was superseded.{" "}
            <Link href={`/quotations/${latest.id}`} className="underline">
              Open version {latest.version_number}
            </Link>
          </AlertDescription>
        </Alert>
      )}
      {!q.pricingComplete && (
        <Alert>
          <AlertTriangle aria-hidden />
          <AlertDescription>Some items have no price. The total is incomplete, and the quotation cannot be sent or exported until every item is priced.</AlertDescription>
        </Alert>
      )}
      {freshness && !freshness.usable && (
        <Alert>
          <AlertTriangle aria-hidden />
          <AlertDescription>Manufacturing data changed since these items were generated: {freshness.reason} Recalculate the items before releasing the quotation.</AlertDescription>
        </Alert>
      )}
      {q.approvedAt && (
        <p className="text-sm text-muted-foreground">
          Approved by {personName(q.approvedBy)} on {formatDateTime(q.approvedAt)}
          {q.acceptedAt && ` · accepted on ${formatDateTime(q.acceptedAt)}`}
          {q.rejectedAt && ` · rejected on ${formatDateTime(q.rejectedAt)}`}
          {q.sharedWithClient && " · shared with the client"}
        </p>
      )}

      {editable && pricing ? (
        <QuotationEditor
          quotationId={q.id}
          updatedAt={q.updatedAt}
          currency={q.currency}
          snapshotId={q.manufacturingSnapshotId}
          initial={{
            items: q.items.map((i) => ({ id: i.id, description: i.description, category: i.category, quantity: i.quantity, unit: i.unit, unitPrice: i.unitPrice, unitCost: i.unitCost, sourceReference: i.sourceReference, costSource: i.costSource })),
            discountType: q.discountType,
            discountValue: q.discountValue,
            taxRate: q.taxRate,
            validUntil: q.validUntil,
            notes: q.notes,
            terms: q.terms,
            internalNotes: q.internal.internalNotes,
            pricing,
          }}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Items</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <QuotationItemsTable items={q.items} currency={q.currency} showInternal />
            <dl className="ml-auto max-w-sm space-y-1 text-sm tabular-nums">
              <div className="flex justify-between">
                <dt>Subtotal</dt>
                <dd>{formatMoney(q.subtotal, q.currency)}</dd>
              </div>
              {q.discountType !== "none" && (
                <div className="flex justify-between">
                  <dt>Discount{q.discountType === "percent" ? ` (${q.discountValue} %)` : ""}</dt>
                  <dd>-{formatMoney(q.discount, q.currency)}</dd>
                </div>
              )}
              {q.taxRate !== null && (
                <div className="flex justify-between">
                  <dt>Tax ({q.taxRate} %)</dt>
                  <dd>{formatMoney(q.taxAmount, q.currency)}</dd>
                </div>
              )}
              <div className="flex justify-between border-t pt-1 font-semibold">
                <dt>Total</dt>
                <dd>{formatMoney(q.total, q.currency)}</dd>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <dt>Internal cost</dt>
                <dd>{q.internal.costTotal ? formatMoney(q.internal.costTotal, q.currency) : "incomplete"}</dd>
              </div>
            </dl>
            {q.notes && <p className="text-sm whitespace-pre-line">{q.notes}</p>}
            {q.internal.internalNotes && <p className="text-sm whitespace-pre-line text-muted-foreground">Internal: {q.internal.internalNotes}</p>}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <QuotationVersions versions={versions} currentId={q.id} diff={diff} />
        <QuotationEvents events={events} />
      </div>
    </>
  );
}
