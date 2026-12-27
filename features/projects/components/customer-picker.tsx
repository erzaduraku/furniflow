"use client";

import { Check, Loader2, Search, X } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDebouncedCallback } from "@/features/customers/hooks/use-debounced-callback";
import { cn } from "@/lib/utils";

import { findCustomers } from "../actions/project-actions";
import type { CustomerOption } from "../types";

type Props = {
  id: string;
  value: CustomerOption | null;
  onChange: (customer: CustomerOption | null) => void;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
};

/** Searchable customer combobox. Results come from the server (RLS applies) as the user types. */
export function CustomerPicker({ id, value, onChange, disabled, invalid, describedBy }: Props) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<CustomerOption[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [searched, setSearched] = useState(false);
  const [pending, startTransition] = useTransition();
  const latest = useRef("");

  const search = useDebouncedCallback((text: string) => {
    latest.current = text;
    startTransition(async () => {
      const results = await findCustomers(text);
      if (latest.current !== text) return; // A newer search is running.
      setOptions(results);
      setActive(0);
      setSearched(true);
    });
  }, 250);

  const select = (customer: CustomerOption) => {
    onChange(customer);
    setOpen(false);
    setQuery("");
  };

  if (value) {
    return (
      <div className="flex h-9 items-center justify-between gap-2 rounded-md border px-3 text-sm" id={id}>
        <span className="truncate">
          {value.name}
          {value.city && <span className="text-muted-foreground"> · {value.city}</span>}
        </span>
        {!disabled && (
          <Button type="button" variant="ghost" size="icon-xs" aria-label="Ndrysho klientin" onClick={() => onChange(null)}>
            <X aria-hidden />
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="relative">
      <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-invalid={invalid}
        aria-describedby={describedBy}
        aria-activedescendant={open && options[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        placeholder="Kërko klientin (emri, email ose telefoni)"
        className="pl-8"
        value={query}
        disabled={disabled}
        onFocus={() => {
          setOpen(true);
          if (!searched) search(query);
        }}
        onBlur={() => setOpen(false)}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          search(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
            setActive((index) => Math.min(index + 1, options.length - 1));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((index) => Math.max(index - 1, 0));
          } else if (event.key === "Enter" && open && options[active]) {
            event.preventDefault();
            select(options[active]);
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {pending && (
        <Loader2 className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-label="Duke kërkuar" />
      )}
      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-md border bg-popover p-1 text-sm shadow-md"
        >
          {options.length === 0 ? (
            <li className="px-2 py-1.5 text-muted-foreground">{searched && !pending ? "Asnjë klient nuk u gjet." : "Duke kërkuar…"}</li>
          ) : (
            options.map((customer, index) => (
              <li
                key={customer.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                className={cn(
                  "flex cursor-pointer items-center justify-between gap-2 rounded-sm px-2 py-1.5",
                  index === active && "bg-accent text-accent-foreground",
                )}
                // Select before the input's blur closes the list.
                onMouseDown={(event) => {
                  event.preventDefault();
                  select(customer);
                }}
                onMouseEnter={() => setActive(index)}
              >
                <span className="truncate">{customer.name}</span>
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  {customer.city}
                  {index === active && <Check className="size-3.5" aria-hidden />}
                </span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
