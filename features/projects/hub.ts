// Project hub: the six journey steps with their one-line summaries and links. Pure, tested.

import { formatDateSq, formatDateTimeSq } from "@/lib/format/date-sq";

import { kitchenPath, stepPath } from "@/features/kitchen/steps";
import type { KitchenShape } from "@/lib/templates/types";

import { stepState, type Journey, type StepState } from "./journey";
import { HUB_LABELS as L, JOURNEY_STEP_LABELS } from "./labels";

export type HubRoom = { id: string; name: string; roomType: string; cabinetCount: number; ceilingMm: number; widthMm: number; depthMm: number };

export type HubFacts = {
  projectId: string;
  isAdmin: boolean;
  /** Kitchens are made in the step-by-step flow. */
  isKitchen?: boolean;
  rooms: HubRoom[];
  furnitureCount: number;
  kitchenShape?: KitchenShape | null;
  measurementAt: string | null;
  quotation: { id: string; number: string; version: number; total: string } | null;
  latestReview: { number: number; status: string; publishedAt: string; decidedAt: string | null } | null;
  order: { id: string; stageLabel: string } | null;
  installationAt: string | null;
};

export type HubStep = { label: string; state: StepState; summary: string; href: string | null };

const metres = (mm: number) => (mm / 1000).toFixed(2);

/** Bounding box of wall start/end points (mm). */
export function roomSize(walls: readonly { start_x_mm: number; start_y_mm: number; end_x_mm: number; end_y_mm: number }[]): { widthMm: number; depthMm: number } {
  if (walls.length === 0) return { widthMm: 0, depthMm: 0 };
  const xs = walls.flatMap((wall) => [wall.start_x_mm, wall.end_x_mm]);
  const ys = walls.flatMap((wall) => [wall.start_y_mm, wall.end_y_mm]);
  return { widthMm: Math.max(...xs) - Math.min(...xs), depthMm: Math.max(...ys) - Math.min(...ys) };
}

/** Shape of a kitchen from the directions its floor cabinets face; opposite rows are an island and its wall row. */
export function kitchenShapeOf(rotations: readonly number[]): KitchenShape | null {
  const facing = [...new Set(rotations.map((deg) => ((Math.round(deg / 90) % 4) + 4) % 4))];
  if (facing.length === 0) return null;
  if (facing.length === 1) return "row";
  if (facing.length > 2) return "u";
  return Math.abs(facing[0] - facing[1]) === 2 ? "island" : "l";
}

export const isKitchenProject = (projectType: string | null | undefined, firstRoomType: string | undefined) => projectType === "kitchen" || firstRoomType === "kitchen";

/** The kitchen of the project; with more than one, the first that has cabinets, as in the client's film. */
export function kitchenRoomOf<T extends Pick<HubRoom, "roomType" | "cabinetCount">>(rooms: readonly T[]): T | null {
  const kitchens = rooms.filter((r) => r.roomType === "kitchen");
  return kitchens.find((r) => r.cabinetCount > 0) ?? kitchens[0] ?? null;
}

type DesignFacts = Pick<HubFacts, "projectId" | "rooms" | "isKitchen">;

const mainRoom = ({ isKitchen, rooms }: Pick<HubFacts, "rooms" | "isKitchen">) => (isKitchen ? (kitchenRoomOf(rooms) ?? rooms.find((r) => r.cabinetCount > 0)) : null) ?? rooms[0];

export function measureHref(facts: Pick<HubFacts, "projectId" | "isKitchen">): string {
  return `/projects/${facts.projectId}/${facts.isKitchen ? "kitchen" : "rooms"}`;
}

/** The professional 3D editor of the project's room. */
export function editorHref(facts: DesignFacts): string {
  const room = mainRoom(facts);
  return room ? `/projects/${facts.projectId}/rooms/${room.id}/furniture` : `/projects/${facts.projectId}/rooms`;
}

/** Where the design goes on: every kitchen in the step-by-step flow, the rest in the editor. */
export function designHref(facts: DesignFacts): string {
  if (!facts.isKitchen) return editorHref(facts);
  const kitchen = kitchenRoomOf(facts.rooms);
  if (kitchen) return stepPath(facts.projectId, kitchen.id, kitchen.cabinetCount > 0 ? "rregullo" : "kuzhina");
  // Furniture in a room of another type cannot be opened in the kitchen steps.
  return facts.rooms.some((r) => r.cabinetCount > 0) ? editorHref(facts) : kitchenPath(facts.projectId);
}

export function buildHubSteps(journey: Journey, facts: HubFacts): HubStep[] {
  const s = L.summaries;
  const room = mainRoom(facts);
  const review = facts.latestReview;

  const summaries: string[] = [
    room && room.widthMm > 0
      ? s.room(metres(room.widthMm), metres(room.depthMm), metres(room.ceilingMm))
      : facts.measurementAt
        ? s.measurementAt(formatDateTimeSq(facts.measurementAt))
        : s.noMeasurement,
    facts.furnitureCount > 0 ? [facts.kitchenShape && s.shapes[facts.kitchenShape], s.units(facts.furnitureCount)].filter(Boolean).join(" · ") : s.noFurniture,
    facts.quotation ? s.quotation(facts.quotation.number, facts.quotation.version, facts.quotation.total) : L.notYet,
    review?.status === "approved"
      ? s.approved(formatDateSq(review.decidedAt ?? review.publishedAt))
      : review?.status === "awaiting_approval"
        ? s.awaiting(review.number)
        : review?.status === "changes_requested"
          ? s.changesRequested
          : L.notYet,
    facts.order ? facts.order.stageLabel : L.notYet,
    facts.installationAt ? s.installationAt(formatDateSq(facts.installationAt)) : L.notYet,
  ];

  const id = facts.projectId;
  const hrefs: (string | null)[] = [
    measureHref(facts),
    designHref(facts),
    facts.quotation ? `/quotations/${facts.quotation.id}` : facts.isAdmin ? `/quotations/new?project=${id}` : null,
    `/projects/${id}/client`,
    facts.order ? `/production/${facts.order.id}` : null,
    facts.order ? `/production/${facts.order.id}` : null,
  ];

  return JOURNEY_STEP_LABELS.map((label, index) => {
    const state = stepState(journey, index);
    const summary = summaries[index] ?? L.notYet;
    return {
      label,
      state,
      // The current step says so, unless there is a concrete fact to show (e.g. a planned date).
      summary: state === "current" && summary === L.notYet ? L.currentStep : summary,
      href: hrefs[index] ?? null,
    };
  });
}
