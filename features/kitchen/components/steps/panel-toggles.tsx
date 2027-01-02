import { useMemo } from "react";

import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { PANEL_LABELS as L } from "@/lib/kitchen/labels";
import { panelChoices } from "@/lib/kitchen/panels";

import { editRow } from "../../editor/actions";
import { FieldLabel } from "../wizard-ui";

/** The end panels of the selected unit, only on sides that are free, and the front of a dishwasher. */
export function PanelToggles({ layout, id, disabled }: { layout: LayoutDocument; id: string; disabled: boolean }) {
  const ctx = useLayoutEditor((s) => s.room);
  const choices = useMemo(() => (ctx ? panelChoices(ctx, layout, id) : []), [ctx, layout, id]);
  const front = choices.find((c) => c.side === "front");
  const sides = choices.filter((c) => c.side !== "front");
  const toggle = ({ side, panel }: (typeof choices)[number]) => editRow([{ type: "panel", id, side, on: !panel }]);
  return (
    <>
      {front && (
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={front.panel !== null} disabled={disabled} onChange={() => toggle(front)} className="size-4.5 accent-primary" />
          {L.front}
        </label>
      )}
      {sides.length > 0 && (
        <div role="group" aria-label={L.title}>
          <FieldLabel>{L.title}</FieldLabel>
          <div className="grid grid-cols-2 gap-2">
            {sides.map((choice) => (
              <button
                key={choice.side}
                type="button"
                aria-pressed={choice.panel !== null}
                disabled={disabled}
                onClick={() => toggle(choice)}
                className="min-h-11 rounded-lg border border-line-strong text-[15px] aria-pressed:border-2 aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-primary disabled:opacity-40"
              >
                {L.sides[choice.side === "left" ? "left" : "right"]}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
