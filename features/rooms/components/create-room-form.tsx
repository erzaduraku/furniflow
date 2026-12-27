"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Loader2 } from "lucide-react";
import { useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

import { createRoom } from "../actions/room-actions";
import { ROOM_TYPE_ITEMS } from "../format";
import { createRoomSchema, type CreateRoomField, type CreateRoomValues } from "../schemas/room-forms";

const SHAPES = [
  { value: "rectangle", label: "Drejtkëndëshe", description: "Katër mure sipas gjerësisë dhe gjatësisë." },
  { value: "polygon", label: "Formë e lirë", description: "Fillon nga gjerësia × gjatësia, pastaj vizato ose ndrysho konturin." },
] as const;

const DEFAULTS: CreateRoomValues = {
  name: "",
  roomType: "kitchen",
  shape: "rectangle",
  widthMm: 4000,
  lengthMm: 3000,
  ceilingHeightMm: 2600,
  wallThicknessMm: 100,
};

/** Step-by-step creation: type → width and length → height → create. Walls are edited in the editor. */
export function CreateRoomForm({ projectId }: { projectId: string }) {
  const [pending, startTransition] = useTransition();
  const form = useForm<CreateRoomValues>({ resolver: zodResolver(createRoomSchema), defaultValues: DEFAULTS, mode: "onTouched" });
  const { errors } = form.formState;
  const shape = useWatch({ control: form.control, name: "shape" });

  const onSubmit = form.handleSubmit((values) => {
    startTransition(async () => {
      // On success the action redirects to the editor.
      const result = await createRoom(projectId, values);
      for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
        form.setError(field as CreateRoomField, { message }, { shouldFocus: true });
      }
      if (result.error) form.setError("root", { message: result.error });
    });
  });

  const field = (name: CreateRoomField, label: string, suffix?: string) => {
    const id = `room-${name}`;
    const error = errors[name]?.message;
    const numeric = name !== "name";
    return (
      <div className="grid gap-2">
        <Label htmlFor={id}>{label}</Label>
        <div className="relative">
          <Input
            id={id}
            type={numeric ? "number" : "text"}
            inputMode={numeric ? "numeric" : undefined}
            step={numeric ? 1 : undefined}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${id}-error` : undefined}
            className={suffix ? "pr-10" : undefined}
            {...form.register(name, numeric ? { valueAsNumber: true } : undefined)}
          />
          {suffix && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">{suffix}</span>}
        </div>
        {error && (
          <p id={`${id}-error`} className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    );
  };

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      {errors.root?.message && (
        <Alert variant="destructive" role="alert">
          <AlertCircle aria-hidden />
          <AlertDescription>{errors.root.message}</AlertDescription>
        </Alert>
      )}

      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">1. Forma e dhomës</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {SHAPES.map((option) => (
            <label
              key={option.value}
              className={cn(
                "flex cursor-pointer flex-col gap-0.5 rounded-lg border p-3 text-sm has-focus-visible:ring-2 has-focus-visible:ring-ring",
                shape === option.value && "border-primary bg-primary/5",
              )}
            >
              <span className="flex items-center gap-2 font-medium">
                <input type="radio" value={option.value} className="accent-primary" {...form.register("shape")} />
                {option.label}
              </span>
              <span className="text-xs text-muted-foreground">{option.description}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        {field("name", "Emri i dhomës")}
        <div className="grid gap-2">
          <Label htmlFor="room-roomType">Lloji i dhomës</Label>
          <Controller
            control={form.control}
            name="roomType"
            render={({ field: control }) => (
              <Select items={ROOM_TYPE_ITEMS} value={control.value} onValueChange={(value) => value && control.onChange(value)}>
                <SelectTrigger id="room-roomType" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROOM_TYPE_ITEMS.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
      </div>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-medium">2. Masat e brendshme</legend>
        {field("widthMm", "Gjerësia", "mm")}
        {field("lengthMm", "Gjatësia", "mm")}
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-medium">3. Lartësia dhe muret</legend>
        {field("ceilingHeightMm", "Lartësia e dhomës", "mm")}
        {field("wallThicknessMm", "Trashësia e mureve", "mm")}
      </fieldset>

      <div>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          4. Krijo dhomën
        </Button>
      </div>
    </form>
  );
}
