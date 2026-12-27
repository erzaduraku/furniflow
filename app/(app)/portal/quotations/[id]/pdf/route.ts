import { CLIENT_PORTAL } from "@/features/portal/labels";
import { clientQuotationDocument } from "@/features/portal/pdf";
import { getClientQuotation } from "@/features/portal/queries/portal-queries";
import { IncompletePricingError, quotationFileName, renderQuotationPdf } from "@/features/quotations/pdf/quotation-pdf";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const L = CLIENT_PORTAL.quotation;

/** Quotation PDF for clients. RLS returns the quotation only if it was shared with this client; nothing is emailed. */
export async function GET(_request: Request, ctx: RouteContext<"/portal/quotations/[id]/pdf">) {
  const user = await getCurrentUser();
  if (!user?.isActive || !user.roles.includes("client")) return new Response(L.pdfDenied, { status: 403 });

  const { id } = await ctx.params;
  const supabase = await createClient();
  const quotation = await getClientQuotation(supabase, id);
  if (!quotation) return new Response(L.pdfMissing, { status: 404 });
  const header = await supabase.rpc("quotation_document_header", { p_quotation_id: quotation.id });
  if (header.error || !header.data) return new Response(L.pdfMissing, { status: 404 });

  try {
    const doc = clientQuotationDocument(quotation, header.data);
    return new Response(Buffer.from(renderQuotationPdf(doc)), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${quotationFileName(doc)}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof IncompletePricingError) return new Response(L.pdfNotReady, { status: 409 });
    throw error;
  }
}
