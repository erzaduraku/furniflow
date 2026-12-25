import type { Metadata } from "next";

import { RoomStep } from "@/features/kitchen/components/steps/room-step";

export const metadata: Metadata = { title: "Kuzhina" };

export default function Page() {
  return <RoomStep />;
}
