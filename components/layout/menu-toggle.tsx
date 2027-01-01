"use client";

import { PanelLeft } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useSidebar } from "@/components/ui/sidebar";
import { NAV_LABELS } from "@/features/shell/labels";

/** Opens the menu where it is collapsed by itself (below 1280 px). shadcn's own trigger has an English text inside. */
export function MenuToggle() {
  const { toggleSidebar } = useSidebar();
  return (
    <Button variant="ghost" size="icon-sm" className="-ml-1 size-11 rounded-lg xl:hidden" aria-label={NAV_LABELS.toggleSidebar} title={NAV_LABELS.toggleSidebar} onClick={toggleSidebar}>
      <PanelLeft aria-hidden />
    </Button>
  );
}
