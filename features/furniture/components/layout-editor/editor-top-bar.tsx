"use client";

import { AlertTriangle, ArrowLeft, Box, Check, Footprints, LayoutGrid, Loader2, MoreHorizontal, Redo2, Trash2, Undo2, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

import { selectIsDirty, useLayoutEditor, type LayoutTool } from "../../editor/layout-store";
import { saveLayoutNow } from "../../editor/use-layout-persistence";
import type { SavedView } from "../../visualization/views";
import { useViewer, type WallVisibility } from "../../visualization/viewer-store";

/** Camera and view actions the top bar triggers (implemented by the editor around the 3D canvas). */
export type EditorCommands = {
  showPlan: () => void;
  show3D: () => void;
  walk: () => void;
  setPresentation: (on: boolean) => void;
  resetCamera: () => void;
  fitRoom: () => void;
  toggleFullscreen: () => void;
  screenshot: () => void;
  saveView: () => void;
  applyView: (view: SavedView) => void;
  openLayoutSettings: () => void;
};

type EditorView = "plan" | "3d" | "walk";

const VIEWS: { id: EditorView; label: string; icon: LucideIcon }[] = [
  { id: "plan", label: "Plani", icon: LayoutGrid },
  { id: "3d", label: "3D", icon: Box },
  { id: "walk", label: "Ec brenda", icon: Footprints },
];

const TOOLS: { id: LayoutTool; label: string; key: string }[] = [
  { id: "select", label: "Zgjidh", key: "V" },
  { id: "move", label: "Lëviz", key: "M" },
  { id: "rotate", label: "Rrotullo 90°", key: "R" },
];

const ORTHO_LABELS = { front: "Përpara", side: "Anash", top: "Sipër" } as const;

function SaveStatus() {
  const save = useLayoutEditor((s) => s.save);
  const dirty = useLayoutEditor(selectIsDirty);
  if (save.status === "saving") {
    return (
      <span role="status" className="flex items-center gap-1 text-xs text-muted-foreground">
        <Loader2 className="size-3.5 animate-spin" aria-hidden /> Po ruhet…
      </span>
    );
  }
  if (save.status === "error" || save.status === "conflict") {
    return (
      <span role="alert" className="flex max-w-56 items-center gap-1 truncate text-xs text-destructive" title={save.message ?? undefined}>
        <AlertTriangle className="size-3.5 shrink-0" aria-hidden /> {save.message ?? "Nuk u ruajt"}
      </span>
    );
  }
  if (dirty) return <span className="text-xs text-muted-foreground">Pa ruajtur</span>;
  return save.status === "saved" ? (
    <span role="status" className="flex items-center gap-1 text-xs text-muted-foreground">
      <Check className="size-3.5" aria-hidden /> Ruajtur
    </span>
  ) : null;
}

/** "Plani" | "3D" | "Ec brenda". */
function ViewSwitch({ commands }: { commands: EditorCommands }) {
  const view = useViewer((s): EditorView => (s.mode === "walkthrough" ? "walk" : s.orthoView === "top" ? "plan" : "3d"));
  const run = { plan: commands.showPlan, "3d": commands.show3D, walk: commands.walk };
  return (
    <div role="radiogroup" aria-label="Pamja" className="flex items-center rounded-lg border bg-muted/40 p-0.5">
      {VIEWS.map((v) => (
        <button
          key={v.id}
          type="button"
          role="radio"
          aria-checked={view === v.id}
          onClick={() => view !== v.id && run[v.id]()}
          className={cn(
            "flex h-10 min-w-11 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            view === v.id && "bg-background text-foreground shadow-sm",
          )}
        >
          <v.icon className="size-4" aria-hidden />
          <span className="hidden sm:inline">{v.label}</span>
          <span className="sr-only sm:hidden">{v.label}</span>
        </button>
      ))}
    </div>
  );
}

function MoreMenu({ commands, defaults, walls, fullscreen }: { commands: EditorCommands; defaults: SavedView[]; walls: { id: string; label: string }[]; fullscreen: boolean }) {
  const editable = useLayoutEditor((s) => s.canEdit);
  const tool = useLayoutEditor((s) => s.tool);
  const settings = useLayoutEditor((s) => s.settings);
  const selection = useLayoutEditor((s) => s.selection);
  const dirty = useLayoutEditor(selectIsDirty);
  const { setTool, updateSettings, regenerateCountertops, duplicateSelected, deleteSelected } = useLayoutEditor.getState();
  const mode = useViewer((s) => s.mode);
  const projection = useViewer((s) => s.projection);
  const orthoView = useViewer((s) => s.orthoView);
  const ceiling = useViewer((s) => s.ceiling);
  const labels = useViewer((s) => s.labels);
  const roomDimensions = useViewer((s) => s.roomDimensions);
  const showSettings = useViewer((s) => s.showSettings);
  const wallMode = useViewer((s) => s.walls);
  const hiddenWalls = useViewer((s) => s.hiddenWallIds);
  const saved = useViewer((s) => s.savedViews);
  const { setOrthoView, setProjection, toggle, setWalls, toggleWall, deleteView } = useViewer.getState();
  const design = mode === "design";
  const canEdit = editable && design;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="ghost" className="h-11 gap-1.5 px-3" aria-label="Më shumë veprime" />}>
        <span className="hidden md:inline">Më shumë</span>
        <MoreHorizontal aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-[80svh] w-64 overflow-y-auto">
        {canEdit && (
          <>
            <DropdownMenuGroup>
              <DropdownMenuLabel>Mjeti</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={tool} onValueChange={(v) => setTool(v as LayoutTool)}>
                {TOOLS.map((t) => (
                  <DropdownMenuRadioItem key={t.id} value={t.id}>
                    {t.label}
                    <DropdownMenuShortcut>{t.key}</DropdownMenuShortcut>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
            <DropdownMenuGroup>
              <DropdownMenuItem disabled={selection?.kind !== "cabinet" && selection?.kind !== "object"} onClick={duplicateSelected}>
                Dyfisho kabinetin
                <DropdownMenuShortcut>Ctrl+D</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" disabled={!selection} onClick={deleteSelected}>
                <Trash2 aria-hidden /> Fshi të zgjedhurin
                <DropdownMenuShortcut>Del</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem disabled={!dirty} onClick={() => void saveLayoutNow()}>
                Ruaj tani
                <DropdownMenuShortcut>Ctrl+S</DropdownMenuShortcut>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
          </>
        )}

        <DropdownMenuGroup>
          <DropdownMenuLabel>Kamera</DropdownMenuLabel>
          {(["front", "side", "top"] as const).map((v) => (
            <DropdownMenuCheckboxItem key={v} checked={orthoView === v} disabled={mode === "walkthrough"} onCheckedChange={() => setOrthoView(v)}>
              Pamje {ORTHO_LABELS[v].toLowerCase()}
            </DropdownMenuCheckboxItem>
          ))}
          <DropdownMenuCheckboxItem
            checked={projection === "orthographic"}
            disabled={mode === "walkthrough"}
            onCheckedChange={(on) => setProjection(on ? "orthographic" : "perspective")}
          >
            Projeksion ortografik
          </DropdownMenuCheckboxItem>
          <DropdownMenuItem disabled={mode === "walkthrough"} onClick={commands.fitRoom}>
            Përshtat dhomën
          </DropdownMenuItem>
          <DropdownMenuItem disabled={mode === "walkthrough"} onClick={commands.resetCamera}>
            Rivendos kamerën
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger disabled={mode === "walkthrough"}>Pamjet e ruajtura</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-60">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Pamjet standarde</DropdownMenuLabel>
                {defaults.map((v) => (
                  <DropdownMenuItem key={v.id} onClick={() => commands.applyView(v)}>
                    {v.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>Të ruajturat</DropdownMenuLabel>
                {saved.length === 0 && <p className="px-2 py-1 text-xs text-muted-foreground">Ende nuk ka pamje të ruajtura.</p>}
                {saved.map((v) => (
                  <DropdownMenuItem key={v.id} onClick={() => commands.applyView(v)} className="justify-between">
                    <span className="truncate">{v.name}</span>
                    <button
                      type="button"
                      aria-label={`Fshi pamjen ${v.name}`}
                      className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteView(v.id);
                      }}
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                    </button>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={commands.saveView}>Ruaj pamjen aktuale…</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuLabel>Shfaq</DropdownMenuLabel>
          {design && (
            <>
              <DropdownMenuCheckboxItem checked={settings.showDimensions} onCheckedChange={(on) => updateSettings({ showDimensions: on })}>
                Matjet
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem checked={settings.showGrid} onCheckedChange={(on) => updateSettings({ showGrid: on })}>
                Rrjeta
                <DropdownMenuShortcut>G</DropdownMenuShortcut>
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem checked={settings.snap.enabled} onCheckedChange={(on) => updateSettings({ snap: { enabled: on } })}>
                Ngjitja te muret dhe kabinetet
                <DropdownMenuShortcut>S</DropdownMenuShortcut>
              </DropdownMenuCheckboxItem>
            </>
          )}
          <DropdownMenuCheckboxItem checked={labels} onCheckedChange={() => toggle("labels")}>
            Emrat e kabineteve
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem checked={ceiling} disabled={mode === "walkthrough"} onCheckedChange={() => toggle("ceiling")}>
            Tavani
          </DropdownMenuCheckboxItem>
          {mode === "presentation" && (
            <DropdownMenuCheckboxItem checked={roomDimensions} onCheckedChange={() => toggle("roomDimensions")}>
              Përmasat e dhomës
            </DropdownMenuCheckboxItem>
          )}
          <DropdownMenuSub>
            <DropdownMenuSubTrigger disabled={mode === "walkthrough"}>Muret</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-64">
              <DropdownMenuRadioGroup value={wallMode} onValueChange={(v) => setWalls(v as WallVisibility)}>
                <DropdownMenuRadioItem value="all">Shfaq muret</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="auto">Fshih muret përballë kamerës</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="none">Fshih të gjitha muret</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
              {walls.length > 0 && wallMode !== "none" && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>Fshih murin</DropdownMenuLabel>
                    {walls.map((w) => (
                      <DropdownMenuCheckboxItem key={w.id} checked={hiddenWalls.includes(w.id)} onCheckedChange={() => toggleWall(w.id)}>
                        {w.label}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuGroup>
                </>
              )}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuLabel>Cilësimet</DropdownMenuLabel>
          {canEdit && <DropdownMenuItem onClick={commands.openLayoutSettings}>Ngjitja dhe hapësira…</DropdownMenuItem>}
          {canEdit && <DropdownMenuItem onClick={regenerateCountertops}>Rigjenero banakët</DropdownMenuItem>}
          <DropdownMenuCheckboxItem checked={showSettings} disabled={mode === "walkthrough"} onCheckedChange={() => toggle("showSettings")}>
            Drita dhe skena
          </DropdownMenuCheckboxItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuCheckboxItem checked={mode === "presentation"} disabled={mode === "walkthrough"} onCheckedChange={(on) => commands.setPresentation(on)}>
            Mënyra e prezantimit
          </DropdownMenuCheckboxItem>
          <DropdownMenuItem onClick={commands.screenshot}>Foto e ekranit (PNG)</DropdownMenuItem>
          <DropdownMenuItem onClick={commands.toggleFullscreen}>{fullscreen ? "Dil nga ekrani i plotë" : "Ekran i plotë"}</DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The editor's only toolbar: back + room name, the view switch, and undo/redo, save status and "Më shumë". */
export function EditorTopBar({
  backHref,
  roomName,
  commands,
  defaults,
  walls,
  fullscreen,
  actions,
}: {
  /** Price chip and screen switches, before the save status. */
  actions?: React.ReactNode;
  backHref: string;
  roomName: string;
  commands: EditorCommands;
  defaults: SavedView[];
  walls: { id: string; label: string }[];
  fullscreen: boolean;
}) {
  const editable = useLayoutEditor((s) => s.canEdit);
  const design = useViewer((s) => s.mode === "design");
  const canUndo = useLayoutEditor((s) => s.past.length > 0);
  const canRedo = useLayoutEditor((s) => s.future.length > 0);
  const { undo, redo } = useLayoutEditor.getState();

  return (
    <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-b bg-background px-2 py-1">
      <Link href={backHref} className="flex h-11 min-w-0 items-center gap-1.5 justify-self-start rounded-md px-2 text-sm hover:bg-muted" aria-label={`Kthehu te projekti (${roomName})`}>
        <ArrowLeft className="size-4 shrink-0" aria-hidden />
        <span className="truncate font-medium">{roomName}</span>
      </Link>
      <ViewSwitch commands={commands} />
      <div className="flex min-w-0 items-center gap-1 justify-self-end">
        {editable && design && (
          <>
            <Button type="button" variant="ghost" className="size-11" aria-label="Zhbëj (Ctrl+Z)" title="Zhbëj (Ctrl+Z)" onClick={undo} disabled={!canUndo}>
              <Undo2 aria-hidden />
            </Button>
            <Button type="button" variant="ghost" className="size-11" aria-label="Ribëj (Ctrl+Shift+Z)" title="Ribëj (Ctrl+Shift+Z)" onClick={redo} disabled={!canRedo}>
              <Redo2 aria-hidden />
            </Button>
          </>
        )}
        {actions}
        <div className="min-w-0 px-1">{editable ? <SaveStatus /> : <span className="text-xs text-muted-foreground">Vetëm për lexim</span>}</div>
        <MoreMenu commands={commands} defaults={defaults} walls={walls} fullscreen={fullscreen} />
      </div>
    </header>
  );
}
