import type { Metadata } from "next";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Faqja nuk u gjet" };

export default function NotFound() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-4 text-center">
      <h1 className="text-xl font-semibold">Faqja nuk u gjet</h1>
      <p className="text-sm text-muted-foreground">Faqja nuk ekziston, ose kjo llogari nuk ka qasje në të.</p>
      <Link href="/" className={buttonVariants({ variant: "outline" })}>
        Kthehu te ballina
      </Link>
    </main>
  );
}
