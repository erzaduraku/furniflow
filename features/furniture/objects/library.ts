import { normalizeSearch } from "../editor/library-filter";
import { OBJECT_CATALOG, OBJECT_CATEGORIES, type CatalogObject, type ObjectCategory } from "./catalog";

/** Library section "Pajisje dhe dekor": catalog objects matching the search, grouped by category in display order. */
export function groupObjectsForLibrary(query: string, catalog: CatalogObject[] = OBJECT_CATALOG): { category: ObjectCategory; label: string; objects: CatalogObject[] }[] {
  const q = normalizeSearch(query.trim());
  const matches = catalog.filter((o) => !q || normalizeSearch(o.name).includes(q));
  return OBJECT_CATEGORIES.map((c) => ({ category: c.id, label: c.label, objects: matches.filter((o) => o.category === c.id) })).filter((g) => g.objects.length > 0);
}
