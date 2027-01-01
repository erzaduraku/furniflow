"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { useLayoutAutosave } from "@/features/furniture/editor/use-layout-persistence";
import { roomContext } from "@/features/furniture/layout/collision";
import type { StoredLayout } from "@/features/furniture/layout/persistence";
import type { MaterialCatalog } from "@/features/furniture/materials/catalog";
import { useViewer } from "@/features/furniture/visualization/viewer-store";
import { readBackup, useAutosave } from "@/features/rooms/hooks/use-room-persistence";
import { useRoomEditor } from "@/features/rooms/store/editor-store";
import type { RoomDocument } from "@/features/rooms/types";
import { DEFAULT_ROOM, defaultDims, shapeWalls } from "@/lib/kitchen/room-shapes";
import type { SavedComponent } from "@/lib/kitchen/saved-components";
import { cn } from "@/lib/utils";

import { useLibrary } from "../editor/library";
import { WIZARD_LABELS as L } from "../labels";
import type { KitchenPricing } from "../price";
import type { WizardProject } from "../queries";
import { flushKitchen, useDraftAutosave, useRoomVersionSync, useSaveLabel } from "../saving";
import { kitchenPath, STEP_SLUGS, stepOf, stepPath, type StepSlug } from "../steps";
import { useRecordHistory } from "../step-actions";
import { useKitchenWizard } from "../store";

export type SavedKitchen = { room: { doc: RoomDocument; updatedAt: string }; layout: StoredLayout; catalog: MaterialCatalog; unreadable: number; pricing: KitchenPricing; upgradeFillers: boolean; own: SavedComponent[] | null };

type WizardContext = { project: WizardProject; pricing: KitchenPricing | null; go: (slug: StepSlug) => void; leaving: boolean };

const Context = createContext<WizardContext | null>(null);

export function useWizard(): WizardContext {
  const value = useContext(Context);
  if (!value) throw new Error("useWizard outside KitchenWizard");
  return value;
}

function newKitchen(projectId: string): RoomDocument {
  const walls = shapeWalls(DEFAULT_ROOM.shape, defaultDims(DEFAULT_ROOM.shape, DEFAULT_ROOM.a, DEFAULT_ROOM.b), DEFAULT_ROOM.thicknessMm);
  return { id: crypto.randomUUID(), projectId, name: L.kitchen, roomType: "kitchen", ceilingHeightMm: DEFAULT_ROOM.heightMm, walls, openings: [], obstacles: [] };
}

function loadStores(project: WizardProject, saved: SavedKitchen | null) {
  const doc = saved?.room.doc ?? newKitchen(project.id);
  useKitchenWizard.getState().reset(saved ? doc.id : null);
  useRoomEditor.getState().load(doc, saved?.room.updatedAt ?? "", project.canEdit);
  if (saved) useLayoutEditor.getState().load(doc, saved.layout, project.canEdit, project.id, saved.catalog, { fillers: saved.pricing.fillers, upgradeFillers: saved.upgradeFillers });
  useLibrary.setState({ own: saved?.own ?? null });
  // The wizard only looks at the 3D scene; editing there belongs to the professional editor.
  useViewer.getState().load(doc.id);
  useViewer.getState().setMode("presentation");
  useViewer.getState().setProjection("perspective");
}

/** The furniture is always checked against the walls as they are now. */
function useRoomInLayout() {
  const doc = useRoomEditor((s) => s.doc);
  const busy = useRoomEditor((s) => s.interaction !== null);
  useEffect(() => {
    const { room } = useLayoutEditor.getState();
    if (doc && !busy && room && room.doc !== doc) useLayoutEditor.getState().setRoom(roomContext(doc));
  }, [doc, busy]);
}

function RoomAutosave() {
  useAutosave();
  return null;
}

/** Edits of the room editor that never reached the server. They are restored there; saving the room here removes them. */
function RoomBackupNotice({ projectId, doc }: { projectId: string; doc: RoomDocument }) {
  const version = useRoomEditor((s) => s.baseUpdatedAt);
  const found = useMemo(() => {
    const backup = readBackup(doc.id);
    return backup?.baseUpdatedAt === version && JSON.stringify(backup.doc) !== JSON.stringify(doc);
  }, [doc, version]);
  if (!found) return null;
  return (
    <p role="status" className="flex flex-wrap items-center gap-x-2 bg-attention-soft px-6 text-sm text-attention-foreground">
      {L.roomBackup}
      <a href={`/projects/${projectId}/rooms/${doc.id}`} className="inline-flex min-h-11 items-center font-semibold underline">
        {L.pro} ›
      </a>
    </p>
  );
}

/** Frame of every wizard screen: loads the kitchen once, keeps it saved and shows where the user is. */
export function KitchenWizard({ project, saved, children }: { project: WizardProject; saved: SavedKitchen | null; children: ReactNode }) {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const draft = useKitchenWizard((s) => s.draft);
  const pathname = usePathname();
  const step = stepOf(pathname);

  const savedId = saved?.room.doc.id ?? null;
  const ready = useKitchenWizard((s) => s.loaded === (savedId ?? project.id));
  useEffect(() => {
    loadStores(project, saved);
    useKitchenWizard.getState().patch({ loaded: savedId ?? project.id });
    // Later props are refreshes caused by our own saves: the stores already hold newer data.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id, savedId]);

  useDraftAutosave();
  useRoomVersionSync();
  useLayoutAutosave();
  useRoomInLayout();
  useRecordHistory();

  const value = useMemo<WizardContext>(
    () => ({
      project,
      pricing: saved?.pricing ?? null,
      leaving,
      go: async (slug) => {
        setLeaving(true);
        await flushKitchen();
        const { roomId } = useKitchenWizard.getState();
        if (roomId) {
          const target = stepPath(project.id, roomId, slug);
          // Leaving the page of a new kitchen is a full load, so nothing of the draft stays behind.
          if (window.location.pathname === kitchenPath(project.id)) window.location.assign(target);
          else router.push(target);
        }
        setLeaving(false);
      },
    }),
    [project, saved?.pricing, leaving, router],
  );

  return (
    <Context.Provider value={value}>
      <div className="flex min-h-svh flex-col">
        <WizardHeader project={project} current={step.index} ready={ready} onStep={(i) => value.go(STEP_SLUGS[i])} />
        {ready && !draft && <RoomAutosave />}
        {ready && saved && project.canEdit && <RoomBackupNotice projectId={project.id} doc={saved.room.doc} />}
        {saved && saved.unreadable > 0 && <p className="bg-attention-soft px-6 py-2 text-sm text-attention-foreground">{L.unreadable(saved.unreadable)}</p>}
        {ready ? (
          children
        ) : (
          <div role="status" aria-label={L.loading} className="flex flex-col gap-5 px-6 py-5 lg:flex-row">
            <Skeleton className="h-[640px] rounded-xl lg:w-[340px]" />
            <Skeleton className="h-[640px] flex-1 rounded-xl" />
          </div>
        )}
      </div>
    </Context.Provider>
  );
}

function WizardHeader({ project, current, ready, onStep }: { project: WizardProject; current: number; ready: boolean; onStep: (index: number) => void }) {
  const save = useSaveLabel(project.canEdit);
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b bg-card px-6 py-3">
      {/* A full page load: other screens must not find the wizard's editors in memory. */}
      <a href={`/projects/${project.id}`} className="inline-flex min-h-11 items-center text-lg font-bold text-primary">
        {L.brand}
      </a>
      <nav aria-label={L.stepsNav} className="max-w-full overflow-x-auto">
        <ol className="flex gap-1">
          {L.steps.map((label, i) => {
            const done = i < current;
            const active = i === current;
            return (
              <li key={label}>
                <button
                  type="button"
                  disabled={!ready || active}
                  aria-current={active ? "step" : undefined}
                  onClick={() => onStep(i)}
                  className={cn(
                    "flex min-h-11 items-center gap-2 rounded-full px-3 text-sm whitespace-nowrap",
                    active ? "bg-accent font-semibold text-primary" : "text-ink-2 hover:bg-surface-2",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "flex size-6 items-center justify-center rounded-full text-xs font-bold",
                      active ? "bg-primary text-primary-foreground" : done ? "bg-accent text-primary" : "bg-surface-2 text-ink-2",
                    )}
                  >
                    {done ? "✓" : i + 1}
                  </span>
                  {label}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
      <p role="status" className={cn("text-[13px] text-muted-foreground", save.problem && "font-medium text-attention-foreground")}>
        {[project.code, L.kitchen, ready ? save.text : null].filter(Boolean).join(" · ")}
      </p>
    </header>
  );
}
