import { Box, Calculator, Factory, LayoutTemplate, Layers, Receipt, type LucideIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const MODULES: { title: string; description: string; icon: LucideIcon }[] = [
  { title: "Room design", description: "2D room layout, walls, openings and obstacles.", icon: LayoutTemplate },
  { title: "Furniture design", description: "Cabinets and furniture placed in the rooms.", icon: Box },
  { title: "Materials", description: "Boards, edging and hardware for the design.", icon: Layers },
  { title: "Quotations", description: "Prices and offers for the customer.", icon: Receipt },
  { title: "Manufacturing", description: "Cut lists and machining data.", icon: Calculator },
  { title: "Production", description: "Workshop scheduling and progress.", icon: Factory },
];

/** Entry points for later phases. None of them is implemented yet, so none is a link. */
export function ProjectModules() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Project modules</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {MODULES.map(({ title, description, icon: Icon }) => (
          <div key={title} aria-disabled className="flex gap-3 rounded-lg border border-dashed p-3 opacity-70">
            <Icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
            <div className="space-y-1">
              <p className="flex items-center gap-2 text-sm font-medium">
                {title}
                <Badge variant="outline">Coming soon</Badge>
              </p>
              <p className="text-xs text-muted-foreground">{description}</p>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
