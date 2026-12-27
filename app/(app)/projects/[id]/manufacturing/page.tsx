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
import { CSV_LABELS, MANUFACTURING_LABELS as M, STATUS_LABELS } from "@/features/manufacturing/labels";
import { listSnapshots } from "@/features/manufacturing/queries/manufacturing-queries";
import { loadManufacturingView } from "@/features/manufacturing/queries/view";
import { fromEngineSettings } from "@/features/manufacturing/schemas";
import { formatDateTime } from "@/features/projects/format";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: M.title };

const TABS = [
  ["summary", "Përmbledhja"],
  ["bom", M.bom],
  ["cutting", M.cuttingList],
  ["edging", M.edgeBanding],
  ["hardware", M.hardware],
  ["layouts", M.layouts],
  ["issues", M.validation],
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
        <h1 className="text-2xl font-semibold tracking-tight">{M.title}</h1>
        <p className="text-sm text-muted-foreground">{project.code} · Materialet, listat e prerjes, kantimi, hekurishtet dhe planet e prerjes (mm).</p>
      </div>

      {view.tableMissing && (
        <Alert variant="destructive">
          <AlertTitle>Mungon migrimi i bazës së të dhënave</AlertTitle>
          <AlertDescription>Të dhënat e prodhimit nuk mund të ruhen derisa të zbatohet migrimi 20261216180000_manufacturing.</AlertDescription>
        </Alert>
      )}
      {!view.catalogAvailable && !view.tableMissing && (
        <Alert>
          <AlertTitle>Nuk ka katalog materialesh</AlertTitle>
          <AlertDescription>Tabelat e materialeve dhe hekurishteve mungojnë; të gjitha materialet llogariten si sipërfaqe për pamje, pa të dhëna prodhimi.</AlertDescription>
        </Alert>
      )}

      {view.canEdit && !view.tableMissing && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{snapshot ? M.regenerate : "Krijo"}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="text-sm text-muted-foreground">
              Llogariten nga kutitë e tanishme ({view.furnitureCount} elemente bashkë me banakët). Çdo llogaritje ruhet si rezultat i ri; të mëparshmet mbeten.
            </p>
            <RegeneratePanel projectId={project.id} defaults={fromEngineSettings(view.settings)} hasSnapshot={!!snapshot} />
          </CardContent>
        </Card>
      )}

      {view.snapshotNotFound && (
        <Alert variant="destructive">
          <AlertTitle>Rezultati nuk u gjet</AlertTitle>
          <AlertDescription>Shfaqet rezultati i fundit.</AlertDescription>
        </Alert>
      )}

      {!snapshot || !result ? (
        !view.tableMissing && (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Ende nuk ka të dhëna prodhimi.{view.canEdit ? " Krijoji më sipër." : " Mund t’i krijojë projektuesi."}
            </CardContent>
          </Card>
        )
      ) : (
        <>
          {view.outdated && (
            <Alert variant="destructive">
              <AlertTitle>{view.isLatest ? "E vjetruar: projekti ndryshoi" : "Rezultat më i vjetër"}</AlertTitle>
              <AlertDescription>
                {view.isLatest
                  ? "Kutitë, banaku, materialet, hekurishtet ose rregullat e llogaritjes ndryshuan pas këtij rezultati. Krijoje përsëri para se ta përdorësh për prodhim."
                  : "Ky nuk është rezultati i fundit. Ruhet vetëm për referencë."}
              </AlertDescription>
            </Alert>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <StatusBadge status={result.status} />
            {view.outdated && <Badge variant="destructive">E vjetruar</Badge>}
            <span className="text-muted-foreground">
              Krijuar më {formatDateTime(snapshot.createdAt)} · versioni i projektit {snapshot.projectVersion ?? "–"} · llogaritja v{snapshot.calculationVersion} ·
              kutitë v{snapshot.engineVersion}
            </span>
            <span className="ml-auto flex flex-wrap gap-2">
              <Link
                href={`/projects/${project.id}/manufacturing/print?snapshot=${snapshot.id}`}
                target="_blank"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <Printer className="size-4" aria-hidden /> Printo / PDF
              </Link>
              {CSV_DOCUMENTS.map((doc) => (
                <a
                  key={doc}
                  href={`/projects/${project.id}/manufacturing/export/${doc}?snapshot=${snapshot.id}`}
                  className={buttonVariants({ variant: "ghost", size: "sm" })}
                  download
                >
                  <Download className="size-4" aria-hidden /> {CSV_LABELS[doc]} (CSV)
                </a>
              ))}
            </span>
          </div>

          <nav className="flex flex-wrap gap-1 border-b" aria-label="Raportet">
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
            <CardTitle className="text-base">Rezultatet e mëparshme</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1 text-sm">
              {history.map((h, i) => (
                <li key={h.id}>
                  <Link href={i === 0 ? "?" : `?snapshot=${h.id}`} className={cn("hover:underline", h.id === snapshot?.id && "font-medium")}>
                    {formatDateTime(h.created_at)}
                  </Link>{" "}
                  <span className="text-muted-foreground">
                    · {STATUS_LABELS[h.status as keyof typeof STATUS_LABELS] ?? h.status} · {M.issues(h.error_count, h.warning_count)} · projekti v{h.project_version ?? "–"}
                    {i === 0 ? " · i fundit" : ""}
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
