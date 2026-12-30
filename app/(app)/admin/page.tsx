import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { designButton } from "@/components/layout/design";
import { SegmentedNav } from "@/components/layout/segmented-nav";
import { Skeleton } from "@/components/ui/skeleton";
import { findMaterial } from "@/features/furniture/materials/catalog";
import { loadMaterialCatalog } from "@/features/furniture/materials/load-catalog";
import { PRICE_LIST_LABELS } from "@/features/hardware/labels";
import { isAutoPricing } from "@/features/quotations/auto-pricing";
import { PriceList, WorkshopSettingsForm } from "@/features/quotations/components/pricing-settings";
import { getWorkshopSettings, listPriceList } from "@/features/quotations/queries/quotation-queries";
import { MaterialsCard } from "@/features/settings/components/materials-card";
import { SettingsCard, SpaceCard, StaffList, StandardCard } from "@/features/settings/components/settings-cards";
import { SETTINGS_LABELS as L } from "@/features/settings/labels";
import { getSpaceUsage, listMaterials, listStaffUsers } from "@/features/settings/queries";
import { workshopStandardRows } from "@/features/settings/standard";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: L.title };

const TABS = ["workshop", "materials", "users", "quotation"] as const;
type SettingsTab = (typeof TABS)[number];

const TAB_ITEMS = TABS.map((tab) => ({ key: tab, href: tab === "workshop" ? "/admin" : `/admin?tab=${tab}`, label: L.tabs[tab] }));

export default function SettingsPage({ searchParams }: PageProps<"/admin">) {
  return (
    <>
      <section className="space-y-1">
        <h1 className="text-[28px] leading-tight font-bold tracking-tight">{L.title}</h1>
        <p className="text-[15px] text-muted-foreground">{L.subtitle}</p>
      </section>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-card" />}>
        <Settings searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Settings({ searchParams }: Pick<PageProps<"/admin">, "searchParams">) {
  await requireUser(["admin"]);
  const requested = (await searchParams).tab;
  const tab = TABS.find((t) => t === requested) ?? "workshop";
  return (
    <>
      <SegmentedNav items={TAB_ITEMS} current={tab} label={L.tabsLabel} />
      <Suspense key={tab} fallback={<Skeleton className="h-80 w-full rounded-card" />}>
        <TabContent tab={tab} />
      </Suspense>
    </>
  );
}

async function TabContent({ tab }: { tab: SettingsTab }) {
  const supabase = await createClient();
  if (tab === "users") {
    return (
      <SettingsCard title={L.usersTitle} hint={L.usersHint}>
        <StaffList users={await listStaffUsers(supabase)} />
      </SettingsCard>
    );
  }

  const settings = await getWorkshopSettings(supabase);
  if (!settings) return <p className="text-sm text-muted-foreground">{L.settingsMissing}</p>;

  if (tab === "quotation") {
    return (
      <SettingsCard title={L.quotationTitle} hint={L.quotationHint}>
        <WorkshopSettingsForm settings={settings} />
      </SettingsCard>
    );
  }
  const [catalog, auto] = await Promise.all([loadMaterialCatalog(supabase), isAutoPricing(supabase)]);
  const standard = <StandardCard rows={workshopStandardRows((id) => findMaterial(catalog, id)?.name ?? null)} settings={settings} rates={auto} />;
  if (tab === "materials") {
    return (
      <div className="grid items-start gap-5.5 xl:grid-cols-[1fr_300px]">
        <div className="min-w-0 space-y-5.5">
          <MaterialsCard materials={await listMaterials(supabase)} />
          {/* Only automatic pricing uses the price lists. */}
          {auto && (
            <SettingsCard title={L.materialsTitle} hint={L.materialsHint}>
              <Link href="/admin/pricing" className={designButton("secondary")}>{PRICE_LIST_LABELS.title}</Link>
              <PriceList rows={await listPriceList(supabase)} currency={settings.currency} />
            </SettingsCard>
          )}
        </div>
        {standard}
      </div>
    );
  }

  return (
    <div className="grid items-start gap-5.5 xl:grid-cols-[1fr_360px]">
      {standard}
      <SpaceCard usage={await getSpaceUsage(supabase)} />
    </div>
  );
}
