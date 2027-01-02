import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { MarkQuotationViewed, QuotationResponse } from "@/features/portal/components/quotation-response";
import { CLIENT_PORTAL, QUOTATION_RESPONSE_LABELS } from "@/features/portal/labels";
import { portalHref } from "@/features/portal/links";
import { getClientQuotation } from "@/features/portal/queries/portal-queries";
import { quotationOpenForDecision, type QuotationResponse as QuotationResponseKind } from "@/features/portal/status";
import { formatDate, formatDateTime } from "@/features/projects/format";
import { QUOTATION_STATUS_LABELS, UNIT_LABELS } from "@/features/quotations/status";
import { formatMoney, formatQuantity } from "@/lib/money/decimal";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const L = CLIENT_PORTAL.quotation;

export const metadata: Metadata = { title: L.page };

export default async function ClientQuotationPage({ params }: PageProps<"/portal/quotations/[id]">) {
  await requireUser(["client"]);
  const { id } = await params;
  const supabase = await createClient();
  const q = await getClientQuotation(supabase, id);
  if (!q) notFound();
  const today = new Date().toISOString().slice(0, 10);
  const canDecide = quotationOpenForDecision(q, today);
  const awaiting = await supabase.from("design_reviews").select("id").eq("quotation_id", q.id).eq("status", "awaiting_approval").limit(1).maybeSingle();
  if (awaiting.error) throw new Error("Failed to load the design version", { cause: awaiting.error });
  const money = (v: string | null) => (v === null ? "—" : formatMoney(v, q.currency));

  return (
    <>
      <MarkQuotationViewed quotationId={q.id} status={q.status} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={portalHref(q.projectId, "detajet")} className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <ArrowLeft aria-hidden /> {L.project}
        </Link>
        <a href={`/portal/quotations/${q.id}/pdf`} className={buttonVariants({ variant: "outline", size: "sm" })}>
          <Download aria-hidden /> {L.pdf}
        </a>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <CardTitle className="text-xl">
                {L.title(q.quotationNumber, q.versionNumber)}
              </CardTitle>
              <CardDescription>
                {L.issued(formatDate(q.sentAt ?? q.createdAt))}
                {q.validUntil ? L.validUntil(formatDate(q.validUntil)) : ""}
              </CardDescription>
            </div>
            <Badge variant={q.status === "accepted" ? "default" : "secondary"}>{QUOTATION_STATUS_LABELS[q.status]}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {q.supersededAt && (
            <Alert>
              <AlertDescription>{L.newer}</AlertDescription>
            </Alert>
          )}
          {!q.supersededAt && (q.status === "sent" || q.status === "viewed") && !canDecide && (
            <Alert>
              <AlertDescription>{L.expired}</AlertDescription>
            </Alert>
          )}
          {q.manual ? (
            <div className="space-y-3">
              <h2 className="font-semibold">{L.included}</h2>
              <ul className="divide-y rounded-lg border text-sm">
                {q.items.map((item) => (
                  <li key={item.id} className="p-3 break-words">
                    {item.description}
                  </li>
                ))}
              </ul>
              <p className="flex items-baseline justify-between gap-3 text-lg font-semibold">
                <span>{L.total}</span>
                <span className="tabular-nums">{money(q.total)}</span>
              </p>
            </div>
          ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">#</TableHead>
                  <TableHead>{L.description}</TableHead>
                  <TableHead className="text-right">{L.quantity}</TableHead>
                  <TableHead className="text-right">{L.unitPrice}</TableHead>
                  <TableHead className="text-right">{L.total}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {q.items.map((item, i) => (
                  <TableRow key={item.id}>
                    <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                    <TableCell className="min-w-48 whitespace-normal">{item.description}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatQuantity(item.quantity)} {UNIT_LABELS[item.unit] ?? item.unit}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{money(item.unitPrice)}</TableCell>
                    <TableCell className="text-right tabular-nums">{money(item.totalPrice)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={4} className="text-right">
                    {L.subtotal}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{money(q.subtotal)}</TableCell>
                </TableRow>
                {q.discountType !== "none" && (
                  <TableRow>
                    <TableCell colSpan={4} className="text-right">
                      {L.discount}
                      {q.discountType === "percent" ? ` (${formatQuantity(q.discountValue)} %)` : ""}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">−{money(q.discount)}</TableCell>
                  </TableRow>
                )}
                {q.taxRate !== null && (
                  <TableRow>
                    <TableCell colSpan={4} className="text-right">
                      {L.vat} ({formatQuantity(q.taxRate)} %)
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{money(q.taxAmount)}</TableCell>
                  </TableRow>
                )}
                <TableRow>
                  <TableCell colSpan={4} className="text-right font-semibold">
                    {L.total}
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{money(q.total)}</TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </div>
          )}
          {q.notes && <p className="text-sm whitespace-pre-wrap break-words">{q.notes}</p>}
          {q.terms && (
            <details className="text-sm">
              <summary className="cursor-pointer font-medium">{L.terms}</summary>
              <p className="mt-2 whitespace-pre-wrap break-words text-muted-foreground">{q.terms}</p>
            </details>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{L.response}</CardTitle>
            <CardDescription>{L.responseHint}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <QuotationResponse quotationId={q.id} projectId={q.projectId} canDecide={canDecide} approveHref={awaiting.data ? portalHref(q.projectId, "mirato") : null} />
            {q.responses.length > 0 && (
              <ul className="space-y-2 border-t pt-3 text-sm">
                {q.responses.map((r) => (
                  <li key={r.id}>
                    <span className="font-medium">{QUOTATION_RESPONSE_LABELS[r.response as QuotationResponseKind] ?? r.response}</span>
                    <span className="ml-2 text-xs text-muted-foreground">{formatDateTime(r.created_at)}</span>
                    {r.comment && <p className="whitespace-pre-wrap break-words text-muted-foreground">{r.comment}</p>}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {q.versions.length > 1 && (
          <Card>
            <CardHeader>
              <CardTitle>{L.versions}</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y rounded-lg border">
                {q.versions.map((v) => (
                  <li key={v.id}>
                    <Link
                      href={`/portal/quotations/${v.id}`}
                      aria-current={v.id === q.id ? "page" : undefined}
                      className="flex items-center justify-between gap-2 p-3 text-sm hover:bg-muted/50"
                    >
                      <span className="font-medium">
                        {L.version(v.versionNumber)} {v.id === q.id && <span className="text-xs text-muted-foreground">{L.shown}</span>}
                      </span>
                      <span className="text-muted-foreground">
                        {QUOTATION_STATUS_LABELS[v.status]} · {formatMoney(v.total, v.currency)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
