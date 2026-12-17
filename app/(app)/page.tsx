import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { ClientActivityCard } from "@/features/portal/components/staff/client-activity-card";
import { getClientActivitySummary } from "@/features/portal/queries/client-management-queries";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default function DashboardPage() {
  return (
    <>
      <section className="space-y-1">
        <h2 className="text-2xl font-semibold tracking-tight">Dashboard</h2>
        <p className="text-sm text-muted-foreground">Client approvals, feedback and quotations that need attention.</p>
      </section>
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
        <ClientActivity />
      </Suspense>
    </>
  );
}

async function ClientActivity() {
  const user = await requireUser();
  const isStaff = user.roles.includes("admin") || user.roles.includes("employee");
  if (!isStaff) redirect("/portal");

  const supabase = await createClient();
  // Null when the client-portal tables are not available (migration not applied yet).
  const summary = await getClientActivitySummary(supabase, user.roles.includes("admin"), new Date().toISOString().slice(0, 10)).catch(() => null);

  return summary ? (
    <ClientActivityCard summary={summary} showQuotations={user.roles.includes("admin")} />
  ) : (
    <Alert>
      <AlertDescription>Client activity could not be loaded. If the client portal migration has not been applied yet, apply it first.</AlertDescription>
    </Alert>
  );
}
