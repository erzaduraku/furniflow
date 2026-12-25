import type { Metadata } from "next";

import { OpeningsStep } from "@/features/kitchen/components/steps/openings-step";

export const metadata: Metadata = { title: "Kuzhina" };

export default function Page() {
  return <OpeningsStep />;
}
