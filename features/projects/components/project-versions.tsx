import Link from "next/link";
import { History } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { formatDateTime, personName } from "../format";
import { versionLabelSq } from "../status";
import type { ProjectVersion } from "../types";

export function ProjectVersions({ projectId, versions }: { projectId: string; versions: ProjectVersion[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Versionet</CardTitle>
        <CardDescription>Një version ruhet sa herë ndryshojnë të dhënat ose statusi i projektit.</CardDescription>
      </CardHeader>
      <CardContent>
        {versions.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center text-sm text-muted-foreground">
            <History className="size-8" aria-hidden />
            <p>Ende nuk ka versione.</p>
          </div>
        ) : (
          <ol className="divide-y">
            {versions.map((version, index) => (
              <li key={version.id} className="flex items-start justify-between gap-4 py-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-medium">
                    <Link href={`/projects/${projectId}/versions/${version.version_number}`} className="hover:underline">
                      Versioni {version.version_number}
                    </Link>
                    {index === 0 && <span className="ml-2 text-xs font-normal text-muted-foreground">aktual</span>}
                  </p>
                  <p className="text-sm text-muted-foreground">{version.label ? versionLabelSq(version.label) : "—"}</p>
                  {version.notes && <p className="text-sm break-words">“{version.notes}”</p>}
                </div>
                <p className="shrink-0 text-right text-xs text-muted-foreground">
                  {formatDateTime(version.created_at)}
                  <br />
                  {version.author ? personName(version.author) : "Sistemi"}
                </p>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
