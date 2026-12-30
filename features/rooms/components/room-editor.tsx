"use client";

import { History, Info, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTimeSq } from "@/lib/format/date-sq";

import { useEditorShortcuts } from "../hooks/use-editor-shortcuts";
import { clearBackup, readBackup, useAutosave, useLocalBackup } from "../hooks/use-room-persistence";
import { PropertiesPanel } from "../properties/properties-panel";
import { useRoomEditor } from "../store/editor-store";
import { toolById } from "../tools/tool-config";
import type { RoomDocument } from "../types";
import { EditorToolbar, type EditorView } from "./editor-toolbar";
import { ToolSidebar } from "./tool-sidebar";

// Konva needs the browser: render the canvas on the client only.
const EditorCanvas = dynamic(() => import("./canvas/editor-canvas"), {
  ssr: false,
  loading: () => <Skeleton className="absolute inset-0 rounded-none" />,
});

// Three.js is only downloaded when the 3D view is opened.
const RoomViewer3D = dynamic(() => import("./viewer3d/room-viewer-3d"), {
  ssr: false,
  loading: () => <Skeleton className="h-full rounded-none" />,
});

type Props = {
  doc: RoomDocument;
  updatedAt: string;
  canEdit: boolean;
  startDrawing: boolean;
  initialView?: EditorView;
  backHref: string;
  projectName: string;
  /** The furniture editor, or the kitchen steps. */
  furnitureHref: string;
};

function CanvasOverlay() {
  const tool = useRoomEditor((s) => s.tool);
  const notice = useRoomEditor((s) => s.notice);
  const setNotice = useRoomEditor((s) => s.setNotice);
  const canEdit = useRoomEditor((s) => s.canEdit);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(timer);
  }, [notice, setNotice]);

  return (
    <>
      {canEdit && (
        <p className="pointer-events-none absolute top-2 left-2 flex max-w-[70%] items-center gap-1.5 rounded-md bg-background/90 px-2 py-1 text-xs text-muted-foreground shadow-sm">
          <Info className="size-3.5 shrink-0" aria-hidden />
          {toolById(tool).hint}
        </p>
      )}
      {notice && (
        <div role="alert" className="absolute bottom-3 left-1/2 flex max-w-[80%] -translate-x-1/2 items-center gap-2 rounded-md border border-destructive/30 bg-background px-3 py-2 text-sm text-destructive shadow-md">
          <span>{notice}</span>
          <button type="button" aria-label="Mbyll" onClick={() => setNotice(null)} className="rounded p-0.5 hover:bg-muted">
            <X className="size-3.5" aria-hidden />
          </button>
        </div>
      )}
    </>
  );
}

export function RoomEditor({ doc, updatedAt, canEdit, startDrawing, initialView = "2d", backHref, projectName, furnitureHref }: Props) {
  const [view, setView] = useState<EditorView>(startDrawing ? "2d" : initialView);
  const loaded = useRoomEditor((s) => s.doc?.id === doc.id);
  const recovery = useRoomEditor((s) => s.recovery);
  const setRecovery = useRoomEditor((s) => s.setRecovery);

  useEffect(() => {
    const state = useRoomEditor.getState();
    state.load(doc, updatedAt, canEdit);
    if (canEdit && startDrawing) state.setTool("outline");

    const backup = canEdit ? readBackup(doc.id) : null;
    if (backup && backup.baseUpdatedAt === updatedAt && JSON.stringify(backup.doc) !== JSON.stringify(doc)) {
      state.setRecovery({ doc: backup.doc, savedAt: backup.savedAt });
    } else if (backup) {
      clearBackup(doc.id);
    }
  }, [doc, updatedAt, canEdit, startDrawing]);

  useAutosave();
  useLocalBackup();
  useEditorShortcuts();

  return (
    <div className="-m-4 flex h-[calc(100svh-3.5rem)] flex-col md:-m-6">
      <EditorToolbar backHref={backHref} projectName={projectName} furnitureHref={furnitureHref} view={view} onViewChange={setView} />
      {recovery && (
        <div role="status" className="flex flex-wrap items-center gap-2 border-b bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <History className="size-4" aria-hidden />
          Në këtë shfletues u gjetën ndryshime të paruajtura nga {formatDateTimeSq(recovery.savedAt)}.
          <Button
            size="sm"
            onClick={() => {
              useRoomEditor.getState().apply(() => recovery.doc);
              setRecovery(null);
            }}
          >
            Rikthe
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              clearBackup(doc.id);
              setRecovery(null);
            }}
          >
            Hidhi poshtë
          </Button>
        </div>
      )}
      <div className="flex min-h-0 flex-1">
        {canEdit && view !== "3d" && <ToolSidebar />}
        {view !== "3d" && (
          <div className="relative min-w-0 flex-1 overflow-hidden">
            {loaded && <EditorCanvas />}
            <CanvasOverlay />
          </div>
        )}
        {view !== "2d" && <div className="min-w-0 flex-1 border-l">{loaded && <RoomViewer3D />}</div>}
        {loaded && <PropertiesPanel />}
      </div>
    </div>
  );
}
