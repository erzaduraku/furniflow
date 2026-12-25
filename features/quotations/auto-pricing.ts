import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

/**
 * The one switch for automatic pricing (`workshop_settings.auto_pricing`). Off unless it is explicitly true: also when
 * the settings row is missing, and for users who cannot read the settings (they never see prices anyway).
 */
export async function isAutoPricing(supabase: SupabaseClient<Database>): Promise<boolean> {
  const { data } = await supabase.from("workshop_settings").select("*").maybeSingle();
  return data?.auto_pricing === true;
}
