import { IncompletePricingError, quotationFileName, renderQuotationPdf, toCustomerDocument } from "@/features/quotations/pdf/quotation-pdf";
import { getQuotation, getWorkshopSettings } from "@/features/quotations/queries/quotation-queries";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

/** Customer-facing PDF download (admins; RLS applies). Nothing is sent anywhere: the file is only returned. */
export async function GET(_request: Request, ctx: RouteContext<"/quotations/[id]/pdf">) {
  const user = await getCurrentUser();
  if (!user?.isActive || !user.roles.includes("admin")) return new Response("Forbidden", { status: 403 });

  const { id } = await ctx.params;
  const supabase = await createClient();
  const quotation = await getQuotation(supabase, id);
  if (!quotation) return new Response("Not found", { status: 404 });

  try {
    const doc = toCustomerDocument(quotation, await getWorkshopSettings(supabase));
    return new Response(Buffer.from(renderQuotationPdf(doc)), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${quotationFileName(doc)}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof IncompletePricingError) return new Response("Every item needs a price before the PDF can be created.", { status: 409 });
    throw error;
  }
}
