import Link from "next/link";
import { AlertTriangle } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";

import { ORDER_LABELS as L } from "../labels";
import type { OrderBlock } from "../queries/preproduction-queries";

/** Why no production order can be created yet, with a link to the page where it is solved. */
export function OrderBlockAlert({ projectId, block }: { projectId: string; block: OrderBlock }) {
  if (!block) return null;
  const pending = block === "changePending";
  return (
    <Alert>
      <AlertTriangle aria-hidden />
      <AlertDescription>
        {pending ? L.orderChangePending : L.orderBlocked}{" "}
        <Link href={`/projects/${projectId}/${pending ? "ndryshimi" : "kontrolli"}`} className="underline">
          {pending ? L.seeChange : L.openCheck}
        </Link>
      </AlertDescription>
    </Alert>
  );
}
