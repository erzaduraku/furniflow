import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ManufacturingIssue, ManufacturingResult, ManufacturingStatus } from "@/engines/manufacturing";

/* Report tables for a stored manufacturing result. No hooks: rendered on the page and in the print view. */

const num = (v: number | null | undefined, digits = 3) => (v === null || v === undefined ? "–" : Number(v.toFixed(digits)).toString());

export const STATUS_LABELS: Record<ManufacturingStatus, string> = {
  blocked: "Blocked: errors must be fixed",
  review: "Needs review: warnings",
  ready: "Production-ready",
};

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
    ["Status", <StatusBadge key="s" status={result.status} />],
    ["Cabinets / countertops", `${s.cabinets} / ${s.countertops}`],
    ["Parts", s.parts],
    ["Board materials", s.boardMaterials],
    ["Sheets (cutting layouts)", s.sheets],
    ["Net board area", `${num(s.netBoardAreaM2)} m²`],
    ["Edge banding", `${num(s.edgeBandingM)} m`],
    ["Hardware items", s.hardwareItems],
    ["Sheet utilization", s.utilizationPct === null ? "–" : `${s.utilizationPct} %`],
    ["Saw settings", `kerf ${result.settings.cutting.kerfMm} mm, trim ${result.settings.cutting.trimMm} mm per edge, banding allowance ${result.settings.edgeBandingAllowanceMm} mm per edge`],
    ["Issues", `${s.errors} errors, ${s.warnings} warnings, ${s.infos} notes`],
  ];
  return (
    <Section title="Manufacturing summary">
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
  if (!issues.length) return <p className="text-sm text-muted-foreground">No issues.</p>;
  const label = { error: "Error", warning: "Warning", info: "Note" } as const;
  return (
    <Section title="Validation">
      <ul className="space-y-1 text-sm">
        {issues.map((i, n) => (
          <li key={n} className="flex gap-2">
            <Badge variant={i.severity === "error" ? "destructive" : i.severity === "warning" ? "secondary" : "outline"} className="shrink-0">
              {label[i.severity]}
            </Badge>
            <span>{i.message}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function BomReport({ result }: { result: ManufacturingResult }) {
  return (
    <Section title="Bill of materials">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Item</TableHead>
            <TableHead>Code</TableHead>
            <TableHead>Category</TableHead>
            <TableHead className="text-right">Thickness</TableHead>
            <TableHead className="text-right">Net</TableHead>
            <TableHead className="text-right">Waste</TableHead>
            <TableHead className="text-right">Incl. waste</TableHead>
            <TableHead className="text-right">Quantity</TableHead>
            <TableHead>Used by</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {result.bom.map((b) => (
            <TableRow key={b.key}>
              <TableCell className="font-medium whitespace-normal">{b.name}</TableCell>
              <TableCell>{b.productCode ?? "–"}</TableCell>
              <TableCell>{b.category}</TableCell>
              <TableCell className="text-right">{b.thicknessMm === null ? "–" : `${b.thicknessMm} mm`}</TableCell>
              <TableCell className="text-right">{b.netAreaM2 !== null ? `${num(b.netAreaM2)} m²` : b.netLengthM !== null ? `${num(b.netLengthM)} m` : "–"}</TableCell>
              <TableCell className="text-right">{b.wastePct === null ? "–" : `${b.wastePct} %`}</TableCell>
              <TableCell className="text-right">{b.requiredWithWaste === null ? "–" : `${num(b.requiredWithWaste)} ${b.kind === "board" ? "m²" : "m"}`}</TableCell>
              <TableCell className="text-right font-medium">
                {num(b.quantity)} {b.unit === "m2" ? "m²" : b.unit}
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
    <Section title="Cutting list">
      <p className="text-xs text-muted-foreground">Cut sizes in mm (before edge banding); length runs along the grain. Grouped by material and thickness.</p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Cabinet</TableHead>
            <TableHead>Component</TableHead>
            <TableHead>Material</TableHead>
            <TableHead className="text-right">Length</TableHead>
            <TableHead className="text-right">Width</TableHead>
            <TableHead className="text-right">Thk.</TableHead>
            <TableHead className="text-right">Qty</TableHead>
            <TableHead>Grain / rotation</TableHead>
            <TableHead>Banding</TableHead>
            <TableHead>Notes</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {result.cuttingList.map((r) => (
            <TableRow key={r.id}>
              <TableCell>{r.cabinetName}</TableCell>
              <TableCell className="font-medium">{r.componentName}</TableCell>
              <TableCell>{r.materialName ?? r.materialId ?? "–"}</TableCell>
              <TableCell className="text-right">{r.cutLength}</TableCell>
              <TableCell className="text-right">{r.cutWidth}</TableCell>
              <TableCell className="text-right">{r.thickness}</TableCell>
              <TableCell className="text-right font-medium">{r.quantity}</TableCell>
              <TableCell className="text-xs">{r.grain === "length" ? "along length" : "none"} · {r.canRotate ? "may rotate" : "fixed"}</TableCell>
              <TableCell className="text-xs whitespace-normal">{r.edges.map((e) => `${e.edge} ${e.position}`).join(", ") || "–"}</TableCell>
              <TableCell className="max-w-72 text-xs whitespace-normal text-muted-foreground">{r.notes.join(" ")}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Section>
  );
}

export function EdgeBandingReport({ result }: { result: ManufacturingResult }) {
  if (!result.edgeBanding.length) return <Section title="Edge banding"><p className="text-sm text-muted-foreground">No banded edges.</p></Section>;
  return (
    <Section title="Edge banding">
      {result.edgeBanding.map((g) => (
        <Table key={`${g.materialId}|${g.thicknessMm}`}>
          <TableHeader>
            <TableRow>
              <TableHead colSpan={4}>
                {g.materialName ?? g.materialId ?? "Not selected"} · {g.thicknessMm} mm
              </TableHead>
            </TableRow>
            <TableRow>
              <TableHead>Cabinet</TableHead>
              <TableHead>Component</TableHead>
              <TableHead>Edges</TableHead>
              <TableHead className="text-right">Length (mm)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {g.lines.map((l) => (
              <TableRow key={l.partId}>
                <TableCell>{l.cabinetName}</TableCell>
                <TableCell>{l.componentName}</TableCell>
                <TableCell className="text-xs">{l.edges}</TableCell>
                <TableCell className="text-right">{l.lengthMm}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell colSpan={3}>
                {g.edgeCount} edges · net {num(g.netLengthM)} m + allowance {num(g.allowanceM)} m{g.wastePct !== null ? ` + ${g.wastePct} % waste` : ""}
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
    <Section title="Hardware">
      {result.hardware.length === 0 ? (
        <p className="text-sm text-muted-foreground">No hardware required by the configured rules.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Category</TableHead>
              <TableHead>Product</TableHead>
              <TableHead>Code</TableHead>
              <TableHead className="text-right">Quantity</TableHead>
              <TableHead>Rule</TableHead>
              <TableHead>Used by</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {result.hardware.map((h) => (
              <TableRow key={h.key}>
                <TableCell>{h.category}</TableCell>
                <TableCell className="font-medium">{h.name}</TableCell>
                <TableCell>{h.productCode ?? "–"}</TableCell>
                <TableCell className="text-right font-medium">
                  {h.quantity} {h.unit}
                </TableCell>
                <TableCell className="text-xs">{h.rule}</TableCell>
                <TableCell className="text-xs whitespace-normal text-muted-foreground">{h.sources.map((s) => `${s.instanceName} (${s.quantity})`).join(", ")}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Section>
  );
}
