import {
  CABINET_DEFINITIONS,
  CATEGORY_LIMITS,
  WORKSHOP_PRESETS,
  WORKSHOP_PRESET_GROUPS,
  type CabinetConfig,
  type CabinetTypeId,
  type WorkshopPreset,
  type WorkshopPresetGroup,
} from "@/engines/cabinet";

/*
 * Library search and filtering for the furniture editor. Pure, so it is tested without React.
 */

export type LibraryTab = "workshop" | "other" | "objects";
/** "all" or one of the workshop preset groups. */
export type LibraryGroupFilter = "all" | WorkshopPresetGroup;

const SHORT_GROUP_LABELS: Record<WorkshopPresetGroup, string> = { base: "Poshtë", corner: "Kënde", middle: "Mesit", wall: "Lart", tall: "Të larta" };

/** Filter chips: "Të gjitha" plus the workshop preset groups (in their order) with short Albanian labels. */
export const LIBRARY_GROUP_CHIPS: { id: LibraryGroupFilter; label: string }[] = [
  { id: "all", label: "Të gjitha" },
  ...WORKSHOP_PRESET_GROUPS.map((g) => ({ id: g.id, label: SHORT_GROUP_LABELS[g.id] })),
];

const CORNER_TYPES = new Set<CabinetTypeId>(["base_corner", "base_l_corner", "wall_corner"]);

/** Group of a generic engine type or a configured cabinet, so the same chips filter both tabs. */
export function groupOfConfig(config: Pick<CabinetConfig, "type">): WorkshopPresetGroup {
  if (CORNER_TYPES.has(config.type)) return "corner";
  return CABINET_DEFINITIONS[config.type].category;
}

/** Lower case without diacritics ("Kutitë" → "kutite", "Çelës" → "celes") so typing without ë/ç still matches. */
export function normalizeSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Every word of the query must appear in the name (any order). */
export function matchesSearch(name: string, query: string): boolean {
  const q = normalizeSearch(query);
  if (!q) return true;
  const n = normalizeSearch(name);
  return q.split(" ").every((word) => n.includes(word));
}

export function filterLibrary<T extends { name: string; group: WorkshopPresetGroup }>(items: readonly T[], filter: { query: string; group: LibraryGroupFilter }): T[] {
  return items.filter((i) => (filter.group === "all" || i.group === filter.group) && matchesSearch(i.name, filter.query));
}

/** Size label in centimetres, W × H × D (e.g. "60 × 88 × 56 cm"). */
export function sizeInCm(c: Pick<CabinetConfig, "width" | "height" | "depth">): string {
  const cm = (mm: number) => {
    const v = Math.round(mm) / 10;
    return Number.isInteger(v) ? String(v) : v.toFixed(1).replace(".", ",");
  };
  return `${cm(c.width)} × ${cm(c.height)} × ${cm(c.depth)} cm`;
}

const PRESETS_BY_NAME_LENGTH = [...WORKSHOP_PRESETS].sort((a, b) => b.name.length - a.name.length);

/** Workshop preset a placed cabinet was added from, recognised by its name ("Kutia bazë 2" → "Kutia bazë"). */
export function presetForCabinetName(name: string): WorkshopPreset | null {
  const matches = (n: string) => name === n || name.startsWith(`${n} `);
  return PRESETS_BY_NAME_LENGTH.find((p) => matches(p.name) || p.formerNames?.some(matches)) ?? null;
}

/** Common widths (mm) offered as one-click pills. */
const COMMON_WIDTHS_MM = [300, 400, 450, 500, 600, 800, 900, 1000, 1200];

/** Width pills for a cabinet: the common widths its category allows, plus its current width when that is unusual. */
export function widthOptions(config: Pick<CabinetConfig, "type" | "width">): number[] {
  const [min, max] = CATEGORY_LIMITS[CABINET_DEFINITIONS[config.type].category].width;
  const widths = COMMON_WIDTHS_MM.filter((w) => w >= min && w <= max);
  return widths.includes(config.width) ? widths : [...widths, config.width].sort((a, b) => a - b);
}
