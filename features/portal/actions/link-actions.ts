"use server";

import { untyped } from "@/features/hardware/queries";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

import { invitationTokenSchema } from "../schemas";

export type OpenLinkResult = { ok: true; projectId: string } | { ok: false; reason: "signin" | "staff" | "dead" | "failed" };

/** Used by a phone without an account. The database decides everything; a dead link never creates a user. */
export async function openClientLink(token: unknown): Promise<OpenLinkResult> {
  const parsed = invitationTokenSchema.safeParse(token);
  if (!parsed.success) return { ok: false, reason: "dead" };
  const supabase = await createClient();
  const { data: session } = await supabase.auth.getClaims();
  if (!session?.claims) {
    const { data, error } = await untyped(supabase).rpc("check_project_link", { p_token: parsed.data });
    if (error) return { ok: false, reason: "failed" };
    return { ok: false, reason: data ? "signin" : "dead" };
  }

  // A staff session stays as it is, and the link is left for the client.
  const user = await getCurrentUser();
  if (user?.roles.includes("admin") || user?.roles.includes("employee")) return { ok: false, reason: "staff" };

  const { data, error } = await untyped(supabase).rpc("open_project_link", { p_token: parsed.data });
  if (error) return { ok: false, reason: error.code === "P0002" ? "dead" : "failed" };
  return { ok: true, projectId: data as string };
}
