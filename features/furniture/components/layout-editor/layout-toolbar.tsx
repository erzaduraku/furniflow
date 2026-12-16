"use client";

import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Grid3x3,
  Loader2,
  Magnet,
  Move,
  MousePointer2,
  Redo2,
  RotateCw,
  Ruler,
  Save,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

import { selectIsDirty, useLayoutEditor, type LayoutTool } from "../../editor/layout-store";
import { saveLayoutNow } from "../../editor/use-layout-persistence";
import { useViewer, type VisualizationMode } from "../../visualization/viewer-store";
import { ModeSwitch } from "../visualization/visualization-toolbar";

export type ViewCommands = { zoomIn: () => void; zoomOut: () => void; resetCamera: () => void; toggleFullscreen: () => void };

function IconButton({ icon: Icon, label, onClick, pressed, disabled }: { icon: LucideIcon; label: string; onClick: () => void; pressed?: boolean; disabled?: boolean }) {
  return (
    <Button type="button" size="icon-sm" variant={pressed ? "secondary" : "ghost"} aria-label={label} aria-pressed={pressed} title={label} onClick={onClick} disabled={disabled}>
      <Icon aria-hidden />
    </Button>
  );
}

const TOOLS: { id: LayoutTool; icon: LucideIcon; label: string }[] = [
  { id: "select", icon: MousePointer2, label: "Select (V): click selects, drag a selected cabinet to move it" },
  { id: "move", icon: Move, label: "Move (M): drag any cabinet" },
  { id: "rotate", icon: RotateCw, label: "Rotate (R): click a selected cabinet to turn it 90°" },
];

function SaveStatus() {
  const save = useLayoutEditor((s) => s.save);
  const dirty = useLayoutEditor(selectIsDirty);
  if (save.status === "saving") {
    return (
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        <Loader2 className="size-3.5 animate-spin" aria-hidden /> Saving…
      </span>
    );
  }
  if (save.status === "error" || save.status === "conflict") {
    return (
      <span role="alert" className="flex max-w-80 items-center gap-1 truncate text-xs text-destructive" title={save.message ?? undefined}>
        <AlertTriangle className="size-3.5 shrink-0" aria-hidden /> {save.message ?? "Not saved"}
      </span>
    );
  }
  if (dirty) return <span className="text-xs text-muted-foreground">Unsaved changes</span>;
  return save.status === "saved" ? (
    <span className="flex items-center gap-1 text-xs text-muted-foreground">
      <Check className="size-3.5" aria-hidden /> Saved
    </span>
  ) : null;
}

export function LayoutToolbar({ backHref, title, commands, onModeChange }: { backHref: string; title: string; commands: ViewCommands; onModeChange: (mode: VisualizationMode) => void }) {
  const design = useViewer((s) => s.mode === "design");
  const editable = useLayoutEditor((s) => s.canEdit);
  const canEdit = editable && design;
  const canUndo = useLayoutEditor((s) => s.past.length > 0);
  const canRedo = useLayoutEditor((s) => s.future.length > 0);
  const tool = useLayoutEditor((s) => s.tool);
  const settings = useLayoutEditor((s) => s.settings);
  const selection = useLayoutEditor((s) => s.selection);
  const dirty = useLayoutEditor(selectIsDirty);
  const saving = useLayoutEditor((s) => s.save.status === "saving");
  const { undo, redo, setTool, duplicateSelected, deleteSelected, updateSettings } = useLayoutEditor.getState();

  return (
    <div role="toolbar" aria-label="Furniture editor" className="flex flex-wrap items-center gap-1 border-b bg-background px-2 py-1.5">
      <Link href={backHref} className="flex min-w-0 items-center gap-1 rounded-md px-1.5 py-1 text-sm hover:bg-muted" title="Back to the room">
        <ArrowLeft className="size-4 shrink-0" aria-hidden />
        <span className="truncate font-medium">{title}</span>
      </Link>
      <Separator orientation="vertical" className="mx-1 h-6" />
      {canEdit && (
        <>
          <Button type="button" size="sm" onClick={() => void saveLayoutNow()} disabled={!dirty || saving} title="Save (Ctrl+S)">
            <Save aria-hidden /> Save
          </Button>
          <IconButton icon={Undo2} label="Undo (Ctrl+Z)" onClick={undo} disabled={!canUndo} />
          <IconButton icon={Redo2} label="Redo (Ctrl+Shift+Z)" onClick={redo} disabled={!canRedo} />
          <Separator orientation="vertical" className="mx-1 h-6" />
          {TOOLS.map((t) => (
            <IconButton key={t.id} icon={t.icon} label={t.label} pressed={tool === t.id} onClick={() => setTool(t.id)} />
          ))}
          <IconButton icon={Copy} label="Duplicate (Ctrl+D)" onClick={duplicateSelected} disabled={selection?.kind !== "cabinet"} />
          <IconButton icon={Trash2} label="Delete (Del)" onClick={deleteSelected} disabled={!selection} />
          <Separator orientation="vertical" className="mx-1 h-6" />
        </>
      )}
      {design && (
        <>
          <IconButton icon={ZoomOut} label="Zoom out" onClick={commands.zoomOut} />
          <IconButton icon={ZoomIn} label="Zoom in" onClick={commands.zoomIn} />
          <Separator orientation="vertical" className="mx-1 h-6" />
          <IconButton icon={Ruler} label="Dimensions" pressed={settings.showDimensions} onClick={() => updateSettings({ showDimensions: !settings.showDimensions })} />
          <IconButton icon={Grid3x3} label="Grid (G)" pressed={settings.showGrid} onClick={() => updateSettings({ showGrid: !settings.showGrid })} />
          <IconButton icon={Magnet} label="Snapping to walls, corners and cabinets (S)" pressed={settings.snap.enabled} onClick={() => updateSettings({ snap: { enabled: !settings.snap.enabled } })} />
          <Separator orientation="vertical" className="mx-1 h-6" />
        </>
      )}
      <ModeSwitch onChange={onModeChange} />
      <div className="ml-auto pl-2">{editable ? <SaveStatus /> : <p className="text-xs text-muted-foreground">Read only</p>}</div>
    </div>
  );
}
