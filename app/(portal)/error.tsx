"use client";

import Link from "next/link";

import { designButton } from "@/components/layout/design";
import { PORTAL } from "@/features/portal/labels";

const L = PORTAL.error;

export default function PortalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main role="alert" className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center gap-3 p-4">
      <h1 className="text-2xl font-semibold">{L.title}</h1>
      <p className="text-sm text-muted-foreground">{L.hint}</p>
      <button type="button" onClick={retry} className={designButton()}>
        {L.retry}
      </button>
      <Link href="/portal" className={designButton("secondary")}>
        {L.back}
      </Link>
    </main>
  );
}
