import { zoomAt } from "../calculations/coordinates";
import { validateRoom } from "../calculations/validation";
import { DEFAULT_WALL_THICKNESS_MM } from "../calculations/walls";
import { useRoomEditor } from "../store/editor-store";
import type { Point } from "../types";
import { deleteItems, duplicateItems, moveObstaclesBy, moveRoomCorner, replaceOutline, slideOpening } from "./document-ops";

// Editor commands shared by the toolbar, keyboard shortcuts and the properties panel.

const store = () => useRoomEditor.getState();

export const ZOOM_STEP = 1.25;

export function zoomBy(factor: number) {
  const { viewport, stageSize, setViewport } = store();
  setViewport(zoomAt(viewport, { x: stageSize.width / 2, y: stageSize.height / 2 }, factor));
}

export function deleteSelection() {
  const { selection, doc, apply, setSelection, setNotice } = store();
  if (!doc || selection.length === 0) return;
  const removable = selection.filter((s) => s.kind !== "corner");
  if (removable.some((s) => s.kind === "wall") && doc.walls.length - removable.filter((s) => s.kind === "wall").length < 3) {
    setNotice("Dhoma duhet të ketë së paku 3 mure. Në vend që të fshish mure, vizato një kontur të ri.");
    return;
  }
  if (apply((d) => deleteItems(d, removable))) setSelection([]);
}

export function duplicateSelection() {
  const { selection, doc, apply, setSelection, setNotice } = store();
  if (!doc || selection.length === 0) return;
  const result = duplicateItems(doc, selection);
  if (result.doc !== doc && apply(() => result.doc, { reject: "new-issues" })) setSelection(result.selection);
  if (result.skipped > 0) setNotice("Muret nuk dyfishohen, kurse hapjet kanë nevojë për vend të lirë në mur.");
}

/** Closes the polygon being drawn and replaces the room outline with it. */
export function closeOutline(): boolean {
  const { draft, doc, apply, setDraft, setTool, setNotice, fitToScreen } = store();
  if (!doc) return false;
  if (draft.length < 3) {
    setNotice("Vendos së paku 3 kënde për ta mbyllur dhomën.");
    return false;
  }
  const thickness = doc.walls[0]?.thicknessMm ?? DEFAULT_WALL_THICKNESS_MM;
  const next = replaceOutline(doc, draft, thickness);
  const problems = validateRoom(next).filter((i) => i.key.startsWith("wall:") || i.key === "room:area" || i.key === "room:walls");
  if (problems.length > 0) {
    setNotice(`Konturi nuk u mbyll: ${problems[0].message}`);
    return false;
  }
  apply(() => next);
  setDraft([]);
  setTool("select");
  fitToScreen();
  return true;
}

/** Arrow-key nudge of the selected corners, openings and obstacles (as one undo step). */
export function nudgeSelection(delta: Point) {
  const { selection, apply } = store();
  if (selection.length === 0) return;
  apply(
    (doc) => {
      let next = doc;
      for (const item of selection) {
        if (item.kind === "corner") {
          const wall = next.walls.find((w) => w.id === item.id);
          if (wall) next = moveRoomCorner(next, item.id, { x: wall.start.x + delta.x, y: wall.start.y + delta.y });
        } else if (item.kind === "obstacle") {
          next = moveObstaclesBy(next, [item.id], delta);
        } else if (item.kind === "opening") {
          const o = next.openings.find((x) => x.id === item.id);
          const step = Math.abs(delta.x) || Math.abs(delta.y);
          const sign = delta.x > 0 || delta.y > 0 ? 1 : -1;
          if (o) next = slideOpening(next, o.id, o.offsetMm + o.widthMm / 2 + sign * step);
        }
      }
      return next;
    },
    { reject: "new-issues" },
  );
}
