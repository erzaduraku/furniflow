"use client";

import { AlertCircle } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export default function AppError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <Alert variant="destructive" className="max-w-xl">
      <AlertCircle aria-hidden />
      <AlertTitle>Diçka shkoi keq</AlertTitle>
      <AlertDescription className="space-y-3">
        <p>Faqja nuk u ngarkua.</p>
        <Button variant="outline" size="sm" onClick={retry}>
          Provo përsëri
        </Button>
      </AlertDescription>
    </Alert>
  );
}
