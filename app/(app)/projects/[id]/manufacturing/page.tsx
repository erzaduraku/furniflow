import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, Printer } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CSV_DOCUMENTS } from "@/engines/manufacturing";
import { CuttingLayoutViewer } from "@/features/manufacturing/components/cutting-layout-viewer";
import { RegeneratePanel } from "@/features/manufacturing/components/regenerate-panel";
import {
  BomReport,
  CuttingListReport,
  EdgeBandingReport,
  HardwareReport,
  IssuesReport,
  StatusBadge,
  SummaryReport,
} from "@/features/manufacturing/components/reports";
import { listSnapshots } from "@/features/manufacturing/queries/manufacturing-queries";
import { loadManufacturingView } from "@/features/manufacturing/queries/view";
import { fromEngineSettings } from "@/features/manufacturing/schemas";
import { formatDateTime } from "@/features/projects/format";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Manufacturing" };

const TABS = [
  ["summary", "Summary"],
  ["bom", "Bill of materials"],
  ["cutting", "Cutting list"],
  ["edging", "Edge banding"],
  ["hardware", "Hardware"],
  ["layouts", "Cutting layouts"],
  ["issues", "Validation"],
] as const;
type Tab = (typeof TABS)[number][0];

export default async function ManufacturingPage({ params, searchParams }: PageProps<"/projects/[id]/manufacturing">) {
  const user = await requireUser(STAFF_ROLES);
  const { id } = await params;
  const sp = await searchParams;
  const snapshotParam = typeof sp.snapshot === "string" ? sp.snapshot : null;
  const tab: Tab = TABS.some(([t]) => t === sp.tab) ? (sp.tab as Tab) : "summary";

  const supabase = await createClient();
  const view = await loadManufacturingView(supabase, user, id, snapshotParam);
  if (!view) notFound();
  const { project, snapshot } = view;
  const history = view.tableMissing ? [] : await listSnapshots(supabase, project.id);
  const result = snapshot?.result;
  const query = (t: Tab) => `?${new URLSearchParams({ ...(snapshotParam ? { snapshot: snapshotParam } : {}), tab: t })}`;

  return (
    <>
      <Link href={`/projects/${project.id}`} className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {project.name}
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Manufacturing</h1>
        <p className="text-sm text-muted-foreground">{project.code} · Bill of materials, cutting lists, edge banding, hardware and cutting layouts (mm).</p>
      </div>

      {view.tableMissing && (
        <Alert variant="destructive">
          <AlertTitle>Database migration pending</AlertTitle>
          <AlertDescription>Manufacturing results cannot be stored until migration 20261216180000_manufacturing is applied.</AlertDescription>
        </Alert>
      )}
      {!view.catalogAvailable && !view.tableMissing && (
        <Alert>
          <AlertTitle>No material catalog</AlertTitle>
          <AlertDescription>Materials and hardware tables are not available; all materials count as preview finishes without manufacturing data.</AlertDescription>
        </Alert>
      )}

      {view.canEdit && !view.tableMissing && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{snapshot ? "Regenerate" : "Generate"}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="text-sm text-muted-foreground">
              Calculated on the server from the current cabinets ({view.furnitureCount} items incl. countertops). Every run is stored as a new snapshot; earlier
              results stay available.
            </p>
            <RegeneratePanel projectId={project.id} defaults={fromEngineSettings(view.settings)} hasSnapshot={!!snapshot} />
          </CardContent>
        </Card>
      )}

      {view.snapshotNotFound && (
        <Alert variant="destructive">
          <AlertTitle>Snapshot not found</AlertTitle>
          <AlertDescription>Showing the latest result instead.</AlertDescription>
        </Alert>
      )}

      {!snapshot || !result ? (
        !view.tableMissing && (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              No manufacturing data yet.{view.canEdit ? " Generate it above." : " A designer can generate it."}
            </CardContent>
          </Card>
        )
      ) : (
        <>
          {view.outdated && (
            <Alert variant="destructive">
              <AlertTitle>{view.isLatest ? "Outdated: the project changed" : "Older snapshot"}</AlertTitle>
              <AlertDescription>
                {view.isLatest
                  ? "Cabinets, countertops, materials, hardware or calculation rules changed since this result was generated. Regenerate before using it for production."
                  : "This is not the latest manufacturing result. It is kept for reference only."}
              </AlertDescription>
            </Alert>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <StatusBadge status={result.status} />
            {view.outdated && <Badge variant="destructive">Outdated</Badge>}
            <span className="text-muted-foreground">
              Generated {formatDateTime(snapshot.createdAt)} · project version {snapshot.projectVersion ?? "–"} · calculation v{snapshot.calculationVersion} ·
              cabinet engine v{snapshot.engineVersion}
            </span>
            <span className="ml-auto flex flex-wrap gap-2">
              <Link
                href={`/projects/${project.id}/manufacturing/print?snapshot=${snapshot.id}`}
                target="_blank"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <Printer className="size-4" aria-hidden /> Print / PDF
              </Link>
              {CSV_DOCUMENTS.map((doc) => (
                <a
                  key={doc}
                  href={`/projects/${project.id}/manufacturing/export/${doc}?snapshot=${snapshot.id}`}
                  className={buttonVariants({ variant: "ghost", size: "sm" })}
                  download
                >
                  <Download className="size-4" aria-hidden /> {doc}.csv
                </a>
              ))}
            </span>
          </div>

          <nav className="flex flex-wrap gap-1 border-b" aria-label="Reports">
            {TABS.map(([t, label]) => (
              <Link
                key={t}
                href={query(t)}
                scroll={false}
                aria-current={t === tab ? "page" : undefined}
                className={cn("-mb-px border-b-2 px-3 py-2 text-sm", t === tab ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground")}
              >
                {label}
                {t === "issues" && result.summary.errors > 0 && <span className="ml-1 text-destructive">({result.summary.errors})</span>}
              </Link>
            ))}
          </nav>

          <div className="overflow-x-auto">
            {tab === "summary" && <SummaryReport result={result} />}
            {tab === "bom" && <BomReport result={result} />}
            {tab === "cutting" && <CuttingListReport result={result} />}
            {tab === "edging" && <EdgeBandingReport result={result} />}
            {tab === "hardware" && <HardwareReport result={result} />}
            {tab === "layouts" && <CuttingLayoutViewer plans={result.cuttingPlans} parts={result.parts} />}
            {tab === "issues" && <IssuesReport issues={result.issues} />}
          </div>
        </>
      )}

      {history.length > 1 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Earlier results</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1 text-sm">
              {history.map((h, i) => (
                <li key={h.id}>
                  <Link href={i === 0 ? "?" : `?snapshot=${h.id}`} className={cn("hover:underline", h.id === snapshot?.id && "font-medium")}>
                    {formatDateTime(h.created_at)}
                  </Link>{" "}
                  <span className="text-muted-foreground">
                    · {h.status} · {h.error_count} errors, {h.warning_count} warnings · project v{h.project_version ?? "–"}
                    {i === 0 ? " · latest" : ""}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </>
  );
}
