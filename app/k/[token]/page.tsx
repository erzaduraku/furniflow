import type { Metadata } from "next";
import { Suspense } from "react";
import { Armchair } from "lucide-react";

import { OpenLink } from "@/features/portal/components/open-link";
import { LINK_LABELS as L } from "@/features/portal/labels";

// WhatsApp and Viber load this page for their preview: it reads nothing and does not use up the link.
// The token is a secret: never send it to other sites in the Referer header.
export const metadata: Metadata = { title: "FurniFlow", description: L.title, referrer: "no-referrer", robots: { index: false, follow: false } };

export default function LinkPage({ params }: PageProps<"/k/[token]">) {
  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/40 p-4">
      <div className="w-full max-w-md space-y-4 rounded-xl border bg-card p-6 text-center">
        <span className="mx-auto flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Armchair className="size-5" aria-hidden />
        </span>
        <h1 className="text-xl font-semibold">{L.title}</h1>
        <p className="text-sm text-muted-foreground">{L.body}</p>
        <Suspense fallback={null}>
          <Body params={params} />
        </Suspense>
      </div>
    </main>
  );
}

async function Body({ params }: Pick<PageProps<"/k/[token]">, "params">) {
  return <OpenLink token={(await params).token} />;
}
