import type { Metadata } from "next";
import { Suspense } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PriceList, WorkshopSettingsForm } from "@/features/quotations/components/pricing-settings";
import { getWorkshopSettings, listPriceList } from "@/features/quotations/queries/quotation-queries";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Prices & rates" };

export default function PricingPage() {
  return (
    <>
      <section className="space-y-1">
        <h2 className="text-2xl font-semibold tracking-tight">Prices & rates</h2>
        <p className="text-sm text-muted-foreground">Internal costs and rates used to price quotations. Never shown to customers.</p>
      </section>
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
        <PricingSettings />
      </Suspense>
    </>
  );
}

async function PricingSettings() {
  await requireUser(["admin"]);
  const supabase = await createClient();
  const [settings, priceList] = await Promise.all([getWorkshopSettings(supabase), listPriceList(supabase)]);

  return (
    <>
      {!settings ? (
        <Alert>
          <AlertDescription>Workshop settings are missing (database migration pending).</AlertDescription>
        </Alert>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Workshop and pricing defaults</CardTitle>
              <CardDescription>Empty values are treated as “not configured”: quotations then report a missing price instead of guessing.</CardDescription>
            </CardHeader>
            <CardContent>
              <WorkshopSettingsForm settings={settings} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Supplier price list</CardTitle>
              <CardDescription>
                Boards: price per sheet (used when a cutting layout exists) or per m². Edge banding: per m. Hardware: per piece, pair or set.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <PriceList rows={priceList} currency={settings.currency} />
            </CardContent>
          </Card>
        </>
      )}
    </>
  );
}
