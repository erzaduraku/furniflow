"use client";

import { Component, lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from "react";

import { designButton } from "@/components/layout/design";
import { downloadBlob } from "@/features/furniture/visualization/screenshot";

import { SKETCHUP_LABELS as L } from "../labels";
import type { ExportResult } from "./export-scene";
import { useWizard } from "./kitchen-wizard";

// The exporter is only downloaded when a file is made.
const ExportScene = lazy(() => import("./export-scene"));

/** Also ends an export whose 3D view never appeared. */
const TIMEOUT_MS = 60_000;

/** An export that fails ends with a message, not with the whole 3D view. */
class ExportBoundary extends Component<{ children: ReactNode; onError: (error: unknown) => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    this.props.onError(error);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** "Shkarko për SketchUp": `scene` belongs inside the 3D view, `bar` under it. Only staff can open the wizard. */
export function useSketchupExport() {
  const { project } = useWizard();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const finish = useCallback((text: string | null) => {
    setBusy(false);
    setMessage(text);
  }, []);
  const onError = useCallback(
    (error: unknown) => {
      console.error(error);
      finish(L.failed);
    },
    [finish],
  );
  const onDone = useCallback(
    async ({ blob, missingCabinets, missingTextures }: ExportResult) => {
      const { glbFilename } = await import("../glb");
      downloadBlob(blob, glbFilename(project.name));
      finish([missingCabinets.length > 0 && L.missingCabinets(missingCabinets), missingTextures && L.missingTextures].filter(Boolean).join(" ") || null);
    },
    [project.name, finish],
  );

  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => finish(L.failed), TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [busy, finish]);

  return {
    scene: busy && (
      <ExportBoundary onError={onError}>
        <Suspense fallback={null}>
          <ExportScene onDone={onDone} onError={onError} />
        </Suspense>
      </ExportBoundary>
    ),
    bar: (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setMessage(null);
            setBusy(true);
          }}
          className={designButton("secondary")}
        >
          {busy ? L.preparing : L.download}
        </button>
        <p className="text-[13px] text-muted-foreground">{L.note}</p>
        {message && (
          <p role="alert" className="w-full text-sm text-attention-foreground">
            {message}
          </p>
        )}
      </div>
    ),
  };
}
