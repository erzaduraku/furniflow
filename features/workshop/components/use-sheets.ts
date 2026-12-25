"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

import { nestGroups, type SheetGroup } from "../logic/sheets";

/** Above this many pieces the nesting runs in a Web Worker so the page stays responsive. */
const WORKER_PIECES = 150;

const subscribe = () => () => {};
/** False during server rendering and hydration, so the server never does the nesting. */
const useInBrowser = () => useSyncExternalStore(subscribe, () => true, () => false);

/** Sheets of the order: stored plans as they are, everything else nested in this browser. */
export function useSheets(groups: SheetGroup[]): { groups: SheetGroup[] | null; failed: boolean } {
  const inBrowser = useInBrowser();
  const open = groups.reduce((n, g) => n + (g.boards ? 0 : g.pieces.length), 0);
  const big = open > WORKER_PIECES;
  const direct = useMemo(() => (big || (open > 0 && !inBrowser) ? null : nestGroups(groups)), [big, open, inBrowser, groups]);
  const [fromWorker, setFromWorker] = useState<SheetGroup[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!big) return;
    const worker = new Worker(new URL("../logic/nest.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<SheetGroup[]>) => setFromWorker(event.data);
    worker.onerror = () => setFailed(true);
    worker.postMessage(groups);
    return () => worker.terminate();
  }, [big, groups]);

  return { groups: direct ?? fromWorker, failed };
}
