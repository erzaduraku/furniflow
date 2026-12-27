"use client";

import "./globals.css";

import { Button } from "@/components/ui/button";

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="sq">
      <body>
        <title>Diçka shkoi keq</title>
        <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-4 text-center">
          <h1 className="text-xl font-semibold">Diçka shkoi keq</h1>
          <p className="text-sm text-muted-foreground">Faqja nuk u ngarkua.</p>
          <Button variant="outline" onClick={retry}>
            Provo përsëri
          </Button>
        </main>
      </body>
    </html>
  );
}
