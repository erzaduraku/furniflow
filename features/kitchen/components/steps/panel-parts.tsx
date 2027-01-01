"use client";

import { useState } from "react";

import { designButton } from "@/components/layout/design";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { FRONT_FINISHES } from "@/lib/kitchen/finishes";
import { parseSize } from "@/lib/kitchen/direct";
import { LIFT_STEP_MM, worktopTop } from "@/lib/kitchen/upper-row";

import { duplicate, editRow, remove, shift } from "../../editor/actions";
import { useTools } from "../../editor/tools-store";
import { ADJUST_LABELS, TOOL_LABELS as L } from "../../labels";
import { Choices, FieldLabel, Swatch } from "../wizard-ui";

/** Parts the panels of one cabinet and of a group share. */

const COLORS = ["white", "grey", "oak", "sage"];
const COPIES = [2, 3, 4];

export function ColorChoice({ value, disabled, onChange }: { value: string | null; disabled: boolean; onChange: (materialId: string) => void }) {
  return (
    <Choices
      label={ADJUST_LABELS.color}
      value={value}
      disabled={disabled}
      onChange={onChange}
      options={FRONT_FINISHES.filter((f) => COLORS.includes(f.id)).map((f) => ({ value: f.materialId, title: f.label, label: <><Swatch color={f.color} className="size-6" /><span className="sr-only">{f.label}</span></> }))}
      itemClassName="size-11 rounded-full px-0"
    />
  );
}

/** The same as dragging the cabinets along their row. */
export function PlaceButtons({ ids }: { ids: readonly string[] }) {
  return (
    <div>
      <FieldLabel>{L.place}</FieldLabel>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => shift(ids, -1)} className={designButton("secondary", "h-11")}>
          {L.left}
        </button>
        <button type="button" onClick={() => shift(ids, 1)} className={designButton("secondary", "h-11")}>
          {L.right}
        </button>
      </div>
    </div>
  );
}

export function CopyAndRemove({ ids, copyable }: { ids: readonly string[]; copyable: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {copyable && (
        <div className="flex gap-1">
          <button type="button" title={L.withKey(ADJUST_LABELS.duplicate, L.keys.duplicate)} onClick={() => duplicate(ids)} className={designButton("secondary", "px-4")}>
            {ADJUST_LABELS.duplicate}
          </button>
          {COPIES.map((n) => (
            <button key={n} type="button" aria-label={L.copies(n)} title={L.copies(n)} onClick={() => duplicate(ids, n)} className={designButton("secondary", "min-w-11 px-2 text-sm")}>
              ×{n}
            </button>
          ))}
        </div>
      )}
      <button type="button" title={L.withKey(ADJUST_LABELS.remove, L.keys.remove)} onClick={() => remove(ids)} className={designButton("secondary", "px-4")}>
        {ADJUST_LABELS.remove}
      </button>
    </div>
  );
}

/** Height of the whole upper row over the worktop, in centimetres. */
export function RowHeight({ id, layout, disabled }: { id: string; layout: LayoutDocument; disabled: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const top = worktopTop(layout);
  const now = (layout.cabinets.find((c) => c.id === id)?.placement.elevationMm ?? top) - top;
  const set = (mm: number) => mm !== now && editRow([{ type: "lift", id, elevationMm: Math.round(top + mm) }]);
  const commit = () => {
    const mm = draft === null ? null : parseSize(draft);
    setDraft(null);
    if (mm !== null) set(mm);
  };
  const step = (by: number, label: string, sign: string) => (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={() => set(now + by)} className={designButton("secondary", "h-11 w-11 px-0")}>
      {sign}
    </button>
  );
  return (
    <div>
      <label htmlFor={`height-${id}`} className="mb-2 block text-[13px] font-semibold text-ink-2">
        {L.height}
      </label>
      <div className="flex gap-2">
        {step(-LIFT_STEP_MM, L.lower, "−")}
        <input
          id={`height-${id}`}
          inputMode="decimal"
          autoComplete="off"
          disabled={disabled}
          value={draft ?? String(now / 10).replace(".", ",")}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          onBlur={commit}
          className="h-11 w-24 rounded-lg border border-line-strong bg-card px-3 text-center text-[15px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:bg-surface-2"
        />
        {step(LIFT_STEP_MM, L.higher, "+")}
      </div>
      <p className="mt-1 text-[13px] text-muted-foreground">{L.heightHint}</p>
    </div>
  );
}

/** For screens without a Shift key: every tap adds a cabinet to the selection. */
export function AddToSelection() {
  const adding = useTools((s) => s.adding);
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm">
      <input type="checkbox" checked={adding} onChange={(e) => useTools.setState({ adding: e.target.checked })} className="size-4.5 accent-primary" />
      {L.addMore}
    </label>
  );
}

/** Why the last change was not possible, or what came of it. */
export function PanelMessage() {
  const message = useTools((s) => s.message);
  if (!message) return null;
  return message.tone === "refused" ? (
    <p role="alert" className="rounded-lg bg-attention-soft px-3 py-2 text-[13px] text-attention-foreground">
      {message.text}
    </p>
  ) : (
    <p role="status" className="rounded-lg bg-info-soft px-3 py-2 text-[13px] text-info">
      {message.text}
    </p>
  );
}
