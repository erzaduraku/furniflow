"use server";

import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

import { searchEverything } from "./queries";
import { EMPTY_SEARCH_RESULTS, type SearchResults } from "./types";

const querySchema = z.string().trim().min(2).max(80);

export async function globalSearch(query: string): Promise<SearchResults> {
  const user = await getCurrentUser();
  const isStaff = user?.isActive && (user.roles.includes("admin") || user.roles.includes("employee"));
  if (!user || !isStaff) return EMPTY_SEARCH_RESULTS;
  const parsed = querySchema.safeParse(query);
  if (!parsed.success) return EMPTY_SEARCH_RESULTS;
  const supabase = await createClient();
  return searchEverything(supabase, parsed.data, user.roles.includes("admin"));
}
