import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { DEFAULT_MANUFACTURING_SETTINGS, generateManufacturing, type ManufacturingInput } from "@/engines/manufacturing";
import { readRoomMaterialDefaults } from "@/features/furniture/materials/validity";
import { getSnapshot, loadManufacturingInput } from "@/features/manufacturing/queries/manufacturing-queries";
import { isMissingSchema, preproductionDb } from "@/features/production/queries/preproduction-db";
import { getApprovalInfo } from "@/features/production/queries/preproduction-queries";
import { isAutoPricing } from "@/features/quotations/auto-pricing";
import { calculateTotals, generateQuotationLines } from "@/features/quotations/pricing/engine";
import { defaultPricingConfig, getQuotation, getWorkshopSettings, listCatalogPrices } from "@/features/quotations/queries/quotation-queries";
import { add, dec, toFixed } from "@/lib/money/decimal";
import type { Database } from "@/types/database";

import { diffDesignVersions, type DesignDiff, type DesignSnapshot, type PricedDesign } from "./diff";

type Client = SupabaseClient<Database>;
type Project = { id: string; name: string; code: string | null };

function manufacturingInput(base: ManufacturingInput, design: PricedDesign): ManufacturingInput {
  const roomMaterials = (value: unknown) => {
    const defaults = readRoomMaterialDefaults(value);
    return Object.keys(defaults).length ? { roomMaterials: defaults } : {};
  };
  return {
    ...base,
    cabinets: design.cabinets.map((c) => ({ instanceId: c.id, name: String(c.name), config: c.config, engineVersion: Number(c.engine_version), ...roomMaterials(c.roomMaterials) })),
    countertops: design.countertops.map((c) => ({
      id: c.id,
      name: String(c.name),
      lengthMm: Number(c.length_mm),
      depthMm: Number(c.depth_mm),
      thicknessMm: Number(c.thickness_mm),
      overhang: { front: Number(c.overhang_front_mm), back: Number(c.overhang_back_mm), left: Number(c.overhang_left_mm), right: Number(c.overhang_right_mm) },
      materialId: (c.material_id as string | null) ?? null,
      ...roomMaterials(c.roomMaterials),
    })),
  };
}

/** Admins only: price a design with the same engines and pricing settings as the approved quotation. */
async function pricer(supabase: Client, input: ManufacturingInput, quotationId: string | null) {
  const [quotation, settings, prices] = await Promise.all([quotationId ? getQuotation(supabase, quotationId) : null, getWorkshopSettings(supabase), listCatalogPrices(supabase)]);
  const config = quotation?.internal.pricing ?? (settings ? defaultPricingConfig(settings) : null);
  let incomplete = false;
  const price = (design: PricedDesign) => {
    if (!config || config.marginPct === null) return null;
    const { lines } = generateQuotationLines(generateManufacturing(manufacturingInput(input, design)), prices, config);
    const totals = calculateTotals({
      items: lines,
      discountType: quotation?.discountType ?? "none",
      discountValue: quotation?.discountValue ?? "0",
      taxRate: quotation ? quotation.taxRate : (settings?.defaultTaxRate ?? null),
    });
    incomplete ||= !totals.pricingComplete;
    return totals.total;
  };
  return { price, quoted: quotation?.total ?? null, isIncomplete: () => incomplete };
}

export type DesignChangeView =
  | { state: "not_applied" | "never_approved" | "none"; approvedNumber: number | null }
  | {
      state: "changed";
      approvedNumber: number;
      nextNumber: number;
      approvedAt: string;
      /** Published and waiting for the client's signature. */
      awaiting: boolean;
      /** Automatic pricing is off: no price differences; the admin types the new total in a new quotation version. */
      manual: boolean;
      diff: DesignDiff;
      /** Approved total and new total (admins with prices). */
      totalBefore: string | null;
      totalAfter: string | null;
      incomplete: boolean;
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

  const db = preproductionDb(supabase);
  const [approved, current, reviews, request, renders, state] = await Promise.all([
    supabase.from("design_reviews").select("design_snapshot").eq("id", approval.approvedReviewId).single(),
    db.rpc("project_design_current", { p_project_id: project.id }),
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
  const manual = !(await isAutoPricing(supabase));
  const pricing = isAdmin && !manual ? await pricer(supabase, input, approval.approvedQuotationId) : null;
  const names = new Map(input.catalog.materials.map((m) => [m.id, m.name]));
  const diff = diffDesignVersions(approved.data!.design_snapshot as unknown as DesignSnapshot, current.data as unknown as DesignSnapshot, {
    price: pricing?.price,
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
  // Typed prices: the approved total is that of the signed quotation, the new one of the newly shared version.
  const approvedQuotation = manual && isAdmin && approval.approvedQuotationId ? await getQuotation(supabase, approval.approvedQuotationId) : null;
  const totalBefore = manual ? (approvedQuotation?.total ?? null) : (pricing?.quoted ?? diff.totalBefore);
  const totalAfter = manual
    ? newQuotation && String(newQuotation.total_amount)
    : totalBefore === null || diff.delta === null
      ? null
      : toFixed(add(dec(totalBefore), dec(diff.delta)), 2);

  return {
    state: "changed",
    manual,
    approvedNumber,
    nextNumber: published ? latest.review_number : latest.review_number + 1,
    approvedAt: approval.decidedAt!,
    awaiting: published && latest.status === "awaiting_approval",
    diff,
    totalBefore,
    totalAfter,
    incomplete: pricing?.isIncomplete() ?? false,
    request: request.data,
    renderUrl: signed?.data?.signedUrl ?? null,
    quoted: approval.approvedQuotationId !== null,
    newQuotationId: newQuotation?.id ?? null,
  };
}
