import type { FitChange } from "@/lib/kitchen/fit-changes";

import { KITCHEN_LABELS as L } from "../../labels";

type Props = { changes: FitChange[]; /** The kitchen came from a ready-made one. */ fitted: boolean; disabled: boolean; onRevert: (change: FitChange) => void };

/** "Çfarë ndryshoi që të hyjë", with the way back where there is one. */
export function KitchenChanges({ changes, fitted, disabled, onRevert }: Props) {
  return (
    <div className="mt-4 border-t pt-4">
      <h3 className="font-semibold">{L.changed}</h3>
      {changes.length === 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">{fitted ? L.unchanged : L.noRecord}</p>
      ) : (
        <ul className="divide-y">
          {changes.map((c) => (
            <li key={c.id} className="flex items-start gap-2.5 py-2.5">
              <span aria-hidden className="mt-0.5 size-4.5 shrink-0 rounded border-2 border-attention bg-attention-soft" />
              <span className="min-w-0 flex-1 text-sm">
                <span className="block font-semibold">{c.title}</span>
                <span className="block text-muted-foreground">{c.reason}</span>
              </span>
              {c.revert && !disabled && (
                <button type="button" onClick={() => onRevert(c)} className="min-h-11 text-[13px] font-semibold text-primary">
                  {L.revert}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
