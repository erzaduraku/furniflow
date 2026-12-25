import type { Metadata } from "next";

import { DoneStep } from "@/features/kitchen/components/steps/done-step";

export const metadata: Metadata = { title: "Kuzhina" };

export default function Page() {
  return <DoneStep />;
}
