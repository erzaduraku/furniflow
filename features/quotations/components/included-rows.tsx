import { cn } from "@/lib/utils";

import { MANUAL_LABELS as M } from "../labels";
import { includedRow } from "../manual";

const ORDER = ["cabinets", "countertop", "hardware", "work", "transport"] as const;

/** The five rows of the offer. Three are listed from the design; work and transport are part of the typed price. */
export function IncludedRows({ lines }: { lines: readonly string[] }) {
  return (
    <ul className="text-[15px]">
      {ORDER.map((key) => {
        const fromDesign = key === "work" || key === "transport" ? null : lines.filter((line) => includedRow(line) === key);
        return (
          <li key={key} className="flex items-start justify-between gap-3 border-b border-line-soft py-2.5 last:border-b-0">
            <div className="min-w-0">
              <p className="font-semibold">{M.rows[key]}</p>
              <p className="text-sm text-muted-foreground break-words">{fromDesign ? fromDesign.join(" · ") || "—" : key === "work" ? M.workHint : M.transportHint}</p>
            </div>
            <span className={cn("shrink-0 rounded-sm px-2 py-1 text-xs font-semibold", fromDesign ? "bg-success-soft text-success" : "bg-secondary text-secondary-foreground")}>{fromDesign ? M.fromDesign : M.byHand}</span>
          </li>
        );
      })}
    </ul>
  );
}
