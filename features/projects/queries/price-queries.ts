import type { SupabaseClient } from "@supabase/supabase-js";

import { isNotMigrated, untyped } from "@/features/hardware/queries";
import type { Database } from "@/types/database";

/**
 * Of these projects, the ones approved without a price and with no accepted offer yet. Answered by the database,
 * because employees cannot read quotations.
 */
export async function projectsAwaitingPrice(supabase: SupabaseClient<Database>, projectIds: readonly string[]): Promise<Set<string>> {
  if (projectIds.length === 0) return new Set();
  const { data, error } = await untyped(supabase).rpc("projects_awaiting_price", { p_project_ids: [...projectIds] });
  // Before the migration there is no function: no project is held back.
  if (error && !isNotMigrated(error.code)) throw new Error("Failed to check the prices", { cause: error });
  return new Set((data as string[] | null) ?? []);
}
