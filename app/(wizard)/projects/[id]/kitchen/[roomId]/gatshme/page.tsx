import type { Metadata } from "next";

import { TemplatesStep } from "@/features/kitchen/components/steps/templates-step";

export const metadata: Metadata = { title: "Kuzhina" };

export default function Page() {
  return <TemplatesStep />;
}
