import Link from "next/link";
import { FolderOpen } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ProjectStatusBadge } from "@/features/projects/components/project-status-badge";
import { typeLabel } from "@/features/projects/status";

import { formatDate } from "../format";
import { CUSTOMER_LABELS } from "../labels";
import type { CustomerProject } from "../types";

export function CustomerProjects({ projects, action }: { projects: CustomerProject[]; action?: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div className="space-y-1">
          <CardTitle>Projektet</CardTitle>
          <CardDescription>
            {CUSTOMER_LABELS.projects(projects.length)}
          </CardDescription>
        </div>
        {action}
      </CardHeader>
      <CardContent>
        {projects.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center text-sm text-muted-foreground">
            <FolderOpen className="size-8" aria-hidden />
            <p>Ky klient nuk ka projekte ende.</p>
          </div>
        ) : (
          <ul className="divide-y">
            {projects.map((project) => (
              <li key={project.id} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <Link href={`/projects/${project.id}`} className="block truncate font-medium hover:underline">
                    {project.name}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {project.code} · {typeLabel(project.project_type)} · krijuar më {formatDate(project.created_at)}
                  </p>
                </div>
                <ProjectStatusBadge status={project.status} />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
