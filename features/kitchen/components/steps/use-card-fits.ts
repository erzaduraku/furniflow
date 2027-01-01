import { useEffect, useMemo, useState } from "react";

import { roomContext } from "@/features/furniture/layout/collision";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import type { RoomDocument } from "@/features/rooms/types";
import { chooseKitchen } from "@/lib/kitchen/choose";
import type { FillerRules } from "@/lib/kitchen/filler-rules";
import { keptObjects, type KitchenFit, type KitchenNoFit } from "@/lib/kitchen/fit";
import type { Pins } from "@/lib/kitchen/wall-sets";
import { KITCHEN_TEMPLATES } from "@/lib/templates";

export type CardFits = ReadonlyMap<string, KitchenFit | KitchenNoFit>;

/** Every ready-made kitchen tried in this room, one after the other so that the screen never waits; `busy` while the answers are missing or those of before. */
export function useCardFits(room: RoomDocument, layout: LayoutDocument, fillers: FillerRules, pins: Pins): { fits: CardFits | null; busy: boolean } {
  const [found, setFound] = useState<{ fits: CardFits; of: object } | null>(null);
  // Cabinets and finishes do not change what fits; only the furniture that stays does.
  const kept = JSON.stringify(useMemo(() => keptObjects(roomContext(room), layout), [room, layout]));

  const walls = JSON.stringify(pins);
  const asked = useMemo(() => ({ room, kept, fillers, walls }), [room, kept, fillers, walls]);

  useEffect(() => {
    const { room, kept, fillers, walls } = asked;
    const pins: Pins = JSON.parse(walls);
    const current: LayoutDocument = { projectId: room.projectId, roomId: room.id, cabinets: [], countertops: [], objects: JSON.parse(kept) };
    const fits = new Map<string, KitchenFit | KitchenNoFit>();
    let timer = setTimeout(function next() {
      const template = KITCHEN_TEMPLATES[fits.size];
      fits.set(template.id, chooseKitchen(room, { template, pins, finishes: {}, current, fillers }).fit);
      if (fits.size === KITCHEN_TEMPLATES.length) setFound({ fits, of: asked });
      else timer = setTimeout(next);
    });
    return () => clearTimeout(timer);
  }, [asked]);

  return { fits: found?.fits ?? null, busy: found?.of !== asked };
}
