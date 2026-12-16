import Link from "next/link";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime, personName } from "@/features/projects/format";
import { formatMoney } from "@/lib/money/decimal";

import type { VersionDiff } from "../payload";
import type { QuotationEventRow, QuotationItem, QuotationVersionRow } from "../queries/quotation-queries";
import { CATEGORY_LABELS, QUOTATION_STATUS_LABELS, UNIT_LABELS, type QuotationStatus } from "../status";
import { QuotationStatusBadge } from "./quotation-list";

const EVENT_LABELS: Record<string, string> = {
  created: "Created",
  revised: "New version created",
  duplicated: "Created as a copy",
  updated: "Prices or validity changed",
  status_changed: "Status changed",
  shared: "Shared with the client",
  unshared: "Sharing with the client stopped",
  archived: "Archived",
  restored: "Restored",
};

const statusLabel = (s: string | null) => (s ? (QUOTATION_STATUS_LABELS[s as QuotationStatus] ?? s) : "");

export function QuotationItemsTable({ items, currency, showInternal }: { items: QuotationItem[]; currency: string; showInternal: boolean }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Description</TableHead>
            <TableHead>Category</TableHead>
            <TableHead className="text-right">Qty</TableHead>
            <TableHead>Unit</TableHead>
            {showInternal && <TableHead className="text-right">Unit cost</TableHead>}
            <TableHead className="text-right">Unit price</TableHead>
            <TableHead className="text-right">Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((i) => (
            <TableRow key={i.id}>
              <TableCell>{i.description}</TableCell>
              <TableCell>{CATEGORY_LABELS[i.category]}</TableCell>
              <TableCell className="text-right tabular-nums">{i.quantity}</TableCell>
              <TableCell>{UNIT_LABELS[i.unit]}</TableCell>
              {showInternal && <TableCell className="text-right text-muted-foreground tabular-nums">{i.unitCost ?? "—"}</TableCell>}
              <TableCell className="text-right tabular-nums">{i.unitPrice === null ? <span className="text-amber-700">Missing</span> : formatMoney(i.unitPrice, currency)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatMoney(i.totalPrice, currency)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function QuotationVersions({ versions, currentId, diff }: { versions: QuotationVersionRow[]; currentId: string; diff: VersionDiff | null }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Versions</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <ul className="space-y-2 text-sm">
          {versions.map((v) => {
            const reason = typeof v.change_summary?.reason === "string" ? v.change_summary.reason : null;
            return (
              <li key={v.id} className="flex flex-wrap items-center gap-2">
                {v.id === currentId ? (
                  <span className="font-medium">Version {v.version_number} (this)</span>
                ) : (
                  <Link href={`/quotations/${v.id}`} className="font-medium hover:underline">
                    Version {v.version_number}
                  </Link>
                )}
                <QuotationStatusBadge status={v.status} />
                <span className="tabular-nums">{formatMoney(String(v.total_amount), v.currency)}</span>
                <span className="text-muted-foreground">
                  {formatDateTime(v.created_at)} · {personName(v.creator)}
                </span>
                {reason && <span className="w-full text-muted-foreground">Reason: {reason}</span>}
              </li>
            );
          })}
        </ul>
        {diff && (
          <div className="space-y-1 rounded-md bg-muted/40 p-3 text-sm">
            <p className="font-medium">Changes from the previous version</p>
            {diff.added.length + diff.removed.length + diff.changed.length === 0 && <p className="text-muted-foreground">No item changes.</p>}
            {diff.added.map((d) => (
              <p key={`a-${d}`}>+ Added: {d}</p>
            ))}
            {diff.removed.map((d) => (
              <p key={`r-${d}`}>− Removed: {d}</p>
            ))}
            {diff.changed.map((c, i) => (
              <p key={`c-${i}`}>
                ~ {c.description}: {c.field} {c.from ?? "—"} → {c.to ?? "—"}
              </p>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function QuotationEvents({ events }: { events: QuotationEventRow[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>History</CardTitle>
      </CardHeader>
      <CardContent>
        {events.length === 0 ? (
          <p className="text-sm text-muted-foreground">No history yet.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {events.map((e) => (
              <li key={e.id}>
                <span className="font-medium">
                  v{e.version_number} · {EVENT_LABELS[e.event_type] ?? e.event_type}
                </span>
                {e.event_type === "status_changed" && (
                  <span>
                    : {statusLabel(e.from_status)} → {statusLabel(e.to_status)}
                  </span>
                )}
                {e.event_type === "updated" && typeof e.details.new_total !== "undefined" && (
                  <span className="text-muted-foreground"> (total {String(e.details.old_total)} → {String(e.details.new_total)})</span>
                )}
                <span className="block text-xs text-muted-foreground">
                  {formatDateTime(e.created_at)} · {personName(e.actor)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
