"use client";

import {
  AppWindow,
  BrickWall,
  Box,
  CircleDot,
  Columns3,
  Cylinder,
  DoorOpen,
  Droplet,
  Fan,
  Heater,
  MousePointer2,
  PenTool,
  Plug,
  ToggleLeft,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";

import { useRoomEditor } from "../store/editor-store";
import { ELEMENT_TOOLS, OPENING_TOOLS, ROOM_TOOLS, type ToolDefinition, type ToolId } from "../tools/tool-config";

const ICONS: Partial<Record<ToolId, LucideIcon>> = {
  select: MousePointer2,
  outline: PenTool,
  wall: BrickWall,
  door: DoorOpen,
  window: AppWindow,
  "obstacle:column": Columns3,
  "obstacle:radiator": Heater,
  "obstacle:socket": Plug,
  "obstacle:switch": ToggleLeft,
  "obstacle:water_connection": Droplet,
  "obstacle:drainage": CircleDot,
  "obstacle:vent": Fan,
  "obstacle:pipe": Cylinder,
  "obstacle:other": Box,
};

function ToolGroup({ title, tools }: { title: string; tools: ToolDefinition[] }) {
  const active = useRoomEditor((s) => s.tool);
  const setTool = useRoomEditor((s) => s.setTool);
  return (
    <div className="space-y-1">
      <p className="px-2 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{title}</p>
      {tools.map((tool) => {
        const Icon = ICONS[tool.id] ?? Box;
        const selected = active === tool.id;
        return (
          <button
            key={tool.id}
            type="button"
            aria-pressed={selected}
            title={tool.shortcut ? `${tool.hint} (${tool.shortcut})` : tool.hint}
            onClick={() => setTool(tool.id)}
            className={cn(
              "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
              selected && "bg-primary text-primary-foreground hover:bg-primary/90",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{tool.label}</span>
            {tool.shortcut && <kbd className="ml-auto text-[10px] opacity-60">{tool.shortcut}</kbd>}
          </button>
        );
      })}
    </div>
  );
}

export function ToolSidebar() {
  return (
    <nav aria-label="Veglat e editorit" className="flex w-48 shrink-0 flex-col gap-4 overflow-y-auto border-r bg-background p-2">
      <ToolGroup title="Dhoma" tools={ROOM_TOOLS} />
      <ToolGroup title="Hapjet" tools={OPENING_TOOLS} />
      <ToolGroup title="Elementet" tools={ELEMENT_TOOLS} />
    </nav>
  );
}
