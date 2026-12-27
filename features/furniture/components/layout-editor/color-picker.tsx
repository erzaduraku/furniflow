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
  { name: "E bardhë e pastër", hex: "#f6f6f2" },
  { name: "Krem", hex: "#efe8d8" },
  { name: "Rërë", hex: "#d9c8a9" },
  { name: "Gri në kafe", hex: "#a39382" },
  { name: "Gri e çelët", hex: "#cfd1d0" },
  { name: "Gri guri", hex: "#8d918f" },
  { name: "Antracit", hex: "#3b3f44" },
  { name: "E zezë", hex: "#1c1c1c" },
  { name: "Jeshile sherebele", hex: "#a3b39c" },
  { name: "Jeshile pylli", hex: "#2f4a3a" },
  { name: "Blu petrol", hex: "#2c5561" },
  { name: "Blu marine", hex: "#22304a" },
  { name: "Rozë e zbehtë", hex: "#d6b2a8" },
  { name: "Terrakotë", hex: "#b45f45" },
  { name: "Okër", hex: "#c99a3c" },
  { name: "Kafe arre", hex: "#5b4030" },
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
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Paleta e ngjyrave">
        {PALETTE.map((c) => (
          <Chip key={c.hex} hex={c.hex} label={c.name} active={value === c.hex} onClick={() => onPick(c.hex)} />
        ))}
      </div>
      <div className="flex items-end gap-2">
        <div className="grid gap-1">
          <Label htmlFor="color-custom" className="text-xs">
            Tjetër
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
        <Button type="button" size="icon-sm" variant="outline" disabled={!value} aria-label={value && saved.includes(value) ? "Hiqe nga ngjyrat e ruajtura" : "Ruaj ngjyrën"} onClick={() => value && toggleSavedColor(value)}>
          <Star className={cn(value && saved.includes(value) && "fill-current")} aria-hidden />
        </Button>
        <Button type="button" size="sm" variant="ghost" disabled={!value} onClick={() => onPick(null)}>
          <X aria-hidden /> Ngjyra e materialit
        </Button>
      </div>
      {recent.length > 0 && (
        <div className="grid gap-1">
          <p className="text-xs text-muted-foreground">Përdorur së fundi</p>
          <div className="flex flex-wrap gap-1.5">
            {recent.map((hex) => (
              <Chip key={hex} hex={hex} label="Së fundi" active={value === hex} onClick={() => onPick(hex)} />
            ))}
          </div>
        </div>
      )}
      <div className="grid gap-1">
        <p className="text-xs text-muted-foreground">Të ruajtura {saved.length === 0 && "(me ☆ ruhet ngjyra aktuale)"}</p>
        {saved.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {saved.map((hex) => (
              <Chip key={hex} hex={hex} label="E ruajtur" active={value === hex} onClick={() => onPick(hex)} />
            ))}
          </div>
        )}
      </div>
    </fieldset>
  );
}
