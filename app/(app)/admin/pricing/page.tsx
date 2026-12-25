import { redirect } from "next/navigation";

/** Prices moved into the settings tabs; old links keep working. */
export default function PricingPage() {
  redirect("/admin?tab=materials");
}
