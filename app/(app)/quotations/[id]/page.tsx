import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ChevronRight } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { workshopBlockers } from "@/features/kitchen/blockers";
import { getSnapshotFreshness } from "@/features/manufacturing/queries/freshness";
import { loadManufacturingCatalog } from "@/features/manufacturing/queries/manufacturing-queries";
import { personName } from "@/features/projects/format";
import { isAutoPricing } from "@/features/quotations/auto-pricing";
import { ManualQuotationEditor } from "@/features/quotations/components/manual-quotation-editor";
import { ManualQuotationSummary } from "@/features/quotations/components/manual-quotation-summary";
import { QuotationActionsBar } from "@/features/quotations/components/quotation-actions-bar";
import { QuotationEditor } from "@/features/quotations/components/quotation-editor";
import { QuotationEvents, QuotationItemsTable, QuotationVersions } from "@/features/quotations/components/quotation-history";
import { QuotationLineGroups } from "@/features/quotations/components/quotation-lines";
import { MANUAL_LABELS, moneySq, OFFER_LABELS as L } from "@/features/quotations/labels";
import { hasManualTotal, isManualQuotation } from "@/features/quotations/manual";
import { diffVersions } from "@/features/quotations/payload";
import {
  defaultPricingConfig,
  getQuotation,
  getWorkshopSettings,
  listQuotationEvents,
  listQuotationVersions,
  type QuotationDetails,
} from "@/features/quotations/queries/quotation-queries";
import { QUOTATION_STATUS_LABELS, type QuotationStatus } from "@/features/quotations/status";
import { formatDateSq, formatDateTimeSq } from "@/lib/format/date-sq";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: L.pageTitle };

const CARD = "rounded-xl border bg-card";
const STATUS_CHIP: Partial<Record<QuotationStatus, string>> = {
  sent: "bg-accent text-accent-foreground",
  viewed: "bg-accent text-accent-foreground",
  accepted: "bg-success-soft text-success",
  pending_approval: "bg-attention-soft text-attention-foreground",
};

const toInputs = (items: QuotationDetails["items"]) =>
  items.map((i) => ({ id: i.id, description: i.description, category: i.category, quantity: i.quantity, unit: i.unit, unitPrice: i.unitPrice, unitCost: i.unitCost, sourceReference: i.sourceReference, costSource: i.costSource }));

export default async function QuotationPage({ params }: PageProps<"/quotations/[id]">) {
  await requireUser(["admin"]);
  const { id } = await params;
  const supabase = await createClient();
  const q = await getQuotation(supabase, id);
  if (!q) notFound();

  const [auto, versions, events, settings, previous, freshness] = await Promise.all([
    isAutoPricing(supabase),
    listQuotationVersions(supabase, q.project.id, q.quotationNumber),
    listQuotationEvents(supabase, q.project.id, q.quotationNumber),
    getWorkshopSettings(supabase),
    q.previousVersionId ? getQuotation(supabase, q.previousVersionId) : Promise.resolve(null),
    q.manufacturingSnapshotId && (q.status === "draft" || q.status === "pending_approval") ? getSnapshotFreshness(supabase, q.project, q.manufacturingSnapshotId) : Promise.resolve(null),
  ]);
  const latest = versions.find((v) => !v.superseded_at);
  const isLatest = !q.supersededAt;
  const editable = q.status === "draft" && isLatest && !q.archivedAt;
  const diff = previous ? diffVersions(previous.items, q.items) : null;
  const pricing = q.internal.pricing ?? (settings ? defaultPricingConfig(settings) : null);
  const money = (v: string | null) => moneySq(v, q.currency);
  // Drafts follow the switch; a released quotation keeps the form it was written in.
  const manual = editable ? !auto : isManualQuotation(q.items);

  return (
    <div className="space-y-[22px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <Link href={`/projects/${q.project.id}`} className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
            ← {q.project.name} · {q.customer.name}
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{L.title(q.quotationNumber, q.versionNumber)}</h1>
          <p className="text-[15px] text-muted-foreground">
            {manual ? MANUAL_LABELS.hint : L.hint}
            {q.archivedAt && ` · ${L.archived}`}
          </p>
        </div>
        <span className={cn("rounded-sm px-3 py-1.5 text-[13px] font-semibold", STATUS_CHIP[q.status] ?? "bg-secondary text-secondary-foreground")}>{QUOTATION_STATUS_LABELS[q.status]}</span>
      </div>

      {!isLatest && latest && (
        <Alert>
          <AlertTriangle aria-hidden />
          <AlertDescription>
            {L.superseded}{" "}
            <Link href={`/quotations/${latest.id}`} className="underline">
              {L.openVersion(latest.version_number)}
            </Link>
          </AlertDescription>
        </Alert>
      )}
      {!q.pricingComplete && (
        <Alert>
          <AlertTriangle aria-hidden />
          <AlertDescription>{manual ? MANUAL_LABELS.totalRequired : L.pricesMissing}</AlertDescription>
        </Alert>
      )}
      {!auto && q.status === "pending_approval" && !isManualQuotation(q.items) && (
        <Alert>
          <AlertTriangle aria-hidden />
          <AlertDescription>{MANUAL_LABELS.backToDraft}</AlertDescription>
        </Alert>
      )}
      {freshness && !freshness.current && (
        <Alert>
          <AlertTriangle aria-hidden />
          <AlertDescription>{L.designChanged(freshness.reason ?? "")}</AlertDescription>
        </Alert>
      )}
      {freshness?.current && freshness.snapshot?.status === "blocked" && (
        <Alert>
          <AlertTriangle aria-hidden />
          <AlertDescription>
            {L.blockedRows}
            <ul className="list-disc pl-4">
              {workshopBlockers(freshness.snapshot.result.issues, (await loadManufacturingCatalog(supabase)).catalog.materials).map((b) => (
                <li key={b.text}>{b.text}</li>
              ))}
            </ul>
            <Link href={`/projects/${q.project.id}/manufacturing`} className="underline">
              {L.openList}
            </Link>
          </AlertDescription>
        </Alert>
      )}
      {q.approvedAt && (
        <p className="text-sm text-muted-foreground">
          {L.approvedBy(personName(q.approvedBy), formatDateTimeSq(q.approvedAt))}
          {q.acceptedAt && L.acceptedOn(formatDateTimeSq(q.acceptedAt))}
          {q.rejectedAt && L.rejectedOn(formatDateTimeSq(q.rejectedAt))}
          {q.sharedWithClient && L.sharedWithClient}
        </p>
      )}

      {editable && pricing && manual ? (
        <ManualQuotationEditor
          quotationId={q.id}
          updatedAt={q.updatedAt}
          currency={q.currency}
          snapshotId={q.manufacturingSnapshotId}
          initial={{ items: toInputs(q.items), discountType: q.discountType, discountValue: q.discountValue, validUntil: q.validUntil, notes: q.notes, terms: q.terms, internalNotes: q.internal.internalNotes, pricing }}
        />
      ) : manual ? (
        <ManualQuotationSummary quotation={q} downloadable={q.pricingComplete && hasManualTotal(q.items)} />
      ) : editable && pricing ? (
        <QuotationEditor
          quotationId={q.id}
          updatedAt={q.updatedAt}
          currency={q.currency}
          snapshotId={q.manufacturingSnapshotId}
          initial={{
            items: toInputs(q.items),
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
        <div className="space-y-[22px]">
          <div className="flex flex-col gap-[22px] lg:flex-row lg:items-start">
            <section aria-labelledby="offer-lines" className={cn(CARD, "min-w-0 flex-[1_1_560px] px-5 pt-2 pb-4")}>
              <h2 id="offer-lines" className="sr-only">
                {L.lines}
              </h2>
              <QuotationLineGroups items={q.items} currency={q.currency} />
              <details className="group mt-2 border-t border-line-soft pt-2">
                <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm text-primary hover:underline">
                  {L.showParts} <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden />
                </summary>
                <div className="mt-2 space-y-3">
                  <QuotationItemsTable items={q.items} currency={q.currency} showInternal />
                  {q.notes && <p className="text-sm whitespace-pre-line">{q.notes}</p>}
                  {q.internal.internalNotes && <p className="text-sm whitespace-pre-line text-muted-foreground">{q.internal.internalNotes}</p>}
                </div>
              </details>
            </section>

            <section aria-labelledby="offer-total" className={cn(CARD, "flex flex-[1_1_320px] flex-col gap-3.5 p-5 lg:max-w-[380px]")}>
              <h2 id="offer-total" className="text-base font-semibold">
                {L.total}
              </h2>
              <dl className="space-y-2 text-sm tabular-nums">
                <div className="flex justify-between text-muted-foreground">
                  <dt>{L.cost}</dt>
                  <dd>{q.internal.costTotal ? money(q.internal.costTotal) : L.costIncomplete}</dd>
                </div>
                {q.discountType !== "none" && (
                  <div className="flex justify-between">
                    <dt>
                      {L.discount}
                      {q.discountType === "percent" ? ` (${q.discountValue} %)` : ""}
                    </dt>
                    <dd>-{money(q.discount)}</dd>
                  </div>
                )}
                {q.taxRate !== null && (
                  <div className="flex justify-between">
                    <dt>
                      {L.vat} ({q.taxRate} %)
                    </dt>
                    <dd>{money(q.taxAmount)}</dd>
                  </div>
                )}
              </dl>
              <div className="border-t pt-3.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[15px] font-semibold">{L.clientTotal}</span>
                  <span className="text-[26px] font-bold">{money(q.total)}</span>
                </div>
                <p className="mt-1 text-[13px] text-muted-foreground">{q.validUntil ? L.validUntil(formatDateSq(q.validUntil)) : L.noValidity}</p>
              </div>
              {q.pricingComplete ? (
                <a href={`/quotations/${q.id}/pdf`} className="inline-flex h-[46px] items-center justify-center rounded-lg border border-input bg-card text-[15px] font-medium hover:bg-muted">
                  {L.downloadPdf}
                </a>
              ) : (
                <button type="button" disabled title={L.pdfNeedsPrices} className="h-[46px] rounded-lg border border-input bg-card text-[15px] font-medium opacity-50">
                  {L.downloadPdf}
                </button>
              )}
            </section>
          </div>
        </div>
      )}

      <section aria-labelledby="offer-more" className="space-y-2">
        <h2 id="offer-more" className="text-base font-semibold">
          {L.moreActions}
        </h2>
        <QuotationActionsBar id={q.id} status={q.status} updatedAt={q.updatedAt} isLatest={isLatest} archived={!!q.archivedAt} shared={q.sharedWithClient} />
      </section>

      <div className="grid gap-[22px] lg:grid-cols-2">
        <QuotationVersions versions={versions} currentId={q.id} diff={diff} />
        <QuotationEvents events={events} />
      </div>
    </div>
  );
}
