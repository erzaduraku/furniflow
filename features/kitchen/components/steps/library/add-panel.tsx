"use client";

import { useEffect, useState, type ReactNode } from "react";

import { designButton } from "@/components/layout/design";
import { matchesSearch } from "@/features/furniture/editor/library-filter";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { OBJECT_CATALOG } from "@/features/furniture/objects/catalog";
import { KITCHEN_COMPONENTS, ROW_HEIGHTS_MM } from "@/lib/kitchen/components";
import { DISHWASHER_ITEM, KITCHEN_GROUPS } from "@/lib/kitchen/components/groups";
import { inUpperRow } from "@/lib/kitchen/library-item";
import type { LibraryCard } from "@/lib/kitchen/place-card";

import { setTool } from "../../../editor/actions";
import { cardOf, itemCard, loadRecent, useLibrary } from "../../../editor/library";
import { ADD_LABELS as L } from "../../../labels";
import { Choices, FieldLabel } from "../../wizard-ui";
import { PanelMessage } from "../panel-parts";
import { CardBox, ComponentCard } from "./card";
import { OwnCard } from "./own-cards";

type Section = keyof typeof L.section;
const SECTIONS = Object.keys(L.section) as Section[];
/** Appliances that stand on their own; the others come with their cabinet. */
const FREE_APPLIANCES = ["frigorifer-60", "frigorifer-70", "frigorifer-amerikan", "verore-15", "verore-30", "verore-60", "lavatrice-60", "aspirator-tavani-90"];

const objectCard = (catalogId: string, name: string): LibraryCard => ({ kind: "object", catalogId, name });
const APPLIANCES = [itemCard(DISHWASHER_ITEM, 600)!, ...OBJECT_CATALOG.filter((o) => FREE_APPLIANCES.includes(o.id)).map((o) => objectCard(o.id, o.name))];
const DECOR = OBJECT_CATALOG.filter((o) => o.category === "furniture" || o.category === "decor" || o.category === "lighting").map((o) => objectCard(o.id, o.name));

const Cards = ({ children }: { children: ReactNode }) => <ul className="grid grid-cols-2 gap-2">{children}</ul>;

type Props = { layout: LayoutDocument; /** The wall (or "island") looked at now. */ view: string | null; onAdded: () => void };

/** "Shto": everything that can go into the kitchen, as cards. */
export function AddPanel({ layout, view, onAdded }: Props) {
  const own = useLibrary((s) => s.own);
  const recent = useLibrary((s) => s.recent);
  const [query, setQuery] = useState("");
  const [section, setSection] = useState<Section>("groups");
  const [rowHeight, setRowHeight] = useState<number>(ROW_HEIGHTS_MM[0]);
  useEffect(() => void loadRecent(), []);

  const searching = query.trim() !== "";
  const common = { view, onAdded };
  const found = (name: string, of: Section) => matchesSearch(`${name} ${L.section[of]}`, query);
  // The first upper cabinet sets the height of the row; later ones follow it.
  const noUppers = !layout.cabinets.some((c) => inUpperRow(c) && c.config.height >= ROW_HEIGHTS_MM[0] / 2);

  const plain = (cards: readonly LibraryCard[], of: Section) => cards.filter((c) => found(c.name, of)).map((c) => <CardBox key={c.name} card={c} {...common} />);
  const cardsOf = (of: Section): ReactNode[] => {
    if (of === "groups") return KITCHEN_GROUPS.filter((g) => matchesSearch(`${g.name} ${L.groupKinds[g.kind]} ${L.section.groups}`, query)).map((g) => <CardBox key={g.id} card={{ kind: "group", name: g.name, group: g }} {...common} />);
    if (of === "appliance") return plain(APPLIANCES, of);
    if (of === "decor") return plain(DECOR, of);
    if (of === "own") return (own ?? []).filter((c) => found(c.name, of)).map((c) => <OwnCard key={c.id} saved={c} {...common} />);
    return KITCHEN_COMPONENTS.filter((c) => c.group === of && found(c.name, of)).map((c) => <ComponentCard key={c.id} component={c} heightMm={noUppers && c.heights === ROW_HEIGHTS_MM ? rowHeight : undefined} {...common} />);
  };
  const shown = (searching ? SECTIONS : [section]).map((of) => ({ of, cards: cardsOf(of) })).filter((s) => !searching || s.cards.length);
  const last = searching ? [] : (recent ?? []).flatMap((key) => (cardOf(key, own) ? [{ key, card: cardOf(key, own)! }] : []));

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-[22px] font-semibold">{L.title}</h2>
          <p className="text-[13px] text-muted-foreground">{L.hint}</p>
        </div>
        <button type="button" aria-label={L.done} title={L.done} onClick={() => setTool("select")} className={designButton("secondary", "size-11 shrink-0 px-0")}>
          ×
        </button>
      </div>
      <PanelMessage />
      <input
        type="search"
        value={query}
        aria-label={L.search}
        placeholder={L.search}
        onChange={(e) => setQuery(e.target.value)}
        className="h-11 w-full rounded-lg border border-line-strong bg-card px-3 text-[15px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
      />
      {!searching && <Choices label={L.sections} value={section} onChange={setSection} options={SECTIONS.map((value) => ({ value, label: L.section[value] }))} />}
      <div className="space-y-4 lg:max-h-[62vh] lg:overflow-y-auto lg:pr-1">
        {last.length > 0 && (
          <div>
            <FieldLabel>{L.recent}</FieldLabel>
            <Cards>
              {last.map(({ key, card }) => (
                <CardBox key={key} card={card} {...common} />
              ))}
            </Cards>
          </div>
        )}
        {shown.length === 0 && <p className="text-sm text-muted-foreground">{L.nothing}</p>}
        {shown.map(({ of, cards }) => (
          <div key={of} className="space-y-2">
            <FieldLabel>{L.section[of]}</FieldLabel>
            {of === "wall" && noUppers && (
              <div>
                <FieldLabel>{L.rowHeight}</FieldLabel>
                <Choices label={L.rowHeight} value={rowHeight} onChange={setRowHeight} options={ROW_HEIGHTS_MM.map((value) => ({ value, label: value / 10 }))} />
              </div>
            )}
            {of === "own" && cards.length === 0 && <p className="text-sm text-muted-foreground">{own === null ? L.ownOff : L.ownEmpty}</p>}
            {(of === "appliance" || of === "decor") && <p className="text-[13px] text-muted-foreground">{L.objectsNote}</p>}
            <Cards>{cards}</Cards>
          </div>
        ))}
      </div>
    </>
  );
}
