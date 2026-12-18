"use client";

import { useEffect } from "react";

import { selectIsPlacing, useLayoutEditor, type LayoutTool } from "./layout-store";
import { useViewer } from "../visualization/viewer-store";
import { saveLayoutNow } from "./use-layout-persistence";

const TOOL_KEYS: Record<string, LayoutTool> = { v: "select", m: "move", r: "rotate" };

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return Boolean(el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.closest("[role=listbox]")));
}

/**
 * Ctrl+S save, Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y undo/redo, Ctrl+D duplicate, Delete, Esc, V/M/R tools,
 * Q/E rotate ±90°, G grid, S snapping, arrows move 10 mm (Shift: 100 mm). Ignored while typing.
 */
export function useLayoutShortcuts() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Presentation and walkthrough use their own keys (WASD, arrows) and never edit the layout.
      if (useViewer.getState().mode !== "design") return;
      const s = useLayoutEditor.getState();
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      if (mod && key === "s") {
        event.preventDefault();
        void saveLayoutNow();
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
        s.duplicateSelected();
      } else if (mod) {
        return;
      } else if (key === "delete" || key === "backspace") {
        event.preventDefault();
        s.deleteSelected();
      } else if (key === "escape") {
        if (s.interaction) s.cancelDrag();
        else if (selectIsPlacing(s)) s.cancelPlacing();
        else s.clearMaterialSelection();
      } else if (TOOL_KEYS[key]) {
        s.setTool(TOOL_KEYS[key]);
      } else if (key === "q" || key === "e") {
        s.rotateSelected(key === "q" ? -90 : 90);
      } else if (key === "g") {
        s.updateSettings({ showGrid: !s.settings.showGrid });
      } else if (key === "s") {
        s.updateSettings({ snap: { enabled: !s.settings.snap.enabled } });
      } else if (key.startsWith("arrow") && s.selection) {
        event.preventDefault();
        const step = event.shiftKey ? 100 : 10;
        const [dx, dy] = key === "arrowleft" ? [-step, 0] : key === "arrowright" ? [step, 0] : key === "arrowup" ? [0, -step] : [0, step];
        s.nudgeSelected(dx, dy);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
