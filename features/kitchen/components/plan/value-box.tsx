"use client";

import { DIRECT_LABELS } from "@/lib/kitchen/labels";
import { cn } from "@/lib/utils";

import { useTools } from "../../editor/tools-store";
import { TOOL_LABELS as L } from "../../labels";

/** The small box by the pointer: the size or the place while dragging, the typed number, or why it is not possible. */
export function ValueBox() {
  const gesture = useTools((s) => s.gesture);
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
