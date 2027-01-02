"use server";

import { revalidatePath } from "next/cache";

import { untyped } from "@/features/hardware/queries";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";

import { NOT_ALLOWED, portalError, type PortalActionResult } from "../errors";
import { CLIENT_PORTAL } from "../labels";
import { changeRequestReplySchema, changeRequestSchema, checkReferenceImage, decisionSchema, invitationTokenSchema, quotationResponseSchema } from "../schemas";

// Client actions. Each one checks the role here for a clear message; the database decides with RLS and the
// SECURITY DEFINER functions, which check the share again and never trust ids or roles sent by the browser.

async function requireClient() {
  const user = await getCurrentUser();
  return user?.isActive && user.roles.includes("client") ? user : null;
}

const firstIssue = (error: { issues: { message: string }[] }) => error.issues[0]?.message ?? CLIENT_PORTAL.errors.form;

function refresh(projectId?: string) {
  revalidatePath("/portal");
  if (projectId) revalidatePath(`/portal/projects/${projectId}`, "layout");
}

/** Accepts an invitation for the signed-in account (any account; the database checks email, role and token). */
export async function acceptInvitation(token: string): Promise<PortalActionResult<{ projectId: string }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: CLIENT_PORTAL.errors.signIn };
  if (!invitationTokenSchema.safeParse(token).success) return { ok: false, error: CLIENT_PORTAL.errors.invalidLink };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accept_project_invitation", { p_token: token });
  if (error || !data) return { ok: false, error: error ? portalError(error, CLIENT_PORTAL.errors.inviteFailed) : CLIENT_PORTAL.errors.inviteFailed };
  refresh(data);
  return { ok: true, projectId: data };
}

export async function submitChangeRequest(form: FormData): Promise<PortalActionResult<{ id: string }>> {
  const user = await requireClient();
  if (!user) return { ok: false, error: NOT_ALLOWED };
  const parsed = changeRequestSchema.safeParse({
    projectId: form.get("projectId"),
    designReviewId: form.get("designReviewId") || null,
    category: form.get("category"),
    title: form.get("title"),
    description: form.get("description"),
  });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const input = parsed.data;

  const supabase = await createClient();
  let imagePath: string | null = null;
  const file = form.get("image");
  if (file instanceof File && file.size > 0) {
    const check = checkReferenceImage(file);
    if (!check.ok) return { ok: false, error: check.error };
    imagePath = `${input.projectId}/${crypto.randomUUID()}.${check.ext}`;
    const upload = await supabase.storage.from("change-request-images").upload(imagePath, file, { contentType: file.type, upsert: false });
    if (upload.error) return { ok: false, error: CLIENT_PORTAL.errors.imageUpload };
  }

  const { data, error } = await supabase
    .from("change_requests")
    .insert({
      project_id: input.projectId,
      design_review_id: input.designReviewId ?? null,
      category: input.category,
      title: input.title,
      description: input.description,
      reference_image_path: imagePath,
      created_by: user.id,
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: error ? portalError(error, CLIENT_PORTAL.errors.requestFailed) : CLIENT_PORTAL.errors.requestFailed };
  refresh(input.projectId);
  return { ok: true, id: data.id };
}

export async function cancelChangeRequest(id: string, projectId: string): Promise<PortalActionResult> {
  if (!(await requireClient())) return { ok: false, error: NOT_ALLOWED };
  if (!uuidSchema.safeParse(id).success || !uuidSchema.safeParse(projectId).success) return { ok: false, error: CLIENT_PORTAL.errors.unknownRequest };
  const supabase = await createClient();
  const { data, error } = await supabase.from("change_requests").update({ status: "cancelled" }).eq("id", id).select("id");
  if (error) return { ok: false, error: portalError(error) };
  if (!data?.length) return { ok: false, error: CLIENT_PORTAL.errors.cannotCancel };
  refresh(projectId);
  return { ok: true };
}

export async function replyToChangeRequest(input: unknown, projectId: string): Promise<PortalActionResult> {
  if (!(await requireClient())) return { ok: false, error: NOT_ALLOWED };
  const parsed = changeRequestReplySchema.safeParse(input);
  if (!parsed.success || !uuidSchema.safeParse(projectId).success) return { ok: false, error: parsed.success ? CLIENT_PORTAL.errors.unknownRequest : firstIssue(parsed.error) };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("change_requests")
    .update({ client_reply: parsed.data.reply, status: "under_review" })
    .eq("id", parsed.data.id)
    .eq("status", "waiting_for_client")
    .select("id");
  if (error) return { ok: false, error: portalError(error) };
  if (!data?.length) return { ok: false, error: CLIENT_PORTAL.errors.noReplyNeeded };
  refresh(projectId);
  return { ok: true };
}

export async function decideDesign(input: unknown, projectId: string): Promise<PortalActionResult> {
  if (!(await requireClient())) return { ok: false, error: NOT_ALLOWED };
  const parsed = decisionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  if (parsed.data.decision === "approved" && !parsed.data.signature) return { ok: false, error: CLIENT_PORTAL.errors.signature };
  const supabase = await createClient();
  // Clients always decide for themselves: `p_on_behalf_of` is never passed from here.
  const { error } = await untyped(supabase).rpc("decide_design_review", {
    p_review_id: parsed.data.reviewId,
    p_decision: parsed.data.decision,
    p_comment: parsed.data.comment ?? undefined,
    p_signature: parsed.data.signature,
  });
  if (error) return { ok: false, error: portalError(error, CLIENT_PORTAL.errors.decisionFailed) };
  refresh(uuidSchema.safeParse(projectId).success ? projectId : undefined);
  return { ok: true };
}

export async function respondToQuotation(input: unknown, projectId: string): Promise<PortalActionResult> {
  if (!(await requireClient())) return { ok: false, error: NOT_ALLOWED };
  const parsed = quotationResponseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("respond_to_quotation", {
    p_quotation_id: parsed.data.quotationId,
    p_response: parsed.data.response,
    p_comment: parsed.data.comment ?? undefined,
  });
  if (error) return { ok: false, error: portalError(error, CLIENT_PORTAL.errors.responseFailed) };
  refresh(uuidSchema.safeParse(projectId).success ? projectId : undefined);
  revalidatePath(`/portal/quotations/${parsed.data.quotationId}`);
  return { ok: true };
}

/** Called once when a client opens a quotation; moves "sent" to "viewed". */
export async function markQuotationViewed(quotationId: string): Promise<void> {
  if (!(await requireClient()) || !uuidSchema.safeParse(quotationId).success) return;
  const supabase = await createClient();
  await supabase.rpc("mark_quotation_viewed", { p_quotation_id: quotationId });
}
