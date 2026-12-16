"use client";

import { Star, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

import { normalizeHex, toggleSavedColor, useColorMemory } from "../../editor/color-memory";

/** Common furniture lacquer/paint shades (colours only, not catalog products). */
const PALETTE: { name: string; hex: string }[] = [
  { name: "Pure white", hex: "#f6f6f2" },
  { name: "Cream", hex: "#efe8d8" },
  { name: "Sand", hex: "#d9c8a9" },
  { name: "Taupe", hex: "#a39382" },
  { name: "Light grey", hex: "#cfd1d0" },
  { name: "Stone grey", hex: "#8d918f" },
  { name: "Anthracite", hex: "#3b3f44" },
  { name: "Black", hex: "#1c1c1c" },
  { name: "Sage", hex: "#a3b39c" },
  { name: "Forest green", hex: "#2f4a3a" },
  { name: "Petrol", hex: "#2c5561" },
  { name: "Navy", hex: "#22304a" },
  { name: "Dusty pink", hex: "#d6b2a8" },
  { name: "Terracotta", hex: "#b45f45" },
  { name: "Ochre", hex: "#c99a3c" },
  { name: "Walnut brown", hex: "#5b4030" },
];

function Chip({ hex, active, label, onClick }: { hex: string; active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      title={`${label} ${hex}`}
      aria-label={`${label} ${hex}`}
      aria-pressed={active}
      onClick={onClick}
      className={cn("size-6 rounded-full border shadow-inner outline-offset-2", active && "outline-2 outline-primary")}
      style={{ backgroundColor: hex }}
    />
  );
}

/** Palette, native colour picker, HEX field, recent and saved colours. `null` = use the material's own colour. */
export function ColorPicker({ value, onPick, disabled }: { value: string | null; onPick: (hex: string | null) => void; disabled: boolean }) {
  const { recent, saved } = useColorMemory();
  const [draft, setDraft] = useState<string | null>(null);
  const draftValid = draft === null || normalizeHex(draft) !== null;
  const commitDraft = () => {
    if (draft === null) return;
    const hex = normalizeHex(draft);
    if (hex) onPick(hex);
    setDraft(null);
  };

  return (
    <fieldset disabled={disabled} className="grid gap-2 disabled:opacity-50">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Colour palette">
        {PALETTE.map((c) => (
          <Chip key={c.hex} hex={c.hex} label={c.name} active={value === c.hex} onClick={() => onPick(c.hex)} />
        ))}
      </div>
      <div className="flex items-end gap-2">
        <div className="grid gap-1">
          <Label htmlFor="color-custom" className="text-xs">
            Custom
          </Label>
          <input
            id="color-custom"
            type="color"
            value={value ?? "#ffffff"}
            onChange={(e) => onPick(e.target.value.toLowerCase())}
            className="h-8 w-12 cursor-pointer rounded border bg-transparent p-0.5"
          />
        </div>
        <div className="grid flex-1 gap-1">
          <Label htmlFor="color-hex" className="text-xs">
            HEX
          </Label>
          <Input
            id="color-hex"
            className={cn("h-8 font-mono", !draftValid && "border-destructive")}
            placeholder="#rrggbb"
            maxLength={7}
            value={draft ?? value ?? ""}
            aria-invalid={!draftValid}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitDraft}
            onKeyDown={(e) => e.key === "Enter" && commitDraft()}
          />
        </div>
        <Button type="button" size="icon-sm" variant="outline" disabled={!value} aria-label={value && saved.includes(value) ? "Remove from saved colours" : "Save colour"} onClick={() => value && toggleSavedColor(value)}>
          <Star className={cn(value && saved.includes(value) && "fill-current")} aria-hidden />
        </Button>
        <Button type="button" size="sm" variant="ghost" disabled={!value} onClick={() => onPick(null)}>
          <X aria-hidden /> Material colour
        </Button>
      </div>
      {recent.length > 0 && (
        <div className="grid gap-1">
          <p className="text-xs text-muted-foreground">Recently used</p>
          <div className="flex flex-wrap gap-1.5">
            {recent.map((hex) => (
              <Chip key={hex} hex={hex} label="Recent" active={value === hex} onClick={() => onPick(hex)} />
            ))}
          </div>
        </div>
      )}
      <div className="grid gap-1">
        <p className="text-xs text-muted-foreground">Saved {saved.length === 0 && "(use ☆ to save the current colour)"}</p>
        {saved.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {saved.map((hex) => (
              <Chip key={hex} hex={hex} label="Saved" active={value === hex} onClick={() => onPick(hex)} />
            ))}
          </div>
        )}
      </div>
    </fieldset>
  );
}
