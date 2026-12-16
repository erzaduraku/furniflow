"use client";

import {
  Bookmark,
  BrickWall,
  Box,
  Camera,
  Footprints,
  Maximize,
  Minimize,
  PanelTop,
  Presentation,
  RotateCcw,
  Ruler,
  Scan,
  SlidersHorizontal,
  Square,
  Tag,
  Trash2,
  type LucideIcon,
  PencilRuler,
} from "lucide-react";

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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

import type { SavedView } from "../../visualization/views";
import { useViewer, type VisualizationMode, type WallVisibility } from "../../visualization/viewer-store";

export type VisualizationCommands = {
  setMode: (mode: VisualizationMode) => void;
  resetCamera: () => void;
  fitRoom: () => void;
  toggleFullscreen: () => void;
  screenshot: () => void;
  saveView: () => void;
  applyView: (view: SavedView) => void;
};

function IconButton({ icon: Icon, label, onClick, pressed, className }: { icon: LucideIcon; label: string; onClick: () => void; pressed?: boolean; className?: string }) {
  return (
    <Button type="button" size="icon-sm" variant={pressed ? "secondary" : "ghost"} aria-label={label} aria-pressed={pressed} title={label} onClick={onClick} className={className}>
      <Icon aria-hidden />
    </Button>
  );
}

const MODES: { id: VisualizationMode; label: string; icon: LucideIcon }[] = [
  { id: "design", label: "Design", icon: PencilRuler },
  { id: "presentation", label: "Presentation", icon: Presentation },
  { id: "walkthrough", label: "Walkthrough", icon: Footprints },
];

/** Design / Presentation / Walkthrough switch (labels collapse to icons on narrow screens). */
export function ModeSwitch({ onChange }: { onChange: (mode: VisualizationMode) => void }) {
  const mode = useViewer((s) => s.mode);
  return (
    <div role="radiogroup" aria-label="Viewing mode" className="flex items-center rounded-md border bg-muted/40 p-0.5">
      {MODES.map((m) => (
        <button
          key={m.id}
          type="button"
          role="radio"
          aria-checked={mode === m.id}
          title={m.label}
          onClick={() => onChange(m.id)}
          className={cn(
            "flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground",
            mode === m.id && "bg-background text-foreground shadow-sm",
          )}
        >
          <m.icon className="size-3.5" aria-hidden />
          <span className="hidden md:inline">{m.label}</span>
        </button>
      ))}
    </div>
  );
}

function ViewsMenu({ commands, defaults }: { commands: VisualizationCommands; defaults: SavedView[] }) {
  const saved = useViewer((s) => s.savedViews);
  const deleteView = useViewer((s) => s.deleteView);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" size="sm" variant="ghost" title="Camera views" />}>
        <Bookmark aria-hidden /> <span className="hidden sm:inline">Views</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Default views</DropdownMenuLabel>
          {defaults.map((v) => (
            <DropdownMenuItem key={v.id} onClick={() => commands.applyView(v)}>
              {v.name}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Saved views</DropdownMenuLabel>
          {saved.length === 0 && <p className="px-2 py-1 text-xs text-muted-foreground">No saved views yet.</p>}
          {saved.map((v) => (
            <DropdownMenuItem key={v.id} onClick={() => commands.applyView(v)} className="justify-between">
              <span className="truncate">{v.name}</span>
              <button
                type="button"
                aria-label={`Delete view ${v.name}`}
                className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-destructive"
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
        <DropdownMenuItem onClick={commands.saveView}>Save current view…</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function WallsMenu({ walls }: { walls: { id: string; label: string }[] }) {
  const mode = useViewer((s) => s.walls);
  const hidden = useViewer((s) => s.hiddenWallIds);
  const { setWalls, toggleWall } = useViewer.getState();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" size="icon-sm" variant={mode === "all" && hidden.length === 0 ? "ghost" : "secondary"} aria-label="Walls" title="Walls" />}>
        <BrickWall aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Walls</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={mode} onValueChange={(v) => setWalls(v as WallVisibility)}>
            <DropdownMenuRadioItem value="all">Show walls</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="auto">Hide walls facing the camera</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="none">Hide all walls</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        {walls.length > 0 && mode !== "none" && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>Hide selected walls</DropdownMenuLabel>
              {walls.map((w) => (
                <DropdownMenuCheckboxItem key={w.id} checked={hidden.includes(w.id)} onCheckedChange={() => toggleWall(w.id)}>
                  {w.label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuGroup>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Camera, visibility and presentation controls (design and presentation modes). Scrolls instead of overflowing. */
export function VisualizationToolbar({
  commands,
  defaults,
  walls,
  fullscreen,
}: {
  commands: VisualizationCommands;
  defaults: SavedView[];
  walls: { id: string; label: string }[];
  fullscreen: boolean;
}) {
  const mode = useViewer((s) => s.mode);
  const projection = useViewer((s) => s.projection);
  const orthoView = useViewer((s) => s.orthoView);
  const ceiling = useViewer((s) => s.ceiling);
  const labels = useViewer((s) => s.labels);
  const roomDimensions = useViewer((s) => s.roomDimensions);
  const showSettings = useViewer((s) => s.showSettings);
  const { setProjection, setOrthoView, toggle } = useViewer.getState();

  return (
    <div role="toolbar" aria-label="3D view" className="flex items-center gap-0.5 overflow-x-auto border-b bg-background px-2 py-1 [scrollbar-width:thin]">
      <IconButton icon={RotateCcw} label="Reset camera" onClick={commands.resetCamera} />
      <IconButton icon={Scan} label="Fit room to screen" onClick={commands.fitRoom} />
      <ViewsMenu commands={commands} defaults={defaults} />
      <Separator orientation="vertical" className="mx-1 h-5" />
      <IconButton icon={Box} label="Perspective view" pressed={projection === "perspective"} onClick={() => setProjection("perspective")} />
      <IconButton icon={Square} label="Orthographic view" pressed={projection === "orthographic" && !orthoView} onClick={() => setProjection("orthographic")} />
      {(["front", "side", "top"] as const).map((v) => (
        <Button key={v} type="button" size="sm" variant={orthoView === v ? "secondary" : "ghost"} aria-pressed={orthoView === v} title={`Orthographic ${v} view`} onClick={() => setOrthoView(v)} className="px-2 capitalize">
          {v}
        </Button>
      ))}
      <Separator orientation="vertical" className="mx-1 h-5" />
      {mode === "presentation" && <IconButton icon={Ruler} label="Room dimensions" pressed={roomDimensions} onClick={() => toggle("roomDimensions")} />}
      <IconButton icon={Tag} label="Furniture labels" pressed={labels} onClick={() => toggle("labels")} />
      <IconButton icon={PanelTop} label="Ceiling" pressed={ceiling} onClick={() => toggle("ceiling")} />
      <WallsMenu walls={walls} />
      <IconButton icon={SlidersHorizontal} label="Lighting and scene settings" pressed={showSettings} onClick={() => toggle("showSettings")} />
      <Separator orientation="vertical" className="mx-1 h-5" />
      <Button type="button" size="sm" variant="ghost" onClick={() => commands.setMode("walkthrough")} title="Enter walkthrough (first person)">
        <Footprints aria-hidden /> <span className="hidden sm:inline">Walk</span>
      </Button>
      <IconButton icon={Camera} label="Screenshot (PNG download)" onClick={commands.screenshot} />
      <IconButton icon={fullscreen ? Minimize : Maximize} label={fullscreen ? "Exit full screen" : "Full screen"} onClick={commands.toggleFullscreen} />
    </div>
  );
}
