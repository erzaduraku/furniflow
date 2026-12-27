"use client";

import { AlertCircle, ArrowLeft, Loader2, RotateCcw, Save, Scan } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { createDefaultConfig, generateCabinet, type CabinetConfig, type GeneratedCabinet } from "@/engines/cabinet";

import { saveFurnitureItem } from "../actions/furniture-actions";
import { issueText } from "../engine-text";
import { CABINET_TYPE_LABELS } from "../labels";
import type { FurnitureItem } from "../types";
import { ConfigPanel } from "./config-panel";
import { DeleteCabinetButton } from "./delete-cabinet-button";
import { PartInspector } from "./part-inspector";

const CabinetViewer3D = dynamic(() => import("./cabinet-viewer-3d"), {
  ssr: false,
  loading: () => <Skeleton className="absolute inset-0 rounded-none" />,
});

type Props = { item: FurnitureItem; canEdit: boolean; backHref: string; projectName: string };
type Status = { kind: "idle" | "saved" } | { kind: "error"; message: string; conflict?: boolean };

/**
 * Cabinet configurator: edits the configuration, regenerates the cabinet with the engine on every change and shows
 * the parts in 3D. Invalid configurations are never rendered as new geometry or saved; the last valid cabinet stays
 * visible with the problems listed.
 */
export function CabinetConfigurator({ item, canEdit, backHref, projectName }: Props) {
  const [config, setConfig] = useState<CabinetConfig>(item.config);
  const [name, setName] = useState(item.name);
  const [updatedAt, setUpdatedAt] = useState(item.updatedAt);
  const [saved, setSaved] = useState({ config: item.config, name: item.name });
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [pending, startTransition] = useTransition();

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [explode, setExplode] = useState(0);
  const [viewKey, setViewKey] = useState(0);

  const result = useMemo(() => generateCabinet(config), [config]);
  const [lastValid, setLastValid] = useState<GeneratedCabinet | null>(result.ok ? result.cabinet : null);
  if (result.ok && result.cabinet !== lastValid) setLastValid(result.cabinet);
  const cabinet = result.ok ? result.cabinet : lastValid;

  const dirty = name !== saved.name || config !== saved.config;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const edit = (fn: (draft: CabinetConfig) => void) => {
    setConfig((c) => {
      const draft = structuredClone(c);
      fn(draft);
      return draft;
    });
    setStatus({ kind: "idle" });
  };

  const save = () =>
    startTransition(async () => {
      const r = await saveFurnitureItem({ id: item.id, projectId: item.projectId, name: name.trim(), config, expectedUpdatedAt: updatedAt });
      if ("updatedAt" in r) {
        setUpdatedAt(r.updatedAt);
        setSaved({ config, name });
        setStatus({ kind: "saved" });
      } else {
        setStatus({ kind: "error", message: r.issues?.length ? `${r.error} ${r.issues[0].message}` : r.error, conflict: r.conflict });
      }
    });

  return (
    <div className="flex h-[calc(100dvh-4rem)] min-h-[600px] flex-col overflow-hidden rounded-lg border">
      <header className="flex flex-wrap items-center gap-2 border-b bg-background px-3 py-2">
        <Link href={backHref} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden /> {projectName}
        </Link>
        <span className="text-muted-foreground">/</span>
        <Label htmlFor="cabinet-name" className="sr-only">
          Emri i kutisë
        </Label>
        <Input id="cabinet-name" value={name} maxLength={120} disabled={!canEdit} onChange={(e) => setName(e.target.value)} className="h-8 w-56" />
        <span className="text-xs text-muted-foreground">{CABINET_TYPE_LABELS[config.type]}</span>
        <div className="ml-auto flex items-center gap-2">
          <span aria-live="polite" className="text-xs text-muted-foreground">
            {pending ? "Po ruhet…" : status.kind === "saved" && !dirty ? "U ruajt" : dirty ? "Ndryshime të paruajtura" : ""}
          </span>
          {canEdit && (
            <>
              <Button type="button" size="sm" variant="ghost" onClick={() => edit((d) => Object.assign(d, createDefaultConfig(d.type, d.id)))}>
                <RotateCcw aria-hidden /> Vlerat standarde
              </Button>
              <DeleteCabinetButton projectId={item.projectId} id={item.id} name={saved.name} />
              <Button type="button" size="sm" onClick={save} disabled={pending || !dirty || !result.ok || !name.trim()}>
                {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />} Ruaj
              </Button>
            </>
          )}
        </div>
        {status.kind === "error" && (
          <p role="alert" className="w-full text-xs text-destructive">
            {status.message}
          </p>
        )}
        {!item.configValid && result.ok === false && config === item.config && (
          <p role="alert" className="w-full text-xs text-destructive">
            Konfigurimi i ruajtur nuk i plotëson më rregullat e tanishme të konstruksionit; përshtate para se ta ruash.
          </p>
        )}
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[18rem_1fr_20rem]">
        <aside aria-label="Konfigurimi" className="min-h-0 overflow-y-auto border-r">
          <ConfigPanel config={config} onChange={edit} disabled={!canEdit} />
        </aside>

        <section aria-label="Kutia në 3D" className="relative flex min-h-[360px] flex-col bg-slate-100 dark:bg-slate-900">
          <div role="toolbar" aria-label="Pamja 3D" className="flex flex-wrap items-center gap-3 border-b bg-background px-3 py-1.5 text-xs">
            <label className="flex items-center gap-2">
              Pamja e ndarë
              <input type="range" min={0} max={1} step={0.05} value={explode} onChange={(e) => setExplode(Number(e.target.value))} aria-label="Pamja e ndarë" />
            </label>
            <Button type="button" size="sm" variant="ghost" onClick={() => setViewKey((k) => k + 1)}>
              <Scan aria-hidden /> Rivendos pamjen
            </Button>
            {hidden.size > 0 && (
              <Button type="button" size="sm" variant="ghost" onClick={() => setHidden(new Set())}>
                Shfaq {hidden.size} të fshehura
              </Button>
            )}
          </div>
          <div className="relative min-h-0 flex-1">
            {cabinet && <CabinetViewer3D cabinet={cabinet} hidden={hidden} explode={explode} selectedKey={selectedKey} onSelect={setSelectedKey} viewKey={viewKey} />}
            {!result.ok && (
              <div role="alert" className="absolute bottom-2 left-2 z-10 max-w-md rounded-md border border-destructive/30 bg-background/95 p-3 text-xs shadow-md">
                <p className="mb-1 flex items-center gap-1.5 font-medium text-destructive">
                  <AlertCircle className="size-3.5" aria-hidden /> Konfigurim i pavlefshëm{cabinet ? " (shfaqet kutia e fundit e vlefshme)" : ""}
                </p>
                <ul className="max-h-40 list-disc space-y-0.5 overflow-auto pl-4 text-muted-foreground">
                  {result.errors.map((e, i) => (
                    <li key={`${e.code}-${i}`}>{issueText(e)}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>

        <aside aria-label="Pjesët" className="min-h-0 overflow-y-auto border-l">
          {cabinet && (
            <PartInspector
              cabinet={cabinet}
              selectedKey={selectedKey}
              onSelect={setSelectedKey}
              hidden={hidden}
              onToggle={(keys, hide) =>
                setHidden((h) => {
                  const next = new Set(h);
                  for (const k of keys) {
                    if (hide) next.add(k);
                    else next.delete(k);
                  }
                  return next;
                })
              }
            />
          )}
        </aside>
      </div>
    </div>
  );
}
