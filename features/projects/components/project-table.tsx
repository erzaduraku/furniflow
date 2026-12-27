import Link from "next/link";
import { FolderKanban } from "lucide-react";

import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import { formatDate, formatPrice, personName } from "../format";
import { typeLabel } from "../status";
import type { ProjectListItem } from "../types";
import { ProjectStatusBadge } from "./project-status-badge";

type Props = { projects: ProjectListItem[]; filtered: boolean; archived: boolean };

export function ProjectTable({ projects, filtered, archived }: Props) {
  if (projects.length === 0) {
    return (
      <Card>
        <CardHeader className="items-center text-center">
          <FolderKanban className="mx-auto size-8 text-muted-foreground" aria-hidden />
          <CardTitle>
            {filtered ? "Asnjë projekt nuk përputhet" : archived ? "Asnjë projekt i arkivuar" : "Ende nuk ka projekte"}
          </CardTitle>
          <CardDescription>
            {filtered
              ? "Provo një kërkim tjetër ose hiq filtrat."
              : "Këtu dalin projektet që krijon ose ku je i caktuar."}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Projekti</TableHead>
            <TableHead>Klienti</TableHead>
            <TableHead className="hidden md:table-cell">Lloji</TableHead>
            <TableHead>Statusi</TableHead>
            <TableHead className="hidden lg:table-cell">Përgjegjës</TableHead>
            <TableHead className="hidden sm:table-cell text-right">Çmimi i vlerësuar</TableHead>
            <TableHead className="hidden xl:table-cell">Krijuar</TableHead>
            <TableHead className="hidden xl:table-cell">Përditësuar</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {projects.map((project) => (
            <TableRow key={project.id}>
              <TableCell className="font-medium">
                <Link href={`/projects/${project.id}`} className="hover:underline">
                  {project.name}
                </Link>
                <div className="text-xs text-muted-foreground">{project.code}</div>
              </TableCell>
              <TableCell>
                <Link href={`/customers/${project.customer.id}`} className="hover:underline">
                  {project.customer.name}
                </Link>
              </TableCell>
              <TableCell className="hidden md:table-cell">{typeLabel(project.project_type)}</TableCell>
              <TableCell>
                <ProjectStatusBadge status={project.status} />
              </TableCell>
              <TableCell className="hidden lg:table-cell">{personName(project.assignee)}</TableCell>
              <TableCell className="hidden sm:table-cell text-right tabular-nums">
                {formatPrice(project.internals?.estimated_price)}
              </TableCell>
              <TableCell className="hidden xl:table-cell">{formatDate(project.created_at)}</TableCell>
              <TableCell className="hidden xl:table-cell">{formatDate(project.updated_at)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function ProjectTableSkeleton() {
  return (
    <div className="space-y-2 rounded-xl border p-4" aria-busy="true" aria-label="Projektet po ngarkohen">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="h-8 animate-pulse rounded-md bg-muted" />
      ))}
    </div>
  );
}
