import type { CabinetCategory, PartType } from "@/engines/cabinet";
import type { HardwareLine } from "@/engines/manufacturing";

import type { ComponentHardware, WorkshopPart } from "./parts";

/*
 * The six standard assembly steps of a cabinet (two for a filler, one for a panel). Titles and texts depend on what the cabinet really has (rails or top,
 * legs or plinth, shelves, drawers, doors); part numbers and hardware counts come from the order's data.
 */

export type CabinetKind = {
  category: CabinetCategory;
  /** Part types of the generated cabinet, hardware included (legs, handles). */
  types: ReadonlySet<PartType>;
  /** Back panel slides into grooves (otherwise it is fixed onto the rear edges). */
  groovedBack: boolean;
  /** A filler whose wall edge is cut on site. */
  scribed?: boolean;
};

export type AssemblyStep = {
  nr: number;
  title: string;
  text: string;
  /** Parts added in this step (coloured in the picture). */
  types: PartType[];
  hardware: HardwareLine["category"][];
  tool: string;
  tip: string | null;
  minutes: number;
};

const join = (items: string[]) => (items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} dhe ${items.at(-1)}`);
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const sentences = (...items: (string | false)[]) => items.filter(Boolean).join(" ");

/** Fillers go on site: the batten first, then the strip in front of it. */
const fillerSteps = (toWall: boolean): AssemblyStep[] => [
  {
    nr: 1,
    title: "Listela mbajtëse",
    text: "Vidhose listelën te anësorja e kutisë ngjitur, e tërhequr nga para sa trashësia e mbushësit. Një pjesë e vidave mban listelën, të tjerat mbushësin.",
    types: ["filler_batten"],
    hardware: ["screw"],
    tool: "trapan, metër",
    tip: null,
    minutes: 3,
  },
  {
    nr: 2,
    title: "Mbushësi",
    text: toWall
      ? "Provoje mbushësin në vend, shëno vijën e murit dhe prite anën pa kantim sipas saj. Vidhose nga prapa, përmes listelës, rrafsh me frontet."
      : "Vendose mbushësin rrafsh me frontet dhe vidhose nga prapa, përmes listelës.",
    types: ["filler"],
    hardware: [],
    tool: toWall ? "sharrë, trapan" : "trapan",
    tip: "Hape derën dhe sirtarët pranë: duhet të hapen plotësisht pa e prekur mbushësin.",
    minutes: 5,
  },
];

/** One board that goes on site, once the row stands level. */
const PANEL_STEPS: Partial<Record<PartType, Omit<AssemblyStep, "nr" | "types">>> = {
  end_panel: {
    title: "Paneli anësor",
    text: "Vendose panelin te ana e dukshme, rrafsh me frontet përpara. Mbaje me morseta dhe vidhose nga brenda kutisë, që vidat të mos duken.",
    hardware: ["screw"],
    tool: "trapan, morseta, nivelues",
    tip: "Kontrollo që vida të mos dalë në faqen e jashtme: duhet të jetë më e shkurtër se dy pllakat bashkë.",
    minutes: 10,
  },
  dishwasher_front: {
    title: "Fronti i pjatalarëses",
    text: "Vendose pjatalarësen në vend dhe nivelizoje. Fiksoje frontin te dera e saj me pjesët që vijnë me makinën, në një lartësi me frontet pranë.",
    hardware: ["handle"],
    tool: "trapan, nivelues",
    tip: "Hape derën deri në fund: fronti nuk duhet të prekë bazamentin dhe frontet pranë.",
    minutes: 15,
  },
};

export function assemblySteps({ category, types, groovedBack, scribed }: CabinetKind): AssemblyStep[] {
  if (types.has("filler")) return fillerSteps(!!scribed);
  for (const type of ["end_panel", "dishwasher_front"] as const) {
    if (types.has(type)) return [{ ...PANEL_STEPS[type]!, nr: 1, types: types.has("handle") ? [type, "handle"] : [type] }];
  }
  const has = (...list: PartType[]) => list.some((t) => types.has(t));
  const rails = has("rail_front", "rail_back");
  const drawers = has("drawer_front", "drawer_side");
  const doors = has("door");
  const flaps = has("flap");
  const legs = has("leg");
  const plinth = has("plinth");
  const dividers = has("divider", "partition");
  const shelves = has("shelf");

  const inside = [legs && "këmbët", plinth && "bazamenti", dividers && "ndarëset", shelves && "raftet", drawers && "shinat e sirtarëve"].filter((x): x is string => !!x);
  const fronts = [drawers && "sirtarët", flaps && "dera ngritëse", doors && "dera", has("blind_panel") && "paneli i verbër"].filter((x): x is string => !!x);

  const backStep: Omit<AssemblyStep, "nr"> = {
    title: groovedBack ? "Shpina në kanal" : "Shpina nga prapa",
    text: groovedBack
      ? "Fute shpinën nga lart në kanalet e anësoreve dhe të fundit, me anën e bardhë nga brenda. Duhet të rrëshqasë lirshëm deri poshtë: mos e godit me çekan."
      : "Vendose shpinën mbi buzët e prapme të kutisë, barazoje me anësoret dhe fiksoje rreth e rrotull.",
    types: ["back"],
    hardware: [],
    tool: "metër",
    tip: "Kontrollo këndet: mati të dy diagonalet e kutisë nga para. Duhet të jenë të barabarta (±1 mm). Nëse jo, shtyje kutinë nga cepi i gjatë derisa të barabarten.",
    minutes: 3,
  };
  const topStep: Omit<AssemblyStep, "nr"> = {
    title: rails ? "Shinat sipër" : "Tavani",
    text: rails
      ? `Lidhi dy shinat sipër mes anësoreve: njëra përpara me buzën e kantuar jashtë, tjetra prapa ${groovedBack ? "ngjitur me shpinën" : "rrafsh me buzët e prapme"}.`
      : `Vendose tavanin ${groovedBack ? "mbi shpinë" : "në vendin e vet"}, me buzën e kantuar përpara, dhe lidhe me të dy anësoret.`,
    types: ["top", "rail_front", "rail_back"],
    hardware: [],
    tool: "trapan, këndore",
    tip: null,
    minutes: 4,
  };

  const steps: Omit<AssemblyStep, "nr">[] = [
    {
      title: "Fundi te anësorja e majtë",
      text: `Shtrije anësoren e majtë me ${groovedBack ? "kanalin" : "faqen e brendshme"} lart. Vendose fundin në këndin e poshtëm, me buzën e kantuar përpara, dhe lidhe.`,
      types: ["side_left", "bottom"],
      hardware: ["connector", "screw"],
      tool: "trapan, këndore",
      tip: groovedBack ? "Kontrollo që kanali i fundit dhe kanali i anësores të jenë në të njëjtën anë." : "Kontrollo që buzët e prapme të fundit dhe të anësores të jenë rrafsh: mbi to vjen shpina.",
      minutes: 4,
    },
    {
      title: "Anësorja e djathtë",
      text: `Vendose anësoren e djathtë mbi fund, me ${groovedBack ? "kanalin nga brenda dhe " : ""}buzën e kantuar përpara, dhe lidhe.`,
      types: ["side_right"],
      hardware: [],
      tool: "trapan",
      tip: null,
      minutes: 3,
    },
    // A grooved back slides in before the top closes the box; an overlay back covers the top's rear edge, so it comes after.
    ...(groovedBack ? [backStep, topStep] : [topStep, backStep]),
    {
      title: inside.length ? capital(join(inside)) : "Kontrolli i trupit",
      text: inside.length
        ? sentences(
            legs && "Ktheje kutinë përmbys dhe fiksoji këmbët te fundi.",
            plinth && "Vendose bazamentin përpara, të tërhequr nga fronti.",
            dividers && "Lidhi ndarëset në vendet e shënuara.",
            shelves && "Vendosi mbajtëset në të njëjtën lartësi dhe ule raftin mbi to.",
            drawers && "Vidhosi shinat e sirtarëve në anësore, në të njëjtën lartësi majtas dhe djathtas.",
          )
        : "Shtrëngo të gjitha lidhjet dhe pastro ngjitësin e mbetur.",
      types: ["leg", "plinth", "divider", "partition", "shelf"],
      hardware: ["legs", "runner", "shelf_support"],
      tool: "trapan, nivelues",
      tip: legs ? "Rregulloji këmbët derisa kutia të rrijë në nivel." : null,
      minutes: 2 + inside.length * 2,
    },
    {
      title: fronts.length ? (doors && fronts.length === 1 ? "Menteshat dhe dera" : capital(join(fronts))) : "Rregullimi",
      text: fronts.length
        ? sentences(
            drawers && "Mblidhi kutitë e sirtarëve, futi në shina dhe fiksoji frontet.",
            flaps && "Fikso mekanizmin ngritës në anësore dhe vare derën ngritëse.",
            doors && "Fikso menteshat te dera dhe pllakëzat te anësorja, pastaj vare derën.",
            has("blind_panel") && "Fikso panelin e verbër.",
            "Rregullo hapësirat rreth fronteve.",
          )
        : "Kontrollo nivelin dhe lidhjet, pastaj pastro kutinë.",
      types: ["drawer_side", "drawer_box_front", "drawer_box_back", "drawer_bottom", "drawer_front", "door", "flap", "blind_panel", "handle"],
      hardware: ["hinge", "lift", "pullout", "handle", "other"],
      tool: fronts.length ? "trapan, kaçavidë" : "nivelues",
      tip: category === "wall" ? "Kutia lart varet te muri vetëm pasi të jetë kontrolluar niveli." : null,
      minutes: 3 + fronts.length * 4,
    },
  ];
  return steps.map((s, i) => ({ ...s, nr: i + 1, types: s.types.filter((t) => types.has(t)) }));
}

/** Whole cabinet, rounded to 5 minutes. */
export const assemblyMinutes = (steps: AssemblyStep[]) => Math.max(5, Math.round(steps.reduce((s, x) => s + x.minutes, 0) / 5) * 5);

/** Numbered parts and counted hardware of one step. */
export function stepNeeds(step: AssemblyStep, parts: WorkshopPart[], hardware: ComponentHardware[]) {
  return {
    parts: parts.filter((p) => p.type !== "countertop" && step.types.includes(p.type)),
    hardware: hardware.filter((h) => step.hardware.includes(h.category)),
  };
}
