import type { ReactNode } from "react";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { NAV_LABELS } from "@/features/shell/labels";

/** Staff header: menu toggle, global search, notification bell and user menu (slots filled per session). */
export function AppHeader({ search, userMenu }: { search?: ReactNode; userMenu: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 flex h-[70px] shrink-0 items-center gap-3 border-b bg-card px-4 md:px-7">
      <SidebarTrigger className="-ml-1 size-11 rounded-lg" aria-label={NAV_LABELS.toggleSidebar} title={NAV_LABELS.toggleSidebar} />
      <div className="flex min-w-0 flex-1 items-center">{search}</div>
      <div className="ml-auto flex shrink-0 items-center">{userMenu}</div>
    </header>
  );
}
