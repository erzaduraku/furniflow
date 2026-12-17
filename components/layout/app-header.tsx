import type { ReactNode } from "react";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { NAV_LABELS } from "@/features/shell/labels";

/** Staff header: menu toggle, global search, notification bell and user menu (slots filled per session). */
export function AppHeader({ search, userMenu }: { search?: ReactNode; userMenu: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80 md:px-6">
      <SidebarTrigger className="-ml-1 size-11 rounded-xl" aria-label={NAV_LABELS.toggleSidebar} />
      <div className="flex min-w-0 flex-1 items-center">{search}</div>
      <div className="ml-auto flex shrink-0 items-center">{userMenu}</div>
    </header>
  );
}
