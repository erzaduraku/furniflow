"use client";

import { useActionState, useEffect, useId, useState, useTransition } from "react";
import Link from "next/link";
import { AlertCircle, Bath, BedDouble, CookingPot, DoorClosed, Loader2, Search, Shapes, Sofa, type LucideIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { searchCustomersForProject, startProject, type CustomerHit, type StartProjectState } from "../actions/start-project-actions";
import { NEW_PROJECT_LABELS as L } from "../labels";
import { START_PROJECT_TYPES } from "../schemas/start-project";

const TYPE_ICONS: Record<(typeof START_PROJECT_TYPES)[number], LucideIcon> = {
  kitchen: CookingPot,
  wardrobe: DoorClosed,
  bedroom: BedDouble,
  living_room: Sofa,
  bathroom: Bath,
  custom_furniture: Shapes,
};

const INPUT = "h-12 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-destructive sm:text-sm";

function StepCard({ number, title, children }: { number: number; title: string; children: React.ReactNode }) {
  const id = `step-${number}-title`;
  return (
    <section aria-labelledby={id} className="rounded-xl border bg-card p-5 sm:p-6">
      <h2 id={id} className="mb-4 flex items-center gap-3 text-lg font-semibold">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm text-primary-foreground" aria-hidden>
          {number}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1 text-sm text-destructive">
      {message}
    </p>
  );
}

function TextField({ name, label, error, ...props }: { name: string; label: string; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = `field-${name}`;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <input id={id} name={name} className={INPUT} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} {...props} />
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

export function StartProjectForm({ initialCustomer }: { initialCustomer: CustomerHit | null }) {
  const [state, formAction, pending] = useActionState<StartProjectState, FormData>(startProject, {});
  const errors = state.fieldErrors ?? {};
  const listId = useId();

  const [customer, setCustomer] = useState<CustomerHit | null>(initialCustomer);
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<CustomerHit[]>([]);
  const [searched, setSearched] = useState<string | null>(null);
  const [searching, startSearch] = useTransition();
  const [projectType, setProjectType] = useState<string>("kitchen");
  const [, startSubmit] = useTransition();

  const trimmed = query.trim();
  useEffect(() => {
    if (customer || creatingCustomer || trimmed.length === 1) return;
    const timer = window.setTimeout(() => {
      startSearch(async () => {
        setHits(await searchCustomersForProject(trimmed));
        setSearched(trimmed);
      });
    }, trimmed ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [trimmed, customer, creatingCustomer]);

  const showHits = !customer && !creatingCustomer && trimmed.length !== 1;

  return (
    <form
      className="space-y-4"
      noValidate
      // Submitted through a transition so React does not reset the typed values when validation fails.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startSubmit(() => formAction(data));
      }}
    >
      {state.error && (
        <Alert variant="destructive" role="alert">
          <AlertCircle aria-hidden />
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}

      <StepCard number={1} title={L.step1}>
        <input type="hidden" name="customerId" value={customer?.id ?? ""} />
        {customer ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-primary bg-accent p-3">
            <div className="min-w-0">
              <p className="text-xs text-accent-foreground">{L.customerSelected}</p>
              <p className="truncate font-medium">{customer.name}</p>
              <p className="text-sm text-muted-foreground">{[customer.city, L.customerProjects(customer.projectCount)].filter(Boolean).join(" · ")}</p>
            </div>
            <button type="button" onClick={() => setCustomer(null)} className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-lg bg-card")}>
              {L.changeCustomer}
            </button>
          </div>
        ) : creatingCustomer ? (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField name="firstName" label={L.firstName} autoComplete="off" error={errors.firstName} required />
              <TextField name="lastName" label={L.lastName} autoComplete="off" error={errors.lastName} required />
            </div>
            <TextField name="phone" label={L.phone} type="tel" inputMode="tel" autoComplete="off" error={errors.phone} required />
            <button type="button" onClick={() => setCreatingCustomer(false)} className="min-h-11 text-sm font-medium text-primary hover:underline">
              {L.cancelNewCustomer}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <label htmlFor="customer-search" className="mb-1 block text-sm font-medium">
              {L.customerSearch}
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input
                id="customer-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={L.customerSearchHint}
                autoComplete="off"
                aria-controls={listId}
                aria-invalid={Boolean(errors.customerId)}
                aria-describedby={errors.customerId ? "customer-error" : undefined}
                className={cn(INPUT, "pl-9")}
              />
            </div>
            <FieldError id="customer-error" message={errors.customerId} />
            {showHits && (
              <div id={listId} aria-live="polite">
                {searching || trimmed !== searched ? (
                  <p className="flex items-center gap-2 px-1 text-sm text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                    {L.customerSearching}
                  </p>
                ) : hits.length === 0 ? (
                  <p className="px-1 text-sm text-muted-foreground">{L.customerNone}</p>
                ) : (
                  <ul aria-label={L.customerResults} className="divide-y rounded-xl border">
                    {hits.map((hit) => (
                      <li key={hit.id}>
                        <button
                          type="button"
                          onClick={() => setCustomer(hit)}
                          className="flex min-h-12 w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                        >
                          <span className="font-medium">{hit.name}</span>
                          <span className="text-sm text-muted-foreground">
                            {[hit.city, L.customerProjects(hit.projectCount)].filter(Boolean).join(" · ")}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => setCreatingCustomer(true)}
              className="min-h-11 rounded-lg text-left text-sm font-medium text-primary hover:underline"
            >
              {L.newCustomer}
            </button>
          </div>
        )}
      </StepCard>

      <StepCard number={2} title={L.step2}>
        <fieldset>
          <legend className="sr-only">{L.projectType}</legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {START_PROJECT_TYPES.map((type) => {
              const Icon = TYPE_ICONS[type];
              const selected = projectType === type;
              return (
                <label
                  key={type}
                  className={cn(
                    "flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border bg-card p-3 text-center text-sm font-medium transition-colors hover:border-primary has-focus-visible:ring-3 has-focus-visible:ring-ring/30",
                    selected && "border-primary bg-accent text-accent-foreground",
                  )}
                >
                  <input type="radio" name="projectType" value={type} checked={selected} onChange={() => setProjectType(type)} className="sr-only" />
                  <Icon className="size-7" aria-hidden />
                  {L.types[type]}
                </label>
              );
            })}
          </div>
          <FieldError id="type-error" message={errors.projectType} />
        </fieldset>
      </StepCard>

      <StepCard number={3} title={L.step3}>
        <div className="space-y-3">
          <TextField name="address" label={L.address} placeholder={L.addressPlaceholder} autoComplete="street-address" error={errors.address} required />
          <fieldset>
            <legend className="mb-1 text-sm font-medium">{L.measurement}</legend>
            <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
              <TextField name="measurementDate" label={L.measurementDate} type="date" error={errors.measurementDate} />
              <TextField name="measurementTime" label={L.measurementTime} type="time" step={900} error={errors.measurementTime} />
            </div>
          </fieldset>
        </div>
      </StepCard>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <Link href="/projects" className={cn(buttonVariants({ variant: "outline" }), "h-12 rounded-lg bg-card px-5 text-base")}>
          {L.cancel}
        </Link>
        <button type="submit" disabled={pending} className={cn(buttonVariants(), "h-13 rounded-lg px-6 text-base")}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {pending ? L.submitting : L.submit}
        </button>
      </div>
      {projectType === "kitchen" && <p className="text-right text-sm text-muted-foreground">{L.kitchenHint}</p>}
    </form>
  );
}
