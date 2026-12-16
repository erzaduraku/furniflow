import { CSV_DOCUMENTS, toCsv, type CsvDocument } from "@/engines/manufacturing";
import { getSnapshot } from "@/features/manufacturing/queries/manufacturing-queries";
import { STAFF_ROLES, hasAnyRole } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";

/** CSV download of one report of a stored snapshot (a file download needs a GET route). RLS decides visibility. */
export async function GET(request: Request, ctx: RouteContext<"/projects/[id]/manufacturing/export/[doc]">) {
  const user = await getCurrentUser();
  if (!user?.isActive || !hasAnyRole(user.roles, STAFF_ROLES)) return new Response("Forbidden", { status: 403 });

  const { id, doc } = await ctx.params;
  const snapshotId = new URL(request.url).searchParams.get("snapshot");
  if (!uuidSchema.safeParse(id).success || !CSV_DOCUMENTS.includes(doc as CsvDocument)) return new Response("Not found", { status: 404 });

  const supabase = await createClient();
  const { snapshot } = await getSnapshot(supabase, id, snapshotId);
  if (!snapshot) return new Response("Not found", { status: 404 });

  const csv = toCsv(doc as CsvDocument, snapshot.result, snapshot.createdAt);
  const name = `${snapshot.result.project.code ?? "project"}_${doc}_${snapshot.createdAt.slice(0, 10)}.csv`.replace(/[^\w.-]/g, "_");
  return new Response(`﻿${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
