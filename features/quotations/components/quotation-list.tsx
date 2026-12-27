import Link from "next/link";
import { AlertTriangle, Receipt } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/features/projects/format";
import { formatMoney } from "@/lib/money/decimal";
import { cn } from "@/lib/utils";

import { LIST_LABELS as L } from "../labels";
import { newQuotationHref } from "../offer-href";
import type { QuotationListRow } from "../queries/quotation-queries";
import { QUOTATION_STATUS_LABELS, type QuotationStatus } from "../status";

const OUTLINE = new Set<QuotationStatus>(["draft", "cancelled", "expired", "rejected"]);

export function QuotationStatusBadge({ status }: { status: QuotationStatus }) {
  return <Badge variant={status === "accepted" ? "default" : OUTLINE.has(status) ? "outline" : "secondary"}>{QUOTATION_STATUS_LABELS[status]}</Badge>;
}

/** `emptyProjectId`: the list shows one project's quotations and nothing else narrows it. */
export function QuotationTable({ rows, filtered, emptyProjectId }: { rows: QuotationListRow[]; filtered: boolean; emptyProjectId?: string }) {
  if (rows.length === 0 && emptyProjectId) {
    return (
      <Card>
        <CardHeader className="items-center text-center">
          <Receipt className="mx-auto size-8 text-muted-foreground" aria-hidden />
          <CardTitle>{L.projectEmpty}</CardTitle>
          <Link href={newQuotationHref(emptyProjectId)} className={cn(buttonVariants(), "mx-auto mt-2 h-11")}>
            {L.createForProject}
          </Link>
        </CardHeader>
      </Card>
    );
  }
  if (rows.length === 0) {
    return (
      <Card>
        <CardHeader className="items-center text-center">
          <Receipt className="mx-auto size-8 text-muted-foreground" aria-hidden />
          <CardTitle>{(filtered ? L.noMatch : L.empty).title}</CardTitle>
          <CardDescription>{(filtered ? L.noMatch : L.empty).hint}</CardDescription>
        </CardHeader>
      </Card>
    );
  }
  return (
    <div className="rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Oferta</TableHead>
            <TableHead>Klienti</TableHead>
            <TableHead>Projekti</TableHead>
            <TableHead>Krijuar më</TableHead>
            <TableHead>Vlen deri më</TableHead>
            <TableHead className="text-right">Totali</TableHead>
            <TableHead>Statusi</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((q) => (
            <TableRow key={q.id}>
              <TableCell>
                <Link href={`/quotations/${q.id}`} className="font-medium hover:underline">
                  {q.quotation_number}
                </Link>
                <span className="ml-1 text-xs text-muted-foreground">v{q.version_number}</span>
                {q.superseded_at && <span className="ml-1 text-xs text-muted-foreground">(e zëvendësuar)</span>}
              </TableCell>
              <TableCell>{q.customer?.name ?? "—"}</TableCell>
              <TableCell>
                {q.project ? (
                  <Link href={`/projects/${q.project.id}`} className="hover:underline">
                    {q.project.name}
                  </Link>
                ) : (
                  "—"
                )}
              </TableCell>
              <TableCell>{formatDate(q.created_at)}</TableCell>
              <TableCell>{q.valid_until ? formatDate(q.valid_until) : "—"}</TableCell>
              <TableCell className="text-right tabular-nums">
                {!q.pricing_complete && <AlertTriangle className="mr-1 inline size-3.5 text-amber-600" aria-label="Mungojnë çmime" />}
                {formatMoney(String(q.total_amount), q.currency)}
              </TableCell>
              <TableCell>
                <QuotationStatusBadge status={q.status} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
