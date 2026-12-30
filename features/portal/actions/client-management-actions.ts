"use server";

import { revalidatePath } from "next/cache";

import { countCabinets } from "@/features/furniture/queries/furniture-queries";
import { isKitchenProject } from "@/features/projects/hub";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";

import { NOT_ALLOWED, portalError, type PortalActionResult } from "../errors";
import { generateInvitationToken, hashInvitationToken, invitationExpiry, invitationPath } from "../invitations";
import { STAFF_PORTAL } from "../labels";
import { changeRequestUpdateSchema, decisionSchema, invitationSchema, publishSchema, shareSchema } from "../schemas";

// Staff actions for the client portal. The database re-checks every permission (RLS, triggers, RPCs).

async function requireStaff() {
  const user = await getCurrentUser();
  return user?.isActive && (user.roles.includes("admin") || user.roles.includes("employee")) ? user : null;
}
async function requireAdmin() {
  const user = await getCurrentUser();
  return user?.isActive && user.roles.includes("admin") ? user : null;
}

const firstIssue = (error: { issues: { message: string }[] }) => error.issues[0]?.message ?? STAFF_PORTAL.errors.form;

function refresh(projectId: string) {
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/projects/${projectId}/client`);
  revalidatePath("/");
}

export async function shareProjectWithClient(input: unknown): Promise<PortalActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: STAFF_PORTAL.errors.shareAdmin };
  const parsed = shareSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const supabase = await createClient();

  const { data: profile, error } = await supabase.from("profiles").select("id, is_active, user_roles!user_roles_user_id_fkey(roles(key))").ilike("email", parsed.data.email).maybeSingle();
  if (error) return { ok: false, error: portalError(error) };
  const isClient = profile?.user_roles.some((r) => r.roles?.key === "client");
  if (!profile || !profile.is_active || !isClient) {
    return { ok: false, error: STAFF_PORTAL.errors.noAccount };
  }
  const { error: insertError } = await supabase.from("client_shares").insert({ project_id: parsed.data.projectId, client_id: profile.id, permission: "comment", shared_by: admin.id });
  if (insertError) return { ok: false, error: insertError.code === "23505" ? STAFF_PORTAL.errors.alreadyShared : portalError(insertError) };
  refresh(parsed.data.projectId);
  return { ok: true };
}

export async function revokeClientShare(shareId: string, projectId: string): Promise<PortalActionResult> {
  if (!(await requireAdmin())) return { ok: false, error: STAFF_PORTAL.errors.revokeAdmin };
  if (!uuidSchema.safeParse(shareId).success || !uuidSchema.safeParse(projectId).success) return { ok: false, error: STAFF_PORTAL.errors.unknownShare };
  const supabase = await createClient();
  const { data, error } = await supabase.from("client_shares").update({ revoked_at: new Date().toISOString() }).eq("id", shareId).eq("project_id", projectId).is("revoked_at", null).select("id");
  if (error) return { ok: false, error: portalError(error) };
  if (!data?.length) return { ok: false, error: STAFF_PORTAL.errors.alreadyRevoked };
  refresh(projectId);
  return { ok: true };
}

/** Creates an invitation and returns its link path once; only the token's hash is stored. */
export async function createInvitation(input: unknown): Promise<PortalActionResult<{ path: string; expiresAt: string }>> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: STAFF_PORTAL.errors.inviteAdmin };
  const parsed = invitationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const token = generateInvitationToken();
  const expiresAt = invitationExpiry(parsed.data.days);
  const supabase = await createClient();
  const { error } = await supabase
    .from("project_invitations")
    .insert({ project_id: parsed.data.projectId, email: parsed.data.email, token_hash: hashInvitationToken(token), expires_at: expiresAt, created_by: admin.id });
  if (error) return { ok: false, error: portalError(error, STAFF_PORTAL.errors.inviteFailed) };
  refresh(parsed.data.projectId);
  return { ok: true, path: invitationPath(token), expiresAt };
}

export async function revokeInvitation(id: string, projectId: string): Promise<PortalActionResult> {
  if (!(await requireAdmin())) return { ok: false, error: STAFF_PORTAL.errors.revokeInviteAdmin };
  if (!uuidSchema.safeParse(id).success || !uuidSchema.safeParse(projectId).success) return { ok: false, error: STAFF_PORTAL.errors.unknownInvitation };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("project_invitations")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .select("id");
  if (error) return { ok: false, error: portalError(error) };
  if (!data?.length) return { ok: false, error: STAFF_PORTAL.errors.invitationClosed };
  refresh(projectId);
  return { ok: true };
}

/** A kitchen project with nothing to show the client yet. */
async function isEmptyKitchen(supabase: Awaited<ReturnType<typeof createClient>>, projectId: string): Promise<boolean> {
  const [project, rooms] = await Promise.all([
    supabase.from("projects").select("project_type").eq("id", projectId).maybeSingle(),
    supabase.from("rooms").select("id, room_type").eq("project_id", projectId).is("deleted_at", null).order("sort_order").order("created_at"),
  ]);
  if (project.error ?? rooms.error) throw new Error("Failed to check the kitchen", { cause: project.error ?? rooms.error });
  const list = rooms.data ?? [];
  if (!isKitchenProject(project.data?.project_type, list[0]?.room_type)) return false;
  // Furniture of another room does not make the kitchen ready, unless the project is about more than the kitchen.
  const kitchens = project.data?.project_type === "kitchen" ? list.filter((r) => r.room_type === "kitchen") : [];
  const ids = (kitchens.length > 0 ? kitchens : list).map((r) => r.id);
  return ids.length === 0 || (await countCabinets(supabase, ids)) === 0;
}

export async function publishDesignReview(input: unknown): Promise<PortalActionResult<{ id: string }>> {
  if (!(await requireStaff())) return { ok: false, error: NOT_ALLOWED };
  const parsed = publishSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const supabase = await createClient();
  const empty = await isEmptyKitchen(supabase, parsed.data.projectId).catch(() => null);
  if (empty !== false) return { ok: false, error: empty ? STAFF_PORTAL.errors.noCabinets : STAFF_PORTAL.errors.publishFailed };
  const { data, error } = await supabase.rpc("publish_design_review", {
    p_project_id: parsed.data.projectId,
    p_quotation_id: parsed.data.quotationId ?? undefined,
    p_message: parsed.data.message ?? undefined,
  });
  if (error || !data) return { ok: false, error: error ? portalError(error, STAFF_PORTAL.errors.publishFailed) : STAFF_PORTAL.errors.publishFailed };
  refresh(parsed.data.projectId);
  return { ok: true, id: data };
}

export async function updateChangeRequest(input: unknown, projectId: string): Promise<PortalActionResult> {
  if (!(await requireStaff())) return { ok: false, error: NOT_ALLOWED };
  const parsed = changeRequestUpdateSchema.safeParse(input);
  if (!parsed.success || !uuidSchema.safeParse(projectId).success) return { ok: false, error: parsed.success ? STAFF_PORTAL.errors.unknownProject : firstIssue(parsed.error) };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("change_requests")
    .update({ status: parsed.data.status, response: parsed.data.response, resolved_in_review_id: parsed.data.resolvedInReviewId ?? null })
    .eq("id", parsed.data.id)
    .eq("project_id", projectId)
    .select("id");
  if (error) return { ok: false, error: portalError(error, STAFF_PORTAL.errors.requestFailed) };
  if (!data?.length) return { ok: false, error: STAFF_PORTAL.errors.requestDenied };
  refresh(projectId);
  return { ok: true };
}

/** Records a client's decision given outside the portal (meeting, phone). Attributed to the client and to the recorder. */
export async function recordDecisionForClient(input: unknown, projectId: string): Promise<PortalActionResult> {
  if (!(await requireStaff())) return { ok: false, error: NOT_ALLOWED };
  const parsed = decisionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  if (!parsed.data.onBehalfOf) return { ok: false, error: STAFF_PORTAL.errors.chooseClient };
  if (!uuidSchema.safeParse(projectId).success) return { ok: false, error: STAFF_PORTAL.errors.unknownProject };
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_design_review", {
    p_review_id: parsed.data.reviewId,
    p_decision: parsed.data.decision,
    p_comment: parsed.data.comment ?? undefined,
    p_on_behalf_of: parsed.data.onBehalfOf ?? undefined,
  });
  if (error) return { ok: false, error: portalError(error, STAFF_PORTAL.errors.decisionFailed) };
  refresh(projectId);
  return { ok: true };
}
