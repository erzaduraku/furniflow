import { Box, Calculator, Factory, LayoutTemplate, Layers, Receipt, UsersRound, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { newQuotationHref } from "@/features/quotations/offer-href";

const MODULES: { title: string; description: string; icon: LucideIcon; path?: string; href?: (projectId: string, offerHref: string) => string; adminOnly?: boolean }[] = [
  { title: "Dizajni i dhomës", description: "Plani 2D i dhomës, muret, hapjet dhe pengesat.", icon: LayoutTemplate, path: "rooms" },
  { title: "Dizajni i mobilieve", description: "Kutitë dhe mobiliet e vendosura në dhoma.", icon: Box, path: "furniture" },
  { title: "Materialet", description: "Pllakat, kantimi dhe hekurishtet për dizajnin.", icon: Layers },
  { title: "Oferta", description: "Çmimi dhe oferta për klientin.", icon: Receipt, href: (_id, offerHref) => offerHref, adminOnly: true },
  { title: "Lista e prerjes", description: "Lista e materialeve, lista e prerjes dhe plani i prerjes.", icon: Calculator, path: "manufacturing" },
  { title: "Prodhimi", description: "Planifikimi dhe ecuria në punëtori.", icon: Factory, href: (id) => `/production?project=${id}&group=all&view=list` },
  { title: "Portali i klientit", description: "Ndarja, miratimi i dizajnit dhe kërkesat e klientit.", icon: UsersRound, path: "client" },
];

/** Entry points per module; modules without a `path`/`href` are not implemented yet and are not links. */
export function ProjectModules({ projectId, offerHref = newQuotationHref(projectId), isAdmin = false }: { projectId: string; /** From `offerHrefForProject`. */ offerHref?: string; isAdmin?: boolean }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Modulet e projektit</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {MODULES.filter((m) => !m.adminOnly || isAdmin).map(({ title, description, icon: Icon, path, href }) =>
          path || href ? (
            <Link
              key={title}
              href={href ? href(projectId, offerHref) : `/projects/${projectId}/${path}`}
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
                  <Badge variant="outline">Së shpejti</Badge>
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
