import { formatDateSq } from "@/lib/format/date-sq";
import { compare, dec, ZERO } from "@/lib/money/decimal";
import { cn } from "@/lib/utils";

import { MANUAL_LABELS as M, moneySq, OFFER_LABELS as L } from "../labels";
import { manualSummary } from "../manual";
import type { QuotationDetails } from "../queries/quotation-queries";
import { CARD } from "./quotation-editor-shared";

/** A sent or decided quotation with a typed price: what is included and what the client pays. */
export function ManualQuotationSummary({ quotation: q, downloadable }: { quotation: QuotationDetails; downloadable: boolean }) {
  const summary = manualSummary(q.items);
  const money = (v: string | null) => moneySq(v, q.currency);
  return (
    <div className="flex flex-col gap-[22px] lg:flex-row lg:items-start">
      <section aria-labelledby="included" className={cn(CARD, "min-w-0 flex-[1_1_560px] p-5")}>
        <h2 id="included" className="mb-1 text-base font-semibold">
          {M.included}
        </h2>
        <ul className="text-[15px]">
          {summary.included.map((line, i) => (
            <li key={i} className="border-b border-line-soft py-2.5 last:border-b-0">
              {line}
            </li>
          ))}
        </ul>
        {q.notes && <p className="mt-3 text-sm whitespace-pre-line">{q.notes}</p>}
        {q.internal.internalNotes && <p className="mt-2 text-sm whitespace-pre-line text-muted-foreground">{q.internal.internalNotes}</p>}
      </section>
      <section aria-labelledby="offer-total" className={cn(CARD, "flex flex-[1_1_320px] flex-col gap-3.5 p-5 lg:max-w-[380px]")}>
        <h2 id="offer-total" className="text-base font-semibold">
          {L.total}
        </h2>
        <p className="text-sm text-muted-foreground">{M.breakdown(money(summary.total), money(summary.extras))}</p>
        {compare(dec(q.discount), ZERO) > 0 && (
          <p className="text-sm">
            {L.discount}: -{money(q.discount)}
          </p>
        )}
        <div className="border-t pt-3.5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[15px] font-semibold">{L.clientTotal}</span>
            <span className="text-[26px] font-bold tabular-nums">{money(q.total)}</span>
          </div>
          <p className="mt-1 text-[13px] text-muted-foreground">{q.validUntil ? L.validUntil(formatDateSq(q.validUntil)) : L.noValidity}</p>
        </div>
        {downloadable ? (
          <a href={`/quotations/${q.id}/pdf`} className="inline-flex h-[46px] items-center justify-center rounded-xl border border-input bg-card text-[15px] font-medium hover:bg-muted">
            {L.downloadPdf}
          </a>
        ) : (
          <button type="button" disabled title={M.totalRequired} className="h-[46px] rounded-xl border border-input bg-card text-[15px] font-medium opacity-50">
            {L.downloadPdf}
          </button>
        )}
      </section>
    </div>
  );
}
