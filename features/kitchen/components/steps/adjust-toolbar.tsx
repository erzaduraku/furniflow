"use client";

import type { ReactNode } from "react";

import { designButton } from "@/components/layout/design";
import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { findMaterial } from "@/features/furniture/materials/catalog";
import { FRONT_FINISHES } from "@/lib/kitchen/finishes";

import { setTool } from "../../editor/actions";
import { cancelDrag } from "../../editor/gestures";
import { useTools, type PaintMode, type Tool } from "../../editor/tools-store";
import { TOOL_LABELS as L } from "../../labels";
import { Choices, Swatch } from "../wizard-ui";

const pressed = "aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-primary";

type ToolbarProps = { disabled: boolean; help: boolean; onHelp: (help: boolean) => void; /** Switches of the view. */ children?: ReactNode };

/** The tools of the step. */
export function AdjustToolbar({ disabled, help, onHelp, children }: ToolbarProps) {
  const tool = useTools((s) => s.tool);
  const canUndo = useLayoutEditor((s) => s.past.length > 0);
  const button = (value: Tool) => (
    <button type="button" aria-pressed={tool === value} disabled={disabled && value !== "measure"} title={L.withKey(L[value], L.keys[value])} onClick={() => setTool(value)} className={designButton("secondary", pressed)}>
      {L[value]}
    </button>
  );
  const undo = () => {
    cancelDrag();
    useLayoutEditor.getState().undo();
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <div role="toolbar" aria-label={L.tools} className="flex flex-wrap gap-1.5">
        {button("select")}
        {button("add")}
        {button("measure")}
        {button("paint")}
        <button type="button" disabled={!canUndo || disabled} title={L.withKey(L.undo, L.keys.undo)} onClick={undo} className={designButton("secondary")}>
          {L.undo}
        </button>
      </div>
      {children}
      <button type="button" aria-expanded={help} aria-label={L.help} title={L.help} onClick={() => onHelp(!help)} className={designButton("secondary", "w-11.5 px-0")}>
        ?
      </button>
    </div>
  );
}

/** What belongs to the tool that is on. It stands under the drawing, so the drawing keeps its place. */
export function ToolStrip({ help, in3d }: { help: boolean; in3d: boolean }) {
  const tool = useTools((s) => s.tool);
  return (
    <>
      {tool === "paint" && <PaintBar />}
      {tool === "measure" && <p className="rounded-lg bg-surface-2 p-3 text-[13px] text-ink-2">{in3d ? L.measureOff : L.measureHint}</p>}
      {help && (
        <dl aria-label={L.help} className="grid gap-x-6 gap-y-1 rounded-lg bg-surface-2 p-4 text-sm sm:grid-cols-2">
          {L.shortcuts.map(([key, what]) => (
            <div key={key} className="flex gap-3">
              <dt className="w-36 shrink-0 font-semibold">{key}</dt>
              <dd className="text-ink-2">{what}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}

/** Colours of the paint tool, and what a click does for those without Shift and Alt keys. */
function PaintBar() {
  const { materialId, mode } = useTools((s) => s.paint);
  const catalog = useLayoutEditor((s) => s.catalog);
  const known = FRONT_FINISHES.some((f) => f.materialId === materialId);
  const taken = known ? null : findMaterial(catalog, materialId);
  const finishes = [...FRONT_FINISHES.map((f) => ({ id: f.materialId, label: f.label, color: f.color })), ...(taken ? [{ id: taken.id, label: taken.name, color: taken.color }] : [])];
  const toggle = (value: PaintMode, label: string) => (
    <button type="button" aria-pressed={mode === value} onClick={() => useTools.setState({ paint: { materialId, mode: mode === value ? "one" : value } })} className={designButton("secondary", `h-11 text-sm ${pressed}`)}>
      {label}
    </button>
  );
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg bg-surface-2 p-3">
      <Choices
        label={L.paint}
        value={materialId}
        onChange={(id) => useTools.setState({ paint: { materialId: id, mode: mode === "pick" ? "one" : mode }, message: null })}
        options={finishes.map((f) => ({ value: f.id, title: f.label, label: <><Swatch color={f.color} className="size-6" /><span className="sr-only">{f.label}</span></> }))}
        itemClassName="size-11 rounded-full px-0"
      />
      {toggle("same", L.paintSame)}
      {toggle("pick", L.paintPick)}
      <p className="text-[13px] text-muted-foreground">{L.paintHint}</p>
    </div>
  );
}
