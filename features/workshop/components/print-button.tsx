"use client";

import { Printer } from "lucide-react";

import { Button } from "@/components/ui/button";

import { PRINT_LABELS as L } from "../labels";

export function PrintButton() {
  return (
    <Button onClick={() => window.print()} className="min-h-11 print:hidden">
      <Printer aria-hidden /> {L.print}
    </Button>
  );
}
