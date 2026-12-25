import type { Metadata } from "next";

import { FittedStep } from "@/features/kitchen/components/steps/fitted-step";

export const metadata: Metadata = { title: "Kuzhina" };

export default function Page() {
  return <FittedStep />;
}
