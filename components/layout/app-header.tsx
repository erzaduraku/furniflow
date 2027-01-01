import type { ReactNode } from "react";

import { MenuToggle } from "./menu-toggle";

/** Staff header: menu toggle (below 1280 px), global search, notification bell and user menu (slots filled per session). */
export function AppHeader({ search, userMenu }: { search?: ReactNode; userMenu: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 flex h-[70px] shrink-0 items-center gap-3 border-b bg-card px-4 md:px-7">
      <MenuToggle />
      <div className="flex min-w-0 flex-1 items-center">{search}</div>
      <div className="ml-auto flex shrink-0 items-center">{userMenu}</div>
    </header>
  );
}
