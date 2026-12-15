import type { Metadata } from "next";
import { LayoutDashboard } from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default function DashboardPage() {
  return (
    <>
      <section className="space-y-1">
        <h2 className="text-2xl font-semibold tracking-tight">Dashboard</h2>
        <p className="text-sm text-muted-foreground">
          An overview of your workspace will appear here as modules are added.
        </p>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Nothing to show yet</CardTitle>
          <CardDescription>
            There is no workspace data yet. This area will show activity once projects and
            customers are available.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex min-h-48 items-center justify-center rounded-lg border border-dashed">
            <LayoutDashboard className="size-8 text-muted-foreground" aria-hidden />
          </div>
        </CardContent>
      </Card>
    </>
  );
}
