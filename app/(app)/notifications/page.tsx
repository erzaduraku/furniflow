import type { Metadata } from "next";
import { Suspense } from "react";

import { ListPagination } from "@/components/layout/list-pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { NotificationList } from "@/features/notifications/components/notification-list";
import { listNotifications, NOTIFICATIONS_PAGE_SIZE } from "@/features/notifications/queries";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage({ searchParams }: PageProps<"/notifications">) {
  return (
    <>
      <section className="space-y-1">
        <h2 className="text-2xl font-semibold tracking-tight">Notifications</h2>
        <p className="text-sm text-muted-foreground">Updates about your projects, newest first.</p>
      </section>
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
        <NotificationResults searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function NotificationResults({ searchParams }: Pick<PageProps<"/notifications">, "searchParams">) {
  await requireUser();
  const { page: pageParam } = await searchParams;
  const page = typeof pageParam === "string" && /^\d{1,5}$/.test(pageParam) ? Math.max(1, Number(pageParam)) : 1;
  const supabase = await createClient();
  const { rows, total } = await listNotifications(supabase, page);

  return (
    <>
      <NotificationList rows={rows} />
      <ListPagination
        page={page}
        pageSize={NOTIFICATIONS_PAGE_SIZE}
        total={total}
        pageCount={Math.max(1, Math.ceil(total / NOTIFICATIONS_PAGE_SIZE))}
        hrefFor={(p) => `/notifications?page=${p}`}
      />
    </>
  );
}
