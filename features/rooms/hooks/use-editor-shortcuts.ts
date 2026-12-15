"use client";

import { useEffect } from "react";

import { closeOutline, deleteSelection, duplicateSelection, nudgeSelection, zoomBy, ZOOM_STEP } from "../editor/commands";
import { useRoomEditor } from "../store/editor-store";
import type { ToolId } from "../tools/tool-config";
import { saveRoomNow } from "./use-room-persistence";

const TOOL_KEYS: Record<string, ToolId> = { v: "select", r: "outline", w: "wall", d: "door", n: "window" };

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return Boolean(el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.closest("[role=listbox]")));
}

/** Keyboard shortcuts. Ignored while typing in a form field. */
export function useEditorShortcuts() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const s = useRoomEditor.getState();
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      if (mod && key === "s") {
        event.preventDefault();
        void saveRoomNow();
        return;
      }
      if (isTyping(event.target)) return;

      if (mod && key === "z") {
        event.preventDefault();
        if (event.shiftKey) s.redo();
        else s.undo();
      } else if (mod && key === "y") {
        event.preventDefault();
        s.redo();
      } else if (mod && key === "d") {
        event.preventDefault();
        duplicateSelection();
      } else if (mod && key === "a") {
        event.preventDefault();
        if (s.doc) s.setSelection(s.doc.obstacles.map((o) => ({ kind: "obstacle" as const, id: o.id })));
      } else if (key === "delete" || key === "backspace") {
        event.preventDefault();
        deleteSelection();
      } else if (key === "enter" && s.tool === "outline") {
        event.preventDefault();
        closeOutline();
      } else if (key === "escape") {
        if (s.interaction) s.cancelInteraction();
        else if (s.draft.length > 0) s.setDraft([]);
        else if (s.tool !== "select") s.setTool("select");
        else s.setSelection([]);
      } else if (key.startsWith("arrow")) {
        if (s.selection.length === 0) return;
        event.preventDefault();
        const step = event.shiftKey ? 100 : s.settings.snap ? s.settings.gridMm : 10;
        const delta = { arrowleft: { x: -step, y: 0 }, arrowright: { x: step, y: 0 }, arrowup: { x: 0, y: -step }, arrowdown: { x: 0, y: step } }[key];
        if (delta) nudgeSelection(delta);
      } else if (mod) {
        return;
      } else if (key === "+" || key === "=") {
        zoomBy(ZOOM_STEP);
      } else if (key === "-") {
        zoomBy(1 / ZOOM_STEP);
      } else if (key === "0" || key === "f") {
        s.fitToScreen();
      } else if (key === "g") {
        s.updateSettings({ showGrid: !s.settings.showGrid });
      } else if (key === "s") {
        s.updateSettings({ snap: !s.settings.snap });
      } else if (key === "m") {
        s.updateSettings({ showMeasurements: !s.settings.showMeasurements });
      } else if (TOOL_KEYS[key] && s.canEdit) {
        s.setTool(TOOL_KEYS[key]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
