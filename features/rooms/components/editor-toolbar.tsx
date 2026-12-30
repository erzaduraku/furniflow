"use client";

import {
  Armchair,
  AlertCircle,
  ArrowLeft,
  Check,
  Grid3x3,
  Loader2,
  Magnet,
  Maximize,
  Redo2,
  Ruler,
  Save,
  Undo2,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

import { validateRoom } from "../calculations/validation";
import { zoomBy, ZOOM_STEP } from "../editor/commands";
import { saveRoomNow } from "../hooks/use-room-persistence";
import { selectIsDirty, useRoomEditor } from "../store/editor-store";
import { FurnitureLink } from "./furniture-link";

export type EditorView = "2d" | "split" | "3d";
const VIEWS: { value: EditorView; label: string }[] = [
  { value: "2d", label: "2D" },
  { value: "split", label: "Ndarë" },
  { value: "3d", label: "3D" },
];

const GRID_SIZES = [10, 50, 100, 500].map((mm) => ({ value: String(mm), label: `${mm} mm` }));

function IconButton({
  icon: Icon,
  label,
  onClick,
  disabled,
  pressed,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
}) {
  return (
    <Button
      type="button"
      size="icon"
      variant={pressed ? "secondary" : "ghost"}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon aria-hidden />
    </Button>
  );
}

function SaveStatus() {
  const status = useRoomEditor((s) => s.save.status);
  const message = useRoomEditor((s) => s.save.message);
  const dirty = useRoomEditor(selectIsDirty);
  const doc = useRoomEditor((s) => s.doc);
  const problems = useMemo(() => (doc ? validateRoom(doc).length : 0), [doc]);

  let content: React.ReactNode;
  let tone = "text-muted-foreground";
  if (status === "saving") content = <><Loader2 className="size-3.5 animate-spin" aria-hidden /> Po ruhet…</>;
  else if (status === "conflict" || (status === "error" && dirty)) {
    tone = "text-destructive";
    content = <><AlertCircle className="size-3.5" aria-hidden /> {message}</>;
  } else if (dirty && problems > 0) {
    tone = "text-destructive";
    content = <><AlertCircle className="size-3.5" aria-hidden /> Rregullo {problems} {problems === 1 ? "problem" : "probleme"} për ta ruajtur</>;
  } else if (dirty) content = "Ndryshime të paruajtura";
  else content = <><Check className="size-3.5" aria-hidden /> Të gjitha ndryshimet u ruajtën</>;

  return (
    <p role="status" aria-live="polite" className={cn("flex max-w-80 items-center gap-1 truncate text-xs", tone)} title={typeof message === "string" ? message : undefined}>
      {content}
    </p>
  );
}

export function EditorToolbar({
  backHref,
  projectName,
  furnitureHref,
  view,
  onViewChange,
}: {
  backHref: string;
  projectName: string;
  furnitureHref: string;
  view: EditorView;
  onViewChange: (view: EditorView) => void;
}) {
  const name = useRoomEditor((s) => s.doc?.name ?? "");
  const roomId = useRoomEditor((s) => s.doc?.id);
  const canEdit = useRoomEditor((s) => s.canEdit);
  const canUndo = useRoomEditor((s) => s.past.length > 0);
  const canRedo = useRoomEditor((s) => s.future.length > 0);
  const settings = useRoomEditor((s) => s.settings);
  const scale = useRoomEditor((s) => s.viewport.scale);
  const dirty = useRoomEditor(selectIsDirty);
  const saving = useRoomEditor((s) => s.save.status === "saving");
  const { undo, redo, fitToScreen, updateSettings } = useRoomEditor.getState();

  return (
    <div className="flex flex-wrap items-center gap-1 border-b bg-background px-2 py-1.5">
      <Link href={backHref} className="flex min-w-0 items-center gap-1 rounded-md px-1.5 py-1 text-sm hover:bg-muted" title="Kthehu te dhomat">
        <ArrowLeft className="size-4 shrink-0" aria-hidden />
        <span className="truncate text-muted-foreground">{projectName} /</span>
        <span className="truncate font-medium">{name}</span>
      </Link>

      <Separator orientation="vertical" className="mx-1 h-6" />
      {canEdit && (
        <>
          <Button type="button" size="sm" onClick={() => void saveRoomNow()} disabled={!dirty || saving} title="Ruaj (Ctrl+S)">
            <Save aria-hidden /> Ruaj
          </Button>
          <IconButton icon={Undo2} label="Zhbëj (Ctrl+Z)" onClick={undo} disabled={!canUndo} />
          <IconButton icon={Redo2} label="Ribëj (Ctrl+Shift+Z)" onClick={redo} disabled={!canRedo} />
          <Separator orientation="vertical" className="mx-1 h-6" />
        </>
      )}
      <div role="group" aria-label="Pamja" className="flex rounded-md border p-0.5">
        {VIEWS.map((v) => (
          <Button key={v.value} type="button" size="xs" variant={view === v.value ? "secondary" : "ghost"} aria-pressed={view === v.value} onClick={() => onViewChange(v.value)}>
            {v.label}
          </Button>
        ))}
      </div>
      {roomId && (
        <Button size="sm" variant="outline" render={<FurnitureLink href={furnitureHref} />} nativeButton={false} title="Vendos mobilie në këtë dhomë">
          <Armchair aria-hidden /> Mobiliet
        </Button>
      )}
      {view !== "3d" && (
        <>
      <Separator orientation="vertical" className="mx-1 h-6" />
      <IconButton icon={ZoomOut} label="Zvogëlo (-)" onClick={() => zoomBy(1 / ZOOM_STEP)} />
      <span className="w-12 text-center text-xs tabular-nums text-muted-foreground" title="Zmadhimi (100% = 1 px për 10 mm)">
        {Math.round(scale * 1000)}%
      </span>
      <IconButton icon={ZoomIn} label="Zmadho (+)" onClick={() => zoomBy(ZOOM_STEP)} />
      <IconButton icon={Maximize} label="Përshtat dhomën në ekran (F)" onClick={fitToScreen} />
      <Separator orientation="vertical" className="mx-1 h-6" />
      <IconButton icon={Grid3x3} label="Rrjeta (G)" pressed={settings.showGrid} onClick={() => updateSettings({ showGrid: !settings.showGrid })} />
      <IconButton icon={Magnet} label="Kap te rrjeta (S)" pressed={settings.snap} onClick={() => updateSettings({ snap: !settings.snap })} />
      <Select items={GRID_SIZES} value={String(settings.gridMm)} onValueChange={(value) => value && updateSettings({ gridMm: Number(value) })}>
        <SelectTrigger size="sm" className="w-24" aria-label="Madhësia e rrjetës">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {GRID_SIZES.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <IconButton
        icon={Ruler}
        label="Masat (M)"
        pressed={settings.showMeasurements}
        onClick={() => updateSettings({ showMeasurements: !settings.showMeasurements })}
      />
        </>
      )}

      <div className="ml-auto pl-2">{canEdit ? <SaveStatus /> : <p className="text-xs text-muted-foreground">Vetëm për lexim</p>}</div>
    </div>
  );
}
