import { ROOM_TYPES } from "@/lib/validation/room";

import type { RoomType } from "./types";

export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  kitchen: "Kitchen",
  bathroom: "Bathroom",
  bedroom: "Bedroom",
  living_room: "Living room",
  dining_room: "Dining room",
  office: "Office",
  hallway: "Hallway",
  wardrobe: "Wardrobe / walk-in",
  other: "Other",
};

export const ROOM_TYPE_ITEMS = ROOM_TYPES.map((value) => ({ value, label: ROOM_TYPE_LABELS[value] }));

/** 12_500_000 mm² → "12.50 m²". */
export const formatArea = (mm2: number) => `${(mm2 / 1_000_000).toFixed(2)} m²`;

/** 4200 → "4 200 mm". */
export const formatMm = (mm: number) => `${Math.round(mm).toLocaleString("en-US").replace(/,/g, " ")} mm`;
