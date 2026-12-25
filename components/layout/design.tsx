import type { ComponentProps } from "react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Shared pieces of the FurniFlow design that shadcn has no size or variant for.

/** Design button (46 px, radius 12) for links and buttons: `className={designButton()}`. */
export function designButton(variant: "primary" | "secondary" = "primary", className?: string): string {
  return cn(
    buttonVariants({ variant: variant === "primary" ? "default" : "outline" }),
    "h-11.5 rounded-[12px] px-5 text-[15px]",
    variant === "primary" ? "font-semibold hover:bg-primary-hover" : "border-line-strong bg-card",
    className,
  );
}

const CHIP_TONES = {
  success: "bg-success-soft text-success",
  attention: "bg-attention-soft text-attention-foreground",
  info: "bg-info-soft text-info",
  measure: "bg-measure-soft text-measure",
  neutral: "bg-muted text-muted-foreground",
} as const;

export function Chip({ tone = "neutral", className, ...props }: ComponentProps<"span"> & { tone?: keyof typeof CHIP_TONES }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap", CHIP_TONES[tone], className)}
      {...props}
    />
  );
}

export function Hint({ className, ...props }: ComponentProps<"p">) {
  return <p className={cn("text-[13px] leading-snug text-muted-foreground", className)} {...props} />;
}

/** Selectable tile; `on` draws the 2 px primary border. */
export function Tile({ on, className, ...props }: ComponentProps<"button"> & { on: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={cn(
        "min-h-24 rounded-[12px] border border-line-strong bg-card p-3 text-[15px]",
        on && "border-2 border-primary bg-accent font-semibold text-primary",
        className,
      )}
      {...props}
    />
  );
}
