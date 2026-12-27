"use client";

import { Maximize2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";

import { designButton } from "@/components/layout/design";
import { cn } from "@/lib/utils";

import { CUT_LABELS as L, materialText, PARTS_LABELS } from "../labels";
import { numberSheets, sheetTotals, type OrderSheet, type SheetGroup } from "../logic/sheets";
import { SheetSvg, type SheetPiece } from "./sheet-svg";
import { sheetStrips, stripText } from "./strip-text";
import { cutsKey, useChecks } from "./use-checks";
import { useSheets } from "./use-sheets";

const CARD = "rounded-xl border bg-card p-5";

export type PieceLabel = [pieceId: string, label: string, code: string, edges: SheetPiece["edges"]];

type Props = {
  orderId: string;
  code: string;
  groups: SheetGroup[];
  hasWorktops: boolean;
  labels: PieceLabel[];
  banding: { name: string | null; thicknessMm: number; meters: number }[];
};

export function CuttingPlan({ orderId, code, groups: input, hasWorktops, labels, banding }: Props) {
  const { groups, failed } = useSheets(input);
  const sheets = useMemo(() => (groups ? numberSheets(groups) : []), [groups]);
  const pieces = useMemo(() => new Map(labels.map(([id, label, owner, edges]) => [id, { label, own: owner === code, edges }])), [labels, code]);
  const [picked, setPicked] = useState<number | null>(null);
  const zoom = useRef<HTMLDialogElement>(null);

  if (!groups) return <p role="status" className={CARD}>{failed ? L.failed : L.computing}</p>;
  const own = (s: OrderSheet) => s.board.placements.filter((p) => pieces.get(p.pieceId)?.own).length;
  const sheet = sheets.find((s) => s.nr === picked) ?? sheets.find((s) => own(s) > 0) ?? sheets[0];
  if (!sheet) return <p className={CARD}>{L.empty}</p>;
  const { group, board } = sheet;
  const material = materialText(group.materialName, group.thickness);
  const unplaced = groups.flatMap((g) => g.unplaced).map((id) => pieces.get(id)?.label ?? id);

  return (
    <div className="space-y-[18px]">
      <section className={`${CARD} space-y-4`}>
        <div>
          <h2 className="text-base font-semibold">{L.plan}</h2>
          <p className="text-sm text-muted-foreground">{L.planHint}</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {sheets.map((s) => (
            <button
              key={s.nr}
              type="button"
              aria-pressed={s.nr === sheet.nr}
              onClick={() => setPicked(s.nr)}
              className={cn("min-h-[52px] rounded-xl border bg-card p-3 text-left hover:border-primary", s.nr === sheet.nr && "border-2 border-primary bg-teal-soft")}
            >
              <span className="block text-sm font-semibold">{L.sheet(s.nr)}</span>
              <span className="block text-[13px] text-muted-foreground">
                {materialText(s.group.materialName, s.group.thickness)} · {L.partsOf(own(s), code)}
              </span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-semibold">{L.sheetLine(sheet.nr, board.sheetLength, board.sheetWidth, material)}</span>
          <span className="flex flex-wrap items-center gap-3 text-muted-foreground">
            {L.usage(board.utilizationPct, group.kerf, group.trim)}
            <button type="button" onClick={() => zoom.current?.showModal()} className={designButton("secondary", "h-11 gap-1.5 text-foreground")}>
              <Maximize2 aria-hidden className="size-4" />
              {L.zoom}
            </button>
          </span>
        </div>
        <dialog ref={zoom} aria-label={L.svg(sheet.nr)} className="m-auto max-h-[96vh] w-[96vw] max-w-none space-y-3 rounded-xl border bg-card p-4 text-foreground backdrop:bg-black/50">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="font-semibold">{L.sheetLine(sheet.nr, board.sheetLength, board.sheetWidth, material)}</span>
            <button type="button" onClick={() => zoom.current?.close()} className={designButton("secondary", "h-11")}>
              {L.close}
            </button>
          </div>
          <SheetSvg board={board} trim={group.trim} pieces={pieces} label={L.svg(sheet.nr)} id="sheet-waste-large" className="max-h-[84vh]" />
        </dialog>
        <SheetSvg board={board} trim={group.trim} pieces={pieces} label={L.svg(sheet.nr)} id="sheet-waste" />
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[13px]">
          <Legend className="border-2 border-primary bg-teal-soft">{L.legend.own(code)}</Legend>
          <Legend className="border border-line-strong bg-card">{L.legend.others}</Legend>
          <Legend className="h-1 bg-attention">{L.legend.edge}</Legend>
          <Legend className="border border-line-strong bg-surface-2">{L.legend.waste}</Legend>
        </ul>
        {group.standard && <p className="text-[13px] text-muted-foreground">{L.standardSize(board.sheetLength, board.sheetWidth)}</p>}
        {unplaced.length > 0 && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {L.unplaced(unplaced.join(", "))}
          </p>
        )}
      </section>

      <div className="flex flex-col gap-[18px] xl:flex-row xl:items-start">
        <CutOrder key={sheet.nr} orderId={orderId} sheet={sheet} label={(id) => pieces.get(id)?.label ?? id} />
        <div className="space-y-[18px] xl:flex-[1_1_300px]">
          <section className={CARD}>
            <h2 className="mb-1 text-base font-semibold">{L.totals}</h2>
            <dl className="text-sm">
              {groups.map((g) => {
                const totals = sheetTotals(g);
                return (
                  <div key={g.key} className="border-b border-line-soft py-2">
                    <Row name={materialText(g.materialName, g.thickness)} value={L.sheets(totals.sheets)} strong />
                    <Row name={L.waste} value={L.wasteValue(totals.wasteM2, totals.wastePct)} />
                  </div>
                );
              })}
              {banding.map((b) => (
                <div key={`${b.name}-${b.thicknessMm}`} className="border-b border-line-soft py-2 last:border-b-0">
                  <Row name={PARTS_LABELS.bandingName(b.name, b.thicknessMm)} value={PARTS_LABELS.meters(b.meters)} strong />
                </div>
              ))}
            </dl>
            {hasWorktops && <p className="pt-2 text-[13px] text-muted-foreground">{L.worktops}</p>}
          </section>
          <p className="rounded-xl border border-attention bg-attention-soft p-4 text-sm text-attention-foreground">{L.labelNotice(code)}</p>
          <div className="flex flex-wrap justify-between gap-3">
            <Link href={`/production/${orderId}/plani?k=${code}`} className="inline-flex min-h-[46px] items-center rounded-lg border border-input bg-card px-5 text-[15px] font-medium hover:bg-muted">
              {L.print}
            </Link>
            <Link href={`/production/${orderId}/montimi?k=${code}`} className="inline-flex min-h-[46px] items-center rounded-lg bg-primary px-5 text-[15px] font-semibold text-primary-foreground hover:bg-primary-hover">
              {L.next}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function CutOrder({ orderId, sheet, label }: { orderId: string; sheet: OrderSheet; label: (id: string) => string }) {
  const strips = useMemo(() => sheetStrips(sheet), [sheet]);
  const { checked, setCheck } = useChecks(cutsKey(orderId, sheet.nr));
  const now = strips.find((s) => !checked.has(s.nr))?.nr;
  return (
    <section className={`${CARD} min-w-0 xl:flex-[1_1_420px]`}>
      <h2 className="text-base font-semibold">{L.order(sheet.nr)}</h2>
      <p className="mb-2 text-sm text-muted-foreground">{strips[0]?.axis === "cross" ? L.orderHintCross : L.orderHint}</p>
      <ol>
        {strips.map((s) => (
          <li key={s.nr} className="border-b border-line-soft last:border-b-0">
            <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2.5">
              <input type="checkbox" checked={checked.has(s.nr)} onChange={(e) => setCheck(s.nr, e.target.checked)} className="mt-0.5 size-[22px] shrink-0 accent-primary" />
              <span className="min-w-0 text-sm">
                <span className="flex items-center gap-2 text-[15px] font-semibold">
                  {L.strip[s.axis](s.nr, s.size)}
                  {s.nr === now && <span className="rounded-sm bg-attention-soft px-2 py-0.5 text-xs font-medium text-attention-foreground">{L.now}</span>}
                </span>
                <span className="text-muted-foreground">{stripText(s, label)}</span>
              </span>
            </label>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Row({ name, value, strong }: { name: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-3", !strong && "text-[13px] text-muted-foreground")}>
      <dt>{name}</dt>
      <dd className={cn("shrink-0 tabular-nums", strong && "font-semibold")}>{value}</dd>
    </div>
  );
}

function Legend({ className, children }: { className: string; children: string }) {
  return (
    <li className="flex items-center gap-2">
      <span aria-hidden className={cn("h-3.5 w-5 rounded-sm", className)} />
      {children}
    </li>
  );
}
