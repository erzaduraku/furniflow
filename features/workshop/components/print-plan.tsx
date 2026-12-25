"use client";

import { useMemo } from "react";

import { CUT_LABELS as L, materialText } from "../labels";
import { numberSheets, type SheetGroup } from "../logic/sheets";
import type { PieceLabel } from "./cutting-plan";
import { SheetSvg } from "./sheet-svg";
import { sheetStrips, stripText } from "./strip-text";
import { useSheets } from "./use-sheets";

/** One page per sheet: the plan and its cut order. */
export function PrintPlan({ code, groups: input, labels }: { code: string | null; groups: SheetGroup[]; labels: PieceLabel[] }) {
  const { groups, failed } = useSheets(input);
  const pieces = useMemo(() => new Map(labels.map(([id, label, owner, edges]) => [id, { label, own: owner === code, edges }])), [labels, code]);
  if (!groups) return <p role="status">{failed ? L.failed : L.computing}</p>;
  return numberSheets(groups).map((sheet) => (
    <section key={sheet.nr} className="space-y-3 not-last:break-after-page">
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <h2 className="font-semibold">{L.sheetLine(sheet.nr, sheet.board.sheetLength, sheet.board.sheetWidth, materialText(sheet.group.materialName, sheet.group.thickness))}</h2>
        <span>{L.usage(sheet.board.utilizationPct, sheet.group.kerf, sheet.group.trim)}</span>
      </div>
      <SheetSvg board={sheet.board} trim={sheet.group.trim} pieces={pieces} label={L.svg(sheet.nr)} id={`waste-${sheet.nr}`} className="max-h-[120mm]" />
      <ol className="columns-2 gap-6 text-xs">
        {sheetStrips(sheet).map((s) => (
          <li key={s.nr} className="mb-1.5 break-inside-avoid">
            <span className="font-semibold">☐ {L.strip[s.axis](s.nr, s.size)}</span> {stripText(s, (id) => pieces.get(id)?.label ?? id)}
          </li>
        ))}
      </ol>
    </section>
  ));
}
