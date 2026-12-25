import type { Metadata } from "next";

import { KitchenStep } from "@/features/kitchen/components/steps/kitchen-step";

export const metadata: Metadata = { title: "Kuzhina" };

export default function Page() {
  return <KitchenStep />;
}
