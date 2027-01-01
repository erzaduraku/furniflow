"use client";

import Image from "next/image";
import { memo } from "react";

import type { CabinetConfig } from "@/engines/cabinet";
import { CabinetFront, Thumbnail } from "@/features/furniture/components/layout-editor/cabinet-thumbnail";
import { getCatalogObject } from "@/features/furniture/objects/catalog";
import { UPPER_ELEVATION_MM } from "@/lib/kitchen/cabinets";
import { findComponent } from "@/lib/kitchen/components";
import { DISHWASHER_ITEM, type KitchenGroup } from "@/lib/kitchen/components/groups";
import { DISHWASHER_WIDTH_MM } from "@/lib/kitchen/fittings";
import { componentConfig } from "@/lib/kitchen/cabinets";
import { itemLevel, type KitchenItem } from "@/lib/kitchen/library-item";
import type { LibraryCard } from "@/lib/kitchen/place-card";
import { savedParts } from "@/lib/kitchen/saved-components";

/** Pictures of the cards, drawn from the parts the engine makes. */

const CONFIGS = new Map<string, CabinetConfig>();
/** One configuration per size, so the engine works each one out once. */
function pictureConfig(item: KitchenItem): CabinetConfig | null {
  if ("config" in item) return item.config;
  const component = findComponent(item.componentId);
  if (!component) return null;
  const key = `card-${item.componentId}-${item.widthMm}-${item.heightMm ?? 0}`;
  const known = CONFIGS.get(key);
  if (known) return known;
  const config = componentConfig(component, key, item.widthMm, item.heightMm);
  CONFIGS.set(key, config);
  return config;
}

type Drawn = { item: KitchenItem; x: number; elevationMm: number };
const HOOD_MM = 600;
const DISHWASHER_MM = 880;

function groupDrawing({ rows, place }: KitchenGroup): Drawn[] {
  // The back of an island is not seen from the front.
  const seen = place === "island" ? rows.slice(0, 1) : rows;
  let after = 0;
  return seen.flatMap((row) => {
    let x = place === "hood" && after ? after + HOOD_MM : 0;
    const drawn = row.items.map(({ id, widthMm }): Drawn => {
      const at = { item: { componentId: id, widthMm }, x, elevationMm: row.level === "base" ? 0 : UPPER_ELEVATION_MM };
      x += widthMm;
      return at;
    });
    after = x;
    return drawn;
  });
}

const RowPicture = memo(function RowPicture({ parts }: { parts: readonly Drawn[] }) {
  const boxes = parts.map((p) => {
    const config = pictureConfig(p.item);
    return { ...p, config, width: config?.width ?? DISHWASHER_WIDTH_MM, height: config?.height ?? DISHWASHER_MM };
  });
  const from = Math.min(...boxes.map((b) => b.elevationMm));
  const top = Math.max(...boxes.map((b) => b.elevationMm + b.height)) - from;
  const width = Math.max(...boxes.map((b) => b.x + b.width));
  const pad = Math.max(width, top) * 0.03;
  return (
    <svg viewBox={`${-pad} ${-pad} ${width + 2 * pad} ${top + 2 * pad}`} className="size-full" aria-hidden>
      {boxes.map((b) => {
        const bottom = top - (b.elevationMm - from);
        return b.config ? (
          <CabinetFront key={`${b.x}-${b.elevationMm}`} config={b.config} x={b.x} bottom={bottom} />
        ) : (
          <g key={`${b.x}-${b.elevationMm}`} className="fill-surface-2 stroke-ink-2" strokeWidth={8}>
            <rect x={b.x} y={bottom - b.height} width={b.width} height={b.height - 100} />
            <path d={`M${b.x},${bottom - b.height + 110}h${b.width}`} />
          </g>
        );
      })}
    </svg>
  );
});

const Photo = ({ src }: { src: string }) => <Image src={src} alt="" width={120} height={84} draggable={false} className="h-full w-auto object-contain" />;

export function CardPicture({ card }: { card: LibraryCard }) {
  if (card.kind === "group") return <RowPicture parts={groupDrawing(card.group)} />;
  if (card.kind === "saved") return <RowPicture parts={savedParts(card.saved.items).map(({ item, atMm }) => ({ item, x: atMm, elevationMm: itemLevel(item) === "base" ? 0 : UPPER_ELEVATION_MM }))} />;
  const objectId = card.kind === "object" ? card.catalogId : "componentId" in card.item && card.item.componentId === DISHWASHER_ITEM ? DISHWASHER_ITEM : null;
  if (objectId) return <Photo src={getCatalogObject(objectId)!.thumbnail} />;
  if (card.kind === "object") return null;
  const picture = "componentId" in card.item ? findComponent(card.item.componentId)?.picture : undefined;
  const config = pictureConfig(card.item);
  return picture ? <Photo src={picture} /> : config && <Thumbnail config={config} />;
}
