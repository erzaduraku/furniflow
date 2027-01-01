import Link from "next/link";

import { cn } from "@/lib/utils";

export type SegmentedNavItem = { key: string; href: string; label: string };

/** Link tabs drawn as the design's segmented control: grey track as wide as its place, white pill on the current tab. */
export function SegmentedNav({ items, current, label }: { items: readonly SegmentedNavItem[]; current: string; label: string }) {
  return (
    <nav aria-label={label} className="-mx-1 overflow-x-auto px-1">
      <ul className="flex w-max min-w-full gap-1 rounded-lg bg-surface-2 p-[3px]">
        {items.map((item) => (
          <li key={item.key}>
            <Link
              href={item.href}
              aria-current={item.key === current ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center rounded-lg px-4.5 text-[15px] font-medium whitespace-nowrap text-foreground hover:bg-card/60",
                item.key === current && "bg-card hover:bg-card",
              )}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
