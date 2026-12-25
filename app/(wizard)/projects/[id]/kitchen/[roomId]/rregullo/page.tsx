import type { Metadata } from "next";

import { AdjustStep } from "@/features/kitchen/components/steps/adjust-step";

export const metadata: Metadata = { title: "Kuzhina" };

export default function Page() {
  return <AdjustStep />;
}
