import type { Metadata } from "next";
import Link from "next/link";
import { ShieldX } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { signOut } from "@/features/auth/actions";

export const metadata: Metadata = { title: "Nuk ka qasje" };

export default function UnauthorizedPage() {
  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <ShieldX className="mx-auto mb-2 size-10 text-destructive" aria-hidden />
          <CardTitle className="text-xl">Nuk ka qasje</CardTitle>
          <CardDescription>
            Kjo llogari nuk ka qasje në këtë faqe. Nëse llogaria është e re ose joaktive,
            administratori i punëtorisë duhet t’i caktojë një rol.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button variant="outline" render={<Link href="/" />} nativeButton={false}>
            Shko te ballina
          </Button>
          <form action={signOut}>
            <Button type="submit" variant="secondary" className="w-full">
              Hyr me një llogari tjetër
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
