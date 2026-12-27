import { ChevronLeft } from "lucide-react";
import Link from "next/link";

import { WALKIN_TEXT } from "../labels";

/** White on the picture: back, whose kitchen this is, and the way to the offer. */
export function WalkHeader({ hint, detailsHref }: { hint: string; detailsHref: string }) {
  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center gap-3 px-4 pt-[max(0.875rem,env(safe-area-inset-top))] text-white">
      <Link href={detailsHref} aria-label={WALKIN_TEXT.back} className="pointer-events-auto flex size-11 shrink-0 items-center justify-center rounded-full bg-card text-foreground">
        <ChevronLeft className="size-5" strokeWidth={2.4} aria-hidden />
      </Link>
      <div className="min-w-0 flex-1 leading-tight">
        <h1 className="text-[17px] font-bold">{WALKIN_TEXT.title}</h1>
        <p className="truncate text-[13px]">{hint}</p>
      </div>
      <Link href={detailsHref} className="pointer-events-auto flex h-11 shrink-0 items-center rounded-full bg-card/90 px-4 text-sm font-semibold text-foreground">
        {WALKIN_TEXT.details}
      </Link>
    </header>
  );
}

/** The phone-shaped picture: the whole screen on a phone, a tall frame in the middle of a wide one. */
export const WALK_FRAME = "relative mx-auto h-dvh w-full overflow-hidden sm:max-w-[56.25dvh]";
/** Keeps white text readable at the top and the card apart from the picture at the bottom. */
export const WALK_SHADE = "pointer-events-none absolute inset-0 bg-linear-to-b from-foreground/80 via-transparent via-35% to-foreground/78";
