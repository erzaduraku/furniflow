import type { Metadata } from "next";
import { Suspense } from "react";
import { Armchair } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AcceptInvitation } from "@/features/portal/components/accept-invitation";
import { getCurrentUser } from "@/lib/auth/session";

// The token is a secret: never send it to other sites in the Referer header.
export const metadata: Metadata = { title: "Project invitation", referrer: "no-referrer", robots: { index: false, follow: false } };

/** Signed-out visitors are sent to /login by the proxy and come back here afterwards. Nothing is revealed before acceptance. */
export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="items-center text-center">
          <span className="mx-auto mb-2 flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Armchair className="size-5" aria-hidden />
          </span>
          <CardTitle className="text-xl">Project invitation</CardTitle>
          <CardDescription>Accept the invitation to follow your project in the FurniFlow client portal.</CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<Skeleton className="h-20 w-full" />}>
            <InviteBody params={params} />
          </Suspense>
        </CardContent>
      </Card>
    </main>
  );
}

async function InviteBody({ params }: Pick<PageProps<"/invite/[token]">, "params">) {
  const [{ token }, user] = await Promise.all([params, getCurrentUser()]);
  return <AcceptInvitation token={token} email={user?.email ?? null} />;
}
