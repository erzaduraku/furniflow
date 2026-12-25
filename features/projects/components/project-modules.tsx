import { Box, Calculator, Factory, LayoutTemplate, Layers, Receipt, UsersRound, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const MODULES: { title: string; description: string; icon: LucideIcon; path?: string; href?: (projectId: string) => string; adminOnly?: boolean }[] = [
  { title: "Room design", description: "2D room layout, walls, openings and obstacles.", icon: LayoutTemplate, path: "rooms" },
  { title: "Furniture design", description: "Cabinets and furniture placed in the rooms.", icon: Box, path: "furniture" },
  { title: "Materials", description: "Boards, edging and hardware for the design.", icon: Layers },
  { title: "Quotations", description: "Prices and offers for the customer.", icon: Receipt, href: (id) => `/quotations?project=${id}&view=all`, adminOnly: true },
  { title: "Manufacturing", description: "Bill of materials, cutting lists and cutting layouts.", icon: Calculator, path: "manufacturing" },
  { title: "Production", description: "Workshop scheduling and progress.", icon: Factory, href: (id) => `/production?project=${id}&group=all&view=list` },
  { title: "Client portal", description: "Sharing, design approvals and client change requests.", icon: UsersRound, path: "client" },
];

/** Entry points per module; modules without a `path`/`href` are not implemented yet and are not links. */
export function ProjectModules({ projectId, isAdmin = false }: { projectId: string; isAdmin?: boolean }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Project modules</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {MODULES.filter((m) => !m.adminOnly || isAdmin).map(({ title, description, icon: Icon, path, href }) =>
          path || href ? (
            <Link
              key={title}
              href={href ? href(projectId) : `/projects/${projectId}/${path}`}
              className="flex gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
              <div className="space-y-1">
                <p className="text-sm font-medium">{title}</p>
                <p className="text-xs text-muted-foreground">{description}</p>
              </div>
            </Link>
          ) : (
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
          ),
        )}
      </CardContent>
    </Card>
  );
}
