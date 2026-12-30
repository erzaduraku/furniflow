"use client";

import { useId, useState, type MouseEvent, type ReactNode } from "react";

import { designButton } from "@/components/layout/design";
import { cn } from "@/lib/utils";

import { WIZARD_LABELS as L } from "../labels";
import { flushKitchen } from "../saving";
import type { StepSlug } from "../steps";
import { useWizard } from "./kitchen-wizard";

/** Side panel plus main card, as on every step of the wizard. `side` says on which side the panel stands; `top` goes over both. */
export function StepLayout({ panel, children, side = "left", top }: { panel: ReactNode; children: ReactNode; side?: "left" | "right"; top?: ReactNode }) {
  const aside = (
    <div className={cn("flex w-full flex-col gap-4 rounded-xl border bg-card p-5.5 lg:shrink-0", side === "left" ? "lg:w-[340px]" : "lg:w-[380px]")}>{panel}</div>
  );
  return (
    <main className="flex-1 space-y-5 px-4 py-5 md:px-6">
      {top}
      <div className="flex flex-col items-stretch gap-5 lg:flex-row lg:items-start">
        {side === "left" && aside}
        <div className="min-w-0 flex-1 space-y-4">{children}</div>
        {side === "right" && aside}
      </div>
    </main>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("rounded-xl border bg-card p-5", className)}>{children}</section>;
}

export function PlanHeader({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="font-semibold">{title}</h2>
      {hint && <p className="text-[13px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function StepTitle({ title, hint }: { title: string; hint: string }) {
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-1 text-[13px] leading-snug text-muted-foreground">{hint}</p>
    </div>
  );
}

export const FieldLabel = ({ children }: { children: ReactNode }) => <p className="mb-2 text-[13px] font-semibold text-ink-2">{children}</p>;

/** To the 3D editor: a full page load, after the last edits are saved. */
export function ProLink({ roomId }: { roomId: string | null }) {
  const { project } = useWizard();
  const href = `/projects/${project.id}/rooms/${roomId}/furniture`;
  const open = async (e: MouseEvent) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    // Opens even when that fails: a kitchen with problems may need the editor. The browser then asks first.
    await flushKitchen();
    window.location.assign(href);
  };
  return (
    <a href={href} onClick={(e) => void open(e)} className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline">
      {L.pro} ›
    </a>
  );
}

export function StepButtons({ back, next, nextLabel, disabled }: { back?: StepSlug; next: StepSlug; nextLabel: string; disabled?: boolean }) {
  const { go, leaving } = useWizard();
  return (
    <div className="mt-auto flex flex-wrap justify-between gap-2 pt-2">
      {back && (
        <button type="button" onClick={() => go(back)} disabled={leaving} className={designButton("secondary", "h-12 px-4.5")}>
          {L.back}
        </button>
      )}
      <button type="button" onClick={() => go(next)} disabled={leaving || disabled} className={designButton("primary", "ml-auto h-12")}>
        {nextLabel}
      </button>
    </div>
  );
}

/** Whole millimetres. Applied on Enter or on leaving the field: a half-typed number must not reshape the room. */
export function MmField({
  label,
  value,
  min,
  max,
  disabled,
  error,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  disabled?: boolean;
  error?: string | null;
  onChange: (value: number) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const typed = draft === null ? value : Number(draft);
  const outside = draft !== null && (!/^\d+$/.test(draft) || typed < min || typed > max);
  const message = outside ? L.errors.range(min, max) : error;
  const commit = () => {
    if (draft !== null && !outside && typed !== value) onChange(typed);
    setDraft(null);
  };
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-semibold text-ink-2">
        {label}
      </label>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        value={draft ?? String(value)}
        disabled={disabled}
        aria-invalid={Boolean(message)}
        aria-describedby={message ? `${id}-error` : undefined}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setDraft(e.target.value.trim())}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        onBlur={commit}
        className="h-11 w-full rounded-lg border border-line-strong bg-card px-3 text-[15px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:bg-surface-2 disabled:text-muted-foreground aria-invalid:border-destructive"
      />
      {message && (
        <p id={`${id}-error`} className="mt-1 text-xs text-destructive">
          {message}
        </p>
      )}
    </div>
  );
}

/** Choice drawn as a row of pills or tiles; one is on. */
export function Choices<T extends string | number>({
  label,
  options,
  value,
  disabled,
  onChange,
  itemClassName,
}: {
  label: string;
  options: readonly { value: T; label: ReactNode; title?: string; disabled?: boolean }[];
  value: T | null;
  disabled?: boolean;
  onChange: (value: T) => void;
  itemClassName?: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          aria-pressed={o.value === value}
          disabled={disabled || o.disabled}
          onClick={() => onChange(o.value)}
          className={cn(
            "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-line-strong bg-card px-3.5 text-sm hover:border-primary disabled:opacity-45",
            o.value === value && "border-primary bg-accent font-semibold text-primary ring-1 ring-primary",
            itemClassName,
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Colour from the finish data, not from the theme. */
export const Swatch = ({ color, className }: { color: string; className?: string }) => (
  <span aria-hidden className={cn("size-4 shrink-0 rounded-full border border-foreground/20", className)} style={{ backgroundColor: color }} />
);
