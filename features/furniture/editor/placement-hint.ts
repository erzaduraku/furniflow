import { normalizeDegrees, projectOnWall, wallLength } from "@/features/rooms/calculations/geometry";

import type { RoomContext } from "../layout/collision";
import { boxCenter, cabinetBox, cabinetExtents } from "../layout/placement";
import type { PlacedCabinet } from "../layout/types";

/*
 * The short floating hint shown while a cabinet is placed or dragged ("Ngjitet te muri C · 0 mm"). Pure.
 */

/** Walls further than this from the cabinet's back are not mentioned. */
const HINT_REACH_MM = 600;

const sameRotation = (a: number, b: number) => {
  const d = Math.abs(normalizeDegrees(a) - normalizeDegrees(b));
  return Math.min(d, 360 - d) < 0.5;
};

/** The wall the cabinet's back faces and the gap between them, if a wall is within reach. */
export function nearestWallGap(ctx: RoomContext, cabinet: PlacedCabinet): { wallId: string; gapMm: number } | null {
  const { width, depth } = cabinetExtents(cabinet.config);
  const center = boxCenter(cabinetBox(cabinet));
  let best: { wallId: string; gapMm: number } | null = null;
  for (const f of ctx.frames) {
    if (!sameRotation(f.rotationDeg, cabinet.placement.rotationDeg)) continue;
    const { along, inward } = projectOnWall(f.wall, center, ctx.orient);
    if (along < -width / 2 || along > wallLength(f.wall) + width / 2) continue;
    const gap = inward - depth / 2;
    if (gap < -1 || gap > HINT_REACH_MM) continue;
    if (!best || gap < best.gapMm) best = { wallId: f.wall.id, gapMm: Math.max(0, Math.round(gap)) };
  }
  return best;
}

/** Albanian hint text; `wallLabel` maps a wall ID to the label shown in the room (A, B, C…). */
export function placementHintText(ctx: RoomContext, cabinet: PlacedCabinet, wallLabel: (id: string) => string, blocked: boolean): string {
  if (blocked) return "Nuk mund të vendoset këtu";
  const wall = nearestWallGap(ctx, cabinet);
  if (!wall) return "Pozicion i lirë";
  return `Ngjitet te muri ${wallLabel(wall.wallId)} · ${wall.gapMm} mm`;
}
