import { calendarFile } from "@/features/portal/approval";
import { PORTAL } from "@/features/portal/labels";
import { getOrderFacts } from "@/features/portal/queries/order-queries";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";

const missing = () => new Response(null, { status: 404 });

/** "Shto në kalendar": the installation as an .ics file. The database returns dates only for a shared project. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await getCurrentUser()) || !uuidSchema.safeParse(id).success) return missing();
  const { installStart, installEnd } = await getOrderFacts(await createClient(), id);
  if (!installStart || !installEnd) return missing();
  return new Response(calendarFile({ uid: `install-${id}`, title: PORTAL.order.event, start: installStart, end: installEnd, now: new Date() }), {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": 'attachment; filename="montimi.ics"',
      "cache-control": "private, no-store",
    },
  });
}
