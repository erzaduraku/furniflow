"use client";

import { useEffect, useRef } from "react";

import { useLayoutEditor } from "@/features/furniture/editor/layout-store";

import { duplicate, remove, select, setTool, shift } from "./actions";
import { cancelCarry } from "./carry";
import { cancelDrag, commitTyped, isDragging, typeKey, typingGesture } from "./gestures";
import { useTools } from "./tools-store";

const isField = (el: HTMLElement | null) => Boolean(el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)));
const isControl = (el: HTMLElement | null) => Boolean(el?.closest("button, a, summary"));
const isDialog = (el: HTMLElement | null) => Boolean(el?.closest("[role=dialog], [role=alertdialog]"));

/**
 * Space select, A add, T measure, B paint, Ctrl+Z / Ctrl+Y, Ctrl+D, Delete, Esc, arrows change the place, digits and Enter set
 * the size that was dragged. The professional editor has its own keys (`use-layout-shortcuts`) and is never open here.
 */
export function useKitchenShortcuts(selected: readonly string[]) {
  const marked = useRef(selected);
  useEffect(() => {
    marked.current = selected;
  }, [selected]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (isField(target) || isDialog(target) || e.altKey) return;
      const key = e.key.toLowerCase();
      const ids = marked.current;
      const { undo, redo } = useLayoutEditor.getState();
      const run = (action: () => unknown) => {
        e.preventDefault();
        action();
      };

      if (e.ctrlKey || e.metaKey) {
        if (isDragging() || useTools.getState().carried) return;
        if (key === "z") run(() => (cancelDrag(), e.shiftKey ? redo() : undo()));
        else if (key === "y") run(() => (cancelDrag(), redo()));
        else if (key === "d") run(() => ids.length && duplicate(ids));
        return;
      }
      if (typeKey(e.key)) return e.preventDefault();
      if (key === "enter" && typingGesture()?.typed) return run(commitTyped);
      if (key === "escape") {
        if (useTools.getState().carried) return run(cancelCarry);
        if (useTools.getState().gesture) return run(cancelDrag);
        if (useTools.getState().tool !== "select") return run(() => setTool("select"));
        return select([]);
      }
      if (isDragging() || useTools.getState().carried) return;
      // Backspace only corrects a typed size: one press too many must not cost a cabinet.
      if (key === "delete") run(() => remove(ids));
      else if (key === "a") run(() => setTool("add"));
      else if (key === "t") run(() => setTool("measure"));
      else if (key === "b") run(() => setTool("paint"));
      else if (isControl(target)) return;
      else if (key === " " && !e.defaultPrevented) run(() => useTools.getState().tool !== "select" && setTool("select"));
      else if ((key === "arrowleft" || key === "arrowright") && ids.length) run(() => shift(ids, key === "arrowleft" ? -1 : 1));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
