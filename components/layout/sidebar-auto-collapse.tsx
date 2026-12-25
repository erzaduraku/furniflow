"use client";

import { useEffect, useEffectEvent } from "react";

import { useSidebar } from "@/components/ui/sidebar";

const WIDE_QUERY = "(min-width: 1280px)";

/**
 * Collapses the sidebar to icons below 1280 px and opens it again above. Runs on mount and when the width crosses the
 * limit only, so the toggle button keeps working in between. Must sit beside the sidebar in its Suspense: inside Sidebar
 * it would remount with the mobile sheet.
 */
export function SidebarAutoCollapse() {
  const { setOpen } = useSidebar();
  // setOpen gets a new identity on every toggle; an effect event keeps it out of the subscription.
  const sync = useEffectEvent((wide: boolean) => setOpen(wide));

  useEffect(() => {
    const media = window.matchMedia(WIDE_QUERY);
    sync(media.matches);
    const onChange = (event: MediaQueryListEvent) => sync(event.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  return null;
}
