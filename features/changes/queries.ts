import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { DEFAULT_MANUFACTURING_SETTINGS } from "@/engines/manufacturing";
import { getSnapshot, loadManufacturingInput } from "@/features/manufacturing/queries/manufacturing-queries";
import { isMissingSchema } from "@/features/production/queries/preproduction-db";
import { getApprovalInfo } from "@/features/production/queries/preproduction-queries";
import { getQuotation } from "@/features/quotations/queries/quotation-queries";
import type { Database } from "@/types/database";

import { diffDesignVersions, type DesignDiff, type DesignSnapshot } from "./diff";

type Client = SupabaseClient<Database>;
type Project = { id: string; name: string; code: string | null };

export type DesignChangeView =
  | { state: "not_applied" | "never_approved" | "none"; approvedNumber: number | null }
  | {
      state: "changed";
      approvedNumber: number;
      nextNumber: number;
      approvedAt: string;
      /** Published and waiting for the client's signature. */
      awaiting: boolean;
      diff: DesignDiff;
      /** Typed totals of the signed quotation and of the newly shared one (admins only). */
      totalBefore: string | null;
      totalAfter: string | null;
      request: { title: string; description: string } | null;
      renderUrl: string | null;
      /** The approved version was signed with a quotation. */
      quoted: boolean;
      /** A quotation shared with the client after the approved one, to attach to the new review. */
      newQuotationId: string | null;
    };

export async function loadDesignChange(supabase: Client, project: Project, isAdmin: boolean): Promise<DesignChangeView> {
  const approval = await getApprovalInfo(supabase, project.id);
  const approvedNumber = approval.approvedNumber;
  if (!approval.approvedReviewId || approvedNumber === null) return { state: "never_approved", approvedNumber };
  if (approval.state === "approved") return { state: "none", approvedNumber };

  const [approved, current, reviews, request, renders, state] = await Promise.all([
    supabase.from("design_reviews").select("design_snapshot").eq("id", approval.approvedReviewId).single(),
    supabase.rpc("project_design_current", { p_project_id: project.id }),
    supabase.from("design_reviews").select("review_number, status, design_hash, quotation_id").eq("project_id", project.id).order("review_number", { ascending: false }).limit(1).single(),
    supabase.from("change_requests").select("title, description").eq("project_id", project.id).in("status", ["submitted", "under_review", "in_progress", "waiting_for_client"]).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    // Not in the generated types until the supplier-prices migration is applied.
    (supabase as unknown as SupabaseClient).from("project_renders").select("path").eq("project_id", project.id).order("created_at", { ascending: false }).limit(1),
    supabase.rpc("project_design_state", { p_project_id: project.id }),
  ]);
  if (isMissingSchema(current.error?.code)) return { state: "not_applied", approvedNumber };
  const failed = approved.error ?? current.error ?? reviews.error;
  if (failed) throw new Error("Failed to load the design change", { cause: failed });

  const settings = (await getSnapshot(supabase, project.id)).snapshot?.result.settings ?? DEFAULT_MANUFACTURING_SETTINGS;
  const { input } = await loadManufacturingInput(supabase, project, settings);
  const names = new Map(input.catalog.materials.map((m) => [m.id, m.name]));
  const diff = diffDesignVersions(approved.data!.design_snapshot as unknown as DesignSnapshot, current.data as unknown as DesignSnapshot, {
    materialName: (id) => names.get(id) ?? id,
  });

  const latest = reviews.data!;
  const published = latest.review_number > approvedNumber && latest.design_hash === state.data?.[0]?.current_hash && latest.status !== "superseded";
  const renderPath = (renders.data as { path: string }[] | null)?.[0]?.path;
  const signed = renderPath ? await supabase.storage.from("project-renders").createSignedUrl(renderPath, 3600) : null;
  const { data: quotation } = isAdmin
    ? await supabase.from("quotations").select("id, total_amount").eq("project_id", project.id).eq("shared_with_client", true).is("superseded_at", null).is("archived_at", null).gt("created_at", approval.decidedAt!).in("status", ["sent", "viewed", "accepted"]).order("created_at", { ascending: false }).limit(1).maybeSingle()
    : { data: null };

  const newQuotation = quotation && quotation.id !== approval.approvedQuotationId ? quotation : null;
  // The approved total is that of the signed quotation, the new one of the newly shared version.
  const approvedQuotation = isAdmin && approval.approvedQuotationId ? await getQuotation(supabase, approval.approvedQuotationId) : null;
  const totalBefore = approvedQuotation?.total ?? null;
  const totalAfter = newQuotation ? String(newQuotation.total_amount) : null;

  return {
    state: "changed",
    approvedNumber,
    nextNumber: published ? latest.review_number : latest.review_number + 1,
    approvedAt: approval.decidedAt!,
    awaiting: published && latest.status === "awaiting_approval",
    diff,
    totalBefore,
    totalAfter,
    request: request.data,
    renderUrl: signed?.data?.signedUrl ?? null,
    quoted: approval.approvedQuotationId !== null,
    newQuotationId: newQuotation?.id ?? null,
  };
}
