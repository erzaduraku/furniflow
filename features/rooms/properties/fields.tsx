"use client";

import { Copy, Trash2 } from "lucide-react";
import type { ComponentProps } from "react";
import { Controller, type Control, type FieldError, type FieldValues, type Path, type UseFormRegisterReturn } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { deleteSelection, duplicateSelection } from "../editor/commands";
import { useRoomEditor } from "../store/editor-store";
import type { RoomDocument } from "../types";

/** Applies a form edit as one undo step; returns why it was rejected (invalid geometry), or null. */
export function applyEdit(edit: (doc: RoomDocument) => RoomDocument): string | null {
  const s = useRoomEditor.getState();
  s.setNotice(null);
  if (s.apply(edit, { reject: "new-issues" })) return null;
  return useRoomEditor.getState().notice;
}

export function Field({
  id,
  label,
  error,
  suffix,
  hint,
  register,
  ...input
}: {
  id: string;
  label: string;
  error?: FieldError;
  suffix?: string;
  hint?: string;
  register: UseFormRegisterReturn;
} & Omit<ComponentProps<typeof Input>, "id">) {
  return (
    <div className="grid gap-1">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <div className="relative">
        <Input
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={suffix ? "h-8 pr-9" : "h-8"}
          {...input}
          {...register}
        />
        {suffix && <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs text-muted-foreground">{suffix}</span>}
      </div>
      {hint && !error && <p className="text-[11px] text-muted-foreground">{hint}</p>}
      {error?.message && (
        <p id={`${id}-error`} className="text-[11px] text-destructive">
          {error.message}
        </p>
      )}
    </div>
  );
}

/** Numeric millimeter input (`valueAsNumber`: empty → NaN, handled by the schemas). */
export const mmInput = { type: "number", inputMode: "numeric", step: 1, suffix: "mm" } as const;

export function SelectField<T extends FieldValues, O extends FieldValues>({
  control,
  name,
  id,
  label,
  items,
  onCommit,
}: {
  control: Control<T, unknown, O>;
  name: Path<T>;
  id: string;
  label: string;
  items: { value: string; label: string }[];
  onCommit: () => void;
}) {
  return (
    <div className="grid gap-1">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <Select
            items={items}
            value={field.value as string}
            onValueChange={(value) => {
              if (value === null) return;
              field.onChange(value);
              onCommit();
            }}
          >
            <SelectTrigger id={id} size="sm" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {items.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      />
    </div>
  );
}

export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-md bg-destructive/10 px-2 py-1.5 text-xs text-destructive">
      {message}
    </p>
  );
}

export function ItemActions({ canDuplicate = true, deleteLabel = "Delete" }: { canDuplicate?: boolean; deleteLabel?: string }) {
  return (
    <div className="flex gap-2">
      {canDuplicate && (
        <Button type="button" size="sm" variant="outline" onClick={duplicateSelection} title="Duplicate (Ctrl+D)">
          <Copy aria-hidden /> Duplicate
        </Button>
      )}
      <Button type="button" size="sm" variant="outline" onClick={deleteSelection} title="Delete (Del)" className="text-destructive">
        <Trash2 aria-hidden /> {deleteLabel}
      </Button>
    </div>
  );
}

export function PanelSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
      {children}
    </section>
  );
}
