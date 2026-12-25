import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { PriceListScreen } from "@/features/hardware/components/price-list-screen";
import { PRICE_LIST_LABELS as L } from "@/features/hardware/labels";
import { loadPriceListView } from "@/features/hardware/queries";
import { isAutoPricing } from "@/features/quotations/auto-pricing";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: L.title };

export default function PricingPage() {
  return (
    <>
      <Link href="/admin" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary">{L.back}</Link>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-card" />}>
        <PriceListContent />
      </Suspense>
    </>
  );
}

async function PriceListContent() {
  await requireUser(["admin"]);
  const supabase = await createClient();
  if (!(await isAutoPricing(supabase))) notFound();
  return <PriceListScreen list={await loadPriceListView(supabase)} />;
}
