/*
 * The two lines on the white card of each stop, from the published design (pure). Materials and hardware come from
 * `kitchenLook`, so they are the ones the quotation names. A line is left out when the design does not say it.
 */

import { roomContext } from "@/features/furniture/layout/collision";
import { boxCenter, cabinetBox } from "@/features/furniture/layout/placement";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";
import type { MaterialCatalog } from "@/features/furniture/materials/catalog";
import { objectBox, objectsOf } from "@/features/furniture/layout/objects";
import { dot, sub, wallDirection } from "@/features/rooms/calculations/geometry";
import type { Point, RoomDocument, Wall } from "@/features/rooms/types";
import { kindOf } from "@/lib/kitchen/cabinets";
import { kitchenLook, type KitchenLook } from "@/lib/kitchen/look";
import { wallLetter } from "@/lib/kitchen/room-shapes";
import { kitchenShape, kitchenSummary } from "@/lib/kitchen/summary";

import { STOP_LINES as L } from "./labels";
import { buildStopScene, distanceToSegment } from "./stops";
import type { StopKey } from "./types";

/** From here on the hob counts as "far from the door". */
const FAR_MM = 1500;
/** A cabinet centre this close to its wall stands against it. */
const AGAINST_WALL_MM = 700;
const WALL_END_MM = 900;

const metres = (mm: number) => (mm / 1000).toFixed(2);
const lines = (...values: (string | null | false | undefined)[]) => values.filter((v): v is string => !!v);
const sentence = (parts: string[]) => (parts.length > 0 ? `${parts[0][0].toLocaleUpperCase("sq")}${parts[0].slice(1)}${parts.slice(1).map((p) => `, ${p}`).join("")}.` : null);

function roomSize(doc: RoomDocument): string {
  const span = (values: number[]) => Math.max(...values) - Math.min(...values);
  return `${metres(span(doc.walls.map((w) => w.start.x)))} × ${metres(span(doc.walls.map((w) => w.start.y)))} m`;
}

/** The wall a point stands against, and how far along it. */
function wallOf(point: Point, walls: Wall[]): { wall: Wall; along: number; length: number } | null {
  const near = walls.map((wall) => ({ wall, distance: distanceToSegment(point, wall.start, wall.end) })).sort((a, b) => a.distance - b.distance)[0];
  if (!near || near.distance > AGAINST_WALL_MM) return null;
  const { start, end } = near.wall;
  return { wall: near.wall, along: dot(sub(point, start), wallDirection(near.wall)), length: Math.hypot(end.x - start.x, end.y - start.y) };
}

function cornerLines(doc: RoomDocument, layout: LayoutDocument, look: KitchenLook): string[] {
  const centre = (kind: ReturnType<typeof kindOf>): Point | null => {
    const cabinet: PlacedCabinet | undefined = layout.cabinets.find((c) => kindOf(c.config) === kind);
    return cabinet ? boxCenter(cabinetBox(cabinet)) : null;
  };
  const sink = centre("sink");
  const hob = centre("hob") ?? centre("cooktop");
  const freestanding = objectsOf(layout).find((o) => o.catalogId.startsWith("frigorifer"));
  const fridgeBox = freestanding ? objectBox(freestanding) : null;
  const fridge = centre("fridge") ?? (fridgeBox && boxCenter(fridgeBox));
  const sinkWall = sink && wallOf(sink, doc.walls);
  const atWindow = sinkWall && doc.openings.some((o) => o.type === "window" && o.wallId === sinkWall.wall.id && sinkWall.along >= o.offsetMm && sinkWall.along <= o.offsetMm + o.widthMm);
  const doors = buildStopScene(doc, layout).doors;
  const farHob = hob && doors.length > 0 && doors.every((d) => Math.hypot(d.point.x - hob.x, d.point.y - hob.y) >= FAR_MM);
  const fridgeWall = fridge && wallOf(fridge, doc.walls);
  const atEnd = fridgeWall && Math.min(fridgeWall.along, fridgeWall.length - fridgeWall.along) <= WALL_END_MM;

  return lines(
    sentence(lines(atWindow && L.sinkAtWindow, farHob && L.hobFarFromDoor)),
    fridgeWall && (atEnd ? L.fridgeAtEnd : L.fridgeAt)(wallLetter(doc.walls, fridgeWall.wall.id)),
    look.runner && `${L.runners}: ${look.runner}`,
    look.hinge && `${L.hinges}: ${look.hinge}`,
  ).slice(0, 2);
}

function handleLine(look: KitchenLook): string | null {
  if (!look.handle) return null;
  if (look.handle.style === "gola") return look.runner ? L.gola.drawers : L.gola.doors;
  return look.handle.style === "push" ? L.push : `${L.handle}: ${look.handle.text}`;
}

function countLine(layout: LayoutDocument): string | null {
  const { base, uppers, tall } = kitchenSummary(layout);
  const boxes = lines(base > 0 && L.below(base), uppers > 0 && L.above(uppers), tall > 0 && L.tall(tall));
  if (boxes.length === 0) return null;
  const appliances = layout.cabinets.some((c) => ["sink", "hob", "cooktop", "oven", "fridge"].includes(kindOf(c.config)));
  const rest = lines(layout.countertops.length > 0 && L.andTop, appliances && L.andAppliances);
  const all = [...boxes, ...rest];
  return `${all.slice(0, -1).join(", ")}${all.length > 1 ? " dhe " : ""}${all.at(-1)}.`;
}

export function buildStopLabels(doc: RoomDocument, layout: LayoutDocument, catalog: MaterialCatalog): Record<StopKey, string[]> {
  const look = kitchenLook(layout, catalog);
  const { worktopM } = kitchenSummary(layout);
  const fronts = look.front && `${L.fronts}: ${look.front}${look.uppers && look.uppers !== look.front ? ` · ${L.uppers} ${look.uppers}` : ""}`;
  return {
    door: [L.entering, `${L.shape[kitchenShape(roomContext(doc), layout)]} · ${roomSize(doc)}`],
    table: lines(objectsOf(layout).some((o) => o.catalogId.startsWith("tavoline")) ? L.seated : L.middle, fronts),
    counter: lines(look.countertop && `${L.countertop}: ${look.countertop}${worktopM > 0 ? `, ${worktopM.toFixed(2)} m` : ""}`, handleLine(look)),
    corner: cornerLines(doc, layout, look),
    overview: lines(countLine(layout), L.ask),
  };
}
