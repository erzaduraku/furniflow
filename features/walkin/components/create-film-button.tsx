"use client";

import { Clapperboard } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

import { getFilmSource, saveWalkinFilm, type FilmSource } from "../actions";
import { WALKIN_TEXT } from "../labels";
import type { WalkinStatus } from "../queries";
import { buildStopLabels } from "../stop-lines";
import { buildStopScene, computeStops } from "../stops";

import type { DrawPose } from "./film-scene";

// Three.js scene of the film: only downloaded when a film is made.
const FilmScene = dynamic(() => import("./film-scene"), { ssr: false });

type Phase = { step: "idle" } | { step: "loading" } | { step: "rendering"; percent: number } | { step: "uploading" } | { step: "error"; message: string } | { step: "done" };

/** Asks before the page is left: closing the tab, or a link inside the app, which would cancel the film without a word. */
function useLeaveWarning(busy: boolean) {
  useEffect(() => {
    if (!busy) return;
    let leaving = false;
    let timer = 0;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!leaving) e.preventDefault();
    };
    const onClick = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest("a") : null;
      if (!link?.href || (link.target && link.target !== "_self") || link.hasAttribute("download") || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      if (link.pathname === window.location.pathname && link.origin === window.location.origin) return;
      if (window.confirm(WALKIN_TEXT.leave)) {
        leaving = true;
        // The link may save first and then stay here after all.
        timer = window.setTimeout(() => (leaving = false), 10_000);
      } else {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    // Before the router sees the click.
    document.addEventListener("click", onClick, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [busy]);
}

/** Renders, encodes and uploads the walk-in film of the latest published version. `view` (progress and scene) has to be on the page. */
export function useWalkinFilm(projectId: string) {
  // Local, not router.refresh(): re-rendering the editor page would reload its store (undo history, unsaved edits).
  const [made, setMade] = useState(false);
  const [phase, setPhase] = useState<Phase>({ step: "idle" });
  const [source, setSource] = useState<FilmSource | null>(null);
  const abort = useRef<AbortController | null>(null);
  const busy = phase.step === "loading" || phase.step === "rendering" || phase.step === "uploading";

  // Leaving the editor (the page is kept hidden, not unmounted) cancels the film.
  useEffect(
    () => () => {
      abort.current?.abort();
      setSource(null);
      setPhase({ step: "idle" });
    },
    [],
  );

  useLeaveWarning(busy);

  const finish = useCallback((next: Phase) => {
    setSource(null);
    setPhase(next);
  }, []);

  const start = async () => {
    const controller = new AbortController();
    abort.current?.abort();
    abort.current = controller;
    setMade(false);
    setSource(null);
    setPhase({ step: "loading" });
    try {
      const loaded = await getFilmSource(projectId);
      if (controller.signal.aborted) return;
      if ("error" in loaded) finish({ step: "error", message: loaded.error });
      else setSource(loaded);
    } catch {
      if (controller.signal.aborted) return;
      finish({ step: "error", message: WALKIN_TEXT.failed });
    }
  };

  const record = useCallback(
    async (draw: DrawPose) => {
      const controller = abort.current;
      if (!source || !controller || controller.signal.aborted) return;
      try {
        const { renderFilm } = await import("./encode-film");
        controller.signal.throwIfAborted();
        const scene = buildStopScene(source.room.doc, source.room.layout);
        const stops = computeStops(scene);
        setPhase({ step: "rendering", percent: 0 });
        const film = await renderFilm({ draw, scene, stops, signal: controller.signal, onProgress: (share) => {
          if (!controller.signal.aborted) setPhase({ step: "rendering", percent: Math.round(share * 100) });
        } });
        const { uploadFilm } = await import("./upload-film");
        // Last point of "Anulo": from here on the older films get replaced.
        controller.signal.throwIfAborted();
        setPhase({ step: "uploading" });
        await uploadFilm(projectId, source.reviewId, film.files);
        const labels = buildStopLabels(source.room.doc, source.room.layout, source.catalog);
        const saved = await saveWalkinFilm({
          projectId,
          reviewId: source.reviewId,
          data: {
            format: film.format,
            fps: film.fps,
            frameCount: film.frameCount,
            stops: stops.map((s, i) => ({ key: s.key, frame: film.stopFrames[i], labels: labels[s.key] })),
          },
        });
        // Left the page or started over meanwhile: the film is saved, but the state is no longer ours.
        if (controller.signal.aborted) return;
        if (saved.error) return finish({ step: "error", message: saved.error });
        setMade(true);
        finish({ step: "done" });
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error(error);
        const known = error instanceof Error && ([WALKIN_TEXT.noWebp, WALKIN_TEXT.tooLarge] as string[]).includes(error.message);
        finish({ step: "error", message: known ? error.message : WALKIN_TEXT.failed });
      }
    },
    [source, projectId, finish],
  );

  const sceneFailed = useCallback(() => finish({ step: "error", message: WALKIN_TEXT.failed }), [finish]);

  const cancel = () => {
    abort.current?.abort();
    finish({ step: "idle" });
  };

  const view = (
    <>
      {phase.step !== "idle" && (
        <div role="status" className="fixed right-4 bottom-4 z-50 w-80 max-w-[calc(100vw-2rem)] space-y-2 rounded-lg border bg-background p-3 text-sm shadow-lg">
          {phase.step === "error" ? (
            <p className="text-destructive">{phase.message}</p>
          ) : phase.step === "done" ? (
            <p>{WALKIN_TEXT.ready}</p>
          ) : (
            <>
              <p>{phase.step === "uploading" ? WALKIN_TEXT.uploading : WALKIN_TEXT.creating(phase.step === "rendering" ? phase.percent : 0)}</p>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-primary transition-[width]" style={{ width: `${phase.step === "uploading" ? 100 : phase.step === "rendering" ? phase.percent : 0}%` }} />
              </div>
              {source && <p className="text-xs text-muted-foreground">{WALKIN_TEXT.usesVersion(source.reviewNumber)}</p>}
              <p className="rounded-md bg-attention-soft px-2.5 py-2 font-semibold text-attention-foreground">{WALKIN_TEXT.keepOpen}</p>
            </>
          )}
          {phase.step !== "uploading" && (
            <Button type="button" variant="ghost" className="h-11 w-full" onClick={cancel}>
              {busy ? WALKIN_TEXT.cancel : WALKIN_TEXT.close}
            </Button>
          )}
        </div>
      )}

      {source && <FilmScene room={source.room} catalog={source.catalog} onReady={record} onError={sceneFailed} />}
    </>
  );
  return { start, busy, made, view };
}

/** "Krijo filmin e kuzhinës" in the editor. */
export function CreateFilmButton({ projectId, status }: { projectId: string; status: WalkinStatus }) {
  const { start, busy, made, view } = useWalkinFilm(projectId);
  const stale = status.state === "stale" && !made;
  const label = stale ? `${WALKIN_TEXT.stale} · ${WALKIN_TEXT.recreate}` : WALKIN_TEXT.create;

  return (
    <>
      <Button type="button" variant="outline" className="h-11" onClick={start} disabled={busy || status.reviewNumber === null} title={status.reviewNumber === null ? WALKIN_TEXT.publishFirst : WALKIN_TEXT.usesVersion(status.reviewNumber)}>
        <Clapperboard aria-hidden />
        <span className="sr-only lg:not-sr-only">{label}</span>
      </Button>
      {view}
    </>
  );
}
