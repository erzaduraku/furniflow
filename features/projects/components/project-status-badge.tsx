import { Badge } from "@/components/ui/badge";

import { statusLabel } from "../status";

const OUTLINE = new Set(["cancelled", "draft"]);

export function ProjectStatusBadge({ status }: { status: string }) {
  return (
    <Badge variant={status === "completed" ? "default" : OUTLINE.has(status) ? "outline" : "secondary"}>
      {statusLabel(status)}
    </Badge>
  );
}
