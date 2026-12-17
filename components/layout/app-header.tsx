"use client";

import { Suspense, type ReactNode } from "react";
import { usePathname } from "next/navigation";

import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

import { findNavItem } from "./navigation";

const DEFAULT_TITLE = "FurniFlow";

function PageTitle() {
  const pathname = usePathname();
  return findNavItem(pathname)?.title ?? DEFAULT_TITLE;
}

export function AppHeader({ userMenu }: { userMenu: ReactNode }) {
  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mr-2 h-4" />
      <h1 className="text-sm font-medium">
        <Suspense fallback={DEFAULT_TITLE}>
          <PageTitle />
        </Suspense>
      </h1>
      <div className="ml-auto">{userMenu}</div>
    </header>
  );
}
