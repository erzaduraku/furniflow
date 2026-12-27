import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ManufacturingIssue, ManufacturingResult, ManufacturingStatus } from "@/engines/manufacturing";

import { edgeList, edgePosition, hardwareRule, issueText, itemName, partName, partNote } from "../engine-text";
import { codeLabel, MANUFACTURING_LABELS as M, STATUS_LABELS } from "../labels";

/* Report tables for a stored manufacturing result. No hooks: rendered on the page and in the print view. */

const num = (v: number | null | undefined, digits = 3) => (v === null || v === undefined ? "–" : Number(v.toFixed(digits)).toString());

export { STATUS_LABELS };

export function StatusBadge({ status }: { status: ManufacturingStatus }) {
  return <Badge variant={status === "blocked" ? "destructive" : status === "review" ? "secondary" : "default"}>{STATUS_LABELS[status]}</Badge>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2 break-inside-avoid-page">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function SummaryReport({ result }: { result: ManufacturingResult }) {
  const s = result.summary;
  const rows: [string, ReactNode][] = [
    ["Statusi", <StatusBadge key="s" status={result.status} />],
    ["Kuti / banakë", `${s.cabinets} / ${s.countertops}`],
    ["Pjesët", s.parts],
    ["Materialet e pllakave", s.boardMaterials],
    ["Pllaka (planet e prerjes)", s.sheets],
    ["Sipërfaqja neto e pllakave", `${num(s.netBoardAreaM2)} m²`],
    [M.edgeBanding, `${num(s.edgeBandingM)} m`],
    [M.hardware, s.hardwareItems],
    ["Shfrytëzimi i pllakave", s.utilizationPct === null ? "–" : `${s.utilizationPct} %`],
    ["Cilësimet e sharrës", `sharra ${result.settings.cutting.kerfMm} mm, buzët ${result.settings.cutting.trimMm} mm për anë, shtesa e kantimit ${result.settings.edgeBandingAllowanceMm} mm për buzë`],
    ["Problemet", `${M.issues(s.errors, s.warnings)}, ${s.infos} shënime`],
  ];
  return (
    <Section title="Përmbledhja e prodhimit">
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

export function IssuesReport({ issues }: { issues: ManufacturingIssue[] }) {
  if (!issues.length) return <p className="text-sm text-muted-foreground">Nuk ka probleme.</p>;
  return (
    <Section title={M.validation}>
      <ul className="space-y-1 text-sm">
        {issues.map((i, n) => (
          <li key={n} className="flex gap-2">
            <Badge variant={i.severity === "error" ? "destructive" : i.severity === "warning" ? "secondary" : "outline"} className="shrink-0">
              {codeLabel(i.severity)}
            </Badge>
            <span>{issueText(i)}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function BomReport({ result }: { result: ManufacturingResult }) {
  return (
    <Section title={M.bom}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Emri</TableHead>
            <TableHead>Kodi</TableHead>
            <TableHead>Kategoria</TableHead>
            <TableHead className="text-right">Trashësia</TableHead>
            <TableHead className="text-right">Neto</TableHead>
            <TableHead className="text-right">Mbetja</TableHead>
            <TableHead className="text-right">Me mbetje</TableHead>
            <TableHead className="text-right">Sasia</TableHead>
            <TableHead>Përdoret te</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {result.bom.map((b) => (
            <TableRow key={b.key}>
              <TableCell className="font-medium whitespace-normal">{itemName(b.name)}</TableCell>
              <TableCell>{b.productCode ?? "–"}</TableCell>
              <TableCell>{codeLabel(b.category)}</TableCell>
              <TableCell className="text-right">{b.thicknessMm === null ? "–" : `${b.thicknessMm} mm`}</TableCell>
              <TableCell className="text-right">{b.netAreaM2 !== null ? `${num(b.netAreaM2)} m²` : b.netLengthM !== null ? `${num(b.netLengthM)} m` : "–"}</TableCell>
              <TableCell className="text-right">{b.wastePct === null ? "–" : `${b.wastePct} %`}</TableCell>
              <TableCell className="text-right">{b.requiredWithWaste === null ? "–" : `${num(b.requiredWithWaste)} ${b.kind === "board" ? "m²" : "m"}`}</TableCell>
              <TableCell className="text-right font-medium">
                {num(b.quantity)} {codeLabel(b.unit)}
              </TableCell>
              <TableCell className="text-xs whitespace-normal text-muted-foreground">{b.sources.map((s) => `${s.instanceName} (${s.quantity})`).join(", ")}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Section>
  );
}

export function CuttingListReport({ result }: { result: ManufacturingResult }) {
  return (
    <Section title={M.cuttingList}>
      <p className="text-xs text-muted-foreground">Masat e prerjes në mm (para kantimit); gjatësia ndjek fijen. Të grupuara sipas materialit dhe trashësisë.</p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Kutia</TableHead>
            <TableHead>Pjesa</TableHead>
            <TableHead>Materiali</TableHead>
            <TableHead className="text-right">Gjatësia</TableHead>
            <TableHead className="text-right">Gjerësia</TableHead>
            <TableHead className="text-right">Trash.</TableHead>
            <TableHead className="text-right">Copë</TableHead>
            <TableHead>Fija / rrotullimi</TableHead>
            <TableHead>Kantimi</TableHead>
            <TableHead>Shënime</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {result.cuttingList.map((r) => (
            <TableRow key={r.id}>
              <TableCell>{r.cabinetName}</TableCell>
              <TableCell className="font-medium">{partName(r.componentName)}</TableCell>
              <TableCell>{r.materialName ? itemName(r.materialName) : (r.materialId ?? "–")}</TableCell>
              <TableCell className="text-right">{r.cutLength}</TableCell>
              <TableCell className="text-right">{r.cutWidth}</TableCell>
              <TableCell className="text-right">{r.thickness}</TableCell>
              <TableCell className="text-right font-medium">{r.quantity}</TableCell>
              <TableCell className="text-xs">{r.grain === "length" ? M.alongLength : M.noGrain} · {r.canRotate ? "mund të rrotullohet" : "nuk rrotullohet"}</TableCell>
              <TableCell className="text-xs whitespace-normal">{r.edges.map((e) => `${e.edge} ${edgePosition(e.position)}`).join(", ") || "–"}</TableCell>
              <TableCell className="max-w-72 text-xs whitespace-normal text-muted-foreground">{r.notes.map(partNote).join(" ")}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Section>
  );
}

export function EdgeBandingReport({ result }: { result: ManufacturingResult }) {
  if (!result.edgeBanding.length) return <Section title={M.edgeBanding}><p className="text-sm text-muted-foreground">Nuk ka buzë me kantim.</p></Section>;
  return (
    <Section title={M.edgeBanding}>
      {result.edgeBanding.map((g) => (
        <Table key={`${g.materialId}|${g.thicknessMm}`}>
          <TableHeader>
            <TableRow>
              <TableHead colSpan={4}>
                {g.materialName ? itemName(g.materialName) : (g.materialId ?? M.notSelected)} · {g.thicknessMm} mm
              </TableHead>
            </TableRow>
            <TableRow>
              <TableHead>Kutia</TableHead>
              <TableHead>Pjesa</TableHead>
              <TableHead>Buzët</TableHead>
              <TableHead className="text-right">Gjatësia (mm)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {g.lines.map((l) => (
              <TableRow key={l.partId}>
                <TableCell>{l.cabinetName}</TableCell>
                <TableCell>{partName(l.componentName)}</TableCell>
                <TableCell className="text-xs">{edgeList(l.edges)}</TableCell>
                <TableCell className="text-right">{l.lengthMm}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell colSpan={3}>
                {g.edgeCount} buzë · neto {num(g.netLengthM)} m + shtesa {num(g.allowanceM)} m{g.wastePct !== null ? ` + ${g.wastePct} % mbetje` : ""}
              </TableCell>
              <TableCell className="text-right">{num(g.requiredWithWasteM)} m</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      ))}
    </Section>
  );
}

export function HardwareReport({ result }: { result: ManufacturingResult }) {
  return (
    <Section title={M.hardware}>
      {result.hardware.length === 0 ? (
        <p className="text-sm text-muted-foreground">Rregullat e caktuara nuk kërkojnë hekurishte.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kategoria</TableHead>
              <TableHead>Produkti</TableHead>
              <TableHead>Kodi</TableHead>
              <TableHead className="text-right">Sasia</TableHead>
              <TableHead>Rregulli</TableHead>
              <TableHead>Përdoret te</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {result.hardware.map((h) => (
              <TableRow key={h.key}>
                <TableCell>{codeLabel(h.category)}</TableCell>
                <TableCell className="font-medium">{itemName(h.name)}</TableCell>
                <TableCell>{h.productCode ?? "–"}</TableCell>
                <TableCell className="text-right font-medium">
                  {h.quantity} {codeLabel(h.unit)}
                </TableCell>
                <TableCell className="text-xs">{hardwareRule(h.rule)}</TableCell>
                <TableCell className="text-xs whitespace-normal text-muted-foreground">{h.sources.map((s) => `${s.instanceName} (${s.quantity})`).join(", ")}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Section>
  );
}
