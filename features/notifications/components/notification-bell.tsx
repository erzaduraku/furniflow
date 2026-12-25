import { Bell } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { HEADER_LABELS } from "@/features/shell/labels";
import { cn } from "@/lib/utils";

/** Header link to the notification history; an amber dot marks unread notifications. */
export function NotificationBell({ unread }: { unread: number }) {
  const label = unread > 0 ? HEADER_LABELS.notificationsUnread(unread) : HEADER_LABELS.notifications;
  return (
    <Link href="/notifications" aria-label={label} title={label} className={cn(buttonVariants({ variant: "outline", size: "icon" }), "relative size-11.5 rounded-[12px] border-line-strong bg-card")}>
      <Bell className="size-5" aria-hidden />
      {unread > 0 && <span className="absolute top-2.5 right-2.5 size-2.5 rounded-full bg-attention ring-2 ring-card" aria-hidden />}
    </Link>
  );
}
