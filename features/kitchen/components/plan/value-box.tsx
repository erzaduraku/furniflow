"use client";

import { DIRECT_LABELS } from "@/lib/kitchen/labels";
import { cn } from "@/lib/utils";

import { useTools, type Carried } from "../../editor/tools-store";
import { ADD_LABELS, TOOL_LABELS as L } from "../../labels";

/** The small box by the pointer: the size or the place while dragging, the typed number, or why it is not possible. */
export function ValueBox() {
  const gesture = useTools((s) => s.gesture);
  const carried = useTools((s) => s.carried);
  if (carried) return <CarriedBox {...carried} />;
  if (!gesture) return null;
  const { drag, plan, outcome, landing, pointer, typed, released } = gesture;
  const sized = drag.kind === "width" || drag.kind === "height";
  const value = plan.valueMm === null ? null : drag.kind === "height" ? DIRECT_LABELS.overWorktop(plan.valueMm) : DIRECT_LABELS.cm(plan.valueMm);
  const text = typed ? `${typed} cm` : sized ? value : landing?.text;
  const reason = released ? null : outcome.reason;
  if (!text && !reason) return null;
  return (
    <div
      style={{ left: pointer.x + 18, top: pointer.y + 18 }}
      className={cn("pointer-events-none fixed z-50 max-w-64 rounded-lg border bg-card px-3 py-1.5 text-sm shadow-md", reason ? "border-destructive" : landing ? "border-success" : "border-primary")}
    >
      {text && <p className={cn("font-semibold", reason ? "text-destructive" : landing && !sized ? "text-success" : "text-primary")}>{text}</p>}
      {reason && <p className="text-destructive">{reason}</p>}
      {sized && !reason && <p className="text-xs text-muted-foreground">{L.typeHint}</p>}
    </div>
  );
}

/** The card on its way to the wall. */
function CarriedBox({ name, pointer, refused, over }: Carried) {
  return (
    <div style={{ left: pointer.x + 18, top: pointer.y + 18 }} className={cn("pointer-events-none fixed z-50 max-w-64 rounded-lg border bg-card px-3 py-1.5 text-sm shadow-md", refused ? "border-destructive" : over ? "border-success" : "border-primary")}>
      <p className={cn("font-semibold", refused ? "text-destructive" : over ? "text-success" : "text-primary")}>{name}</p>
      {refused ? <p className="text-destructive">{refused}</p> : !over && <p className="text-xs text-muted-foreground">{ADD_LABELS.dropOnWall}</p>}
    </div>
  );
}
