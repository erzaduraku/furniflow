import Link from "next/link";

import { cn } from "@/lib/utils";

export type SegmentedNavItem = { key: string; href: string; label: string };

/** Link tabs drawn as the design's segmented control: grey track, white pill on the current tab. */
export function SegmentedNav({ items, current, label }: { items: readonly SegmentedNavItem[]; current: string; label: string }) {
  return (
    <nav aria-label={label} className="-mx-1 overflow-x-auto px-1">
      <ul className="flex gap-1 rounded-lg bg-surface-2 p-[3px] sm:inline-flex">
        {items.map((item) => (
          <li key={item.key}>
            <Link
              href={item.href}
              aria-current={item.key === current ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center rounded-lg px-4 text-[15px] font-medium whitespace-nowrap text-ink-2 hover:text-foreground",
                item.key === current && "border border-line-strong bg-card text-foreground",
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
