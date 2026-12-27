import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

import { designButton } from "@/components/layout/design";
import { cn } from "@/lib/utils";

import { PORTAL } from "../../labels";

// Shared frame of the client's phone screens: white header, scrolling body, white footer with the main action.

export function PhoneScreen({ header, footer, children, className }: { header: ReactNode; footer?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col bg-background">
      <header className="border-b bg-card px-4 py-3">{header}</header>
      <main className={cn("flex flex-1 flex-col gap-3.5 p-4", className)}>{children}</main>
      {footer && <footer className="sticky bottom-0 z-10 flex gap-2.5 border-t bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</footer>}
    </div>
  );
}

export function BackLink({ href, children = PORTAL.back }: { href: string; children?: ReactNode }) {
  return (
    <Link href={href} className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted-foreground">
      <ArrowLeft className="size-4" aria-hidden />
      {children}
    </Link>
  );
}

export function ScreenTitle({ title, hint, size = "text-2xl" }: { title: string; hint?: string; size?: string }) {
  return (
    <>
      <h1 className={cn("font-semibold tracking-tight text-balance", size)}>{title}</h1>
      {hint && <p className="mt-0.5 text-sm text-pretty text-muted-foreground">{hint}</p>}
    </>
  );
}

export function PhoneCard({ title, className, children, ...props }: ComponentProps<"section"> & { title?: string }) {
  return (
    <section className={cn("rounded-card border bg-card p-4", className)} {...props}>
      {title && <h2 className="mb-2.5 text-base font-semibold">{title}</h2>}
      {children}
    </section>
  );
}

/** Main action of a screen: at least 52 px high. */
export const footerButton = (variant: "primary" | "secondary" = "primary") => designButton(variant, "h-13 min-w-0 flex-1 text-base");

/** `tel:` keeps digits and the leading plus only. */
export function CallLink({ phone, className, children = PORTAL.callWorkshop }: { phone: string; className?: string; children?: ReactNode }) {
  return (
    <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className={className}>
      {children}
    </a>
  );
}
