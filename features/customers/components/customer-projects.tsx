import { FolderOpen } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { formatDate } from "../format";
import type { CustomerProject } from "../types";

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  design: "Design",
  review: "Review",
  approved: "Approved",
  production: "Production",
  completed: "Completed",
  cancelled: "Cancelled",
};

export function CustomerProjects({ projects, action }: { projects: CustomerProject[]; action?: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div className="space-y-1">
          <CardTitle>Projects</CardTitle>
          <CardDescription>
            {projects.length} project{projects.length === 1 ? "" : "s"}
          </CardDescription>
        </div>
        {action}
      </CardHeader>
      <CardContent>
        {projects.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center text-sm text-muted-foreground">
            <FolderOpen className="size-8" aria-hidden />
            <p>No projects for this customer yet.</p>
          </div>
        ) : (
          <ul className="divide-y">
            {projects.map((project) => (
              <li key={project.id} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{project.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {project.code} · updated {formatDate(project.updated_at)}
                  </p>
                </div>
                <Badge variant={project.status === "cancelled" ? "outline" : "secondary"}>
                  {STATUS_LABELS[project.status] ?? project.status}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
