import "server-only";

import { savedItemsSchema, type SavedComponent } from "@/lib/kitchen/saved-components";
import type { createClient } from "@/lib/supabase/server";

/** "Të miat" of the firm (RLS). Null when they cannot be read: the kitchen opens without them. */
export async function listOwnComponents(supabase: Awaited<ReturnType<typeof createClient>>): Promise<SavedComponent[] | null> {
  const { data, error } = await supabase.from("kitchen_components").select("id, name, items").order("name").limit(200);
  if (error) return null;
  return data.flatMap(({ id, name, items }) => {
    const parsed = savedItemsSchema.safeParse(items);
    return parsed.success ? [{ id, name, items: parsed.data }] : [];
  });
}
