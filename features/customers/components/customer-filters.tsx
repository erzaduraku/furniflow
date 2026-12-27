"use client";

import { Loader2, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { useDebouncedCallback } from "../hooks/use-debounced-callback";
import {
  CUSTOMER_SORTS,
  customerListHref,
  type CustomerSearchParams,
  type CustomerSort,
} from "../schemas/customer-search";

const ALL_CITIES = "__all__";

const SORT_LABELS: Record<CustomerSort, string> = {
  newest: "Më të rinjtë",
  oldest: "Më të vjetrit",
  name: "Emri (A–Zh)",
};

type Props = Pick<CustomerSearchParams, "q" | "city" | "sort"> & { cities: string[] };

export function CustomerFilters({ q, city, sort, cities }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [search, setSearch] = useState(q);

  // Any filter change returns to the first page.
  const navigate = (next: Partial<Props>) => {
    startTransition(() => {
      router.replace(customerListHref({ q: search, city, sort, ...next }), { scroll: false });
    });
  };
  const navigateDebounced = useDebouncedCallback((value: string) => navigate({ q: value }), 300);

  const cityItems = [
    { value: ALL_CITIES, label: "Të gjitha qytetet" },
    ...cities.map((value) => ({ value, label: value })),
  ];
  const sortItems = CUSTOMER_SORTS.map((value) => ({ value, label: SORT_LABELS[value] }));

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center" role="search">
      <div className="relative flex-1">
        <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          type="search"
          value={search}
          maxLength={100}
          placeholder="Kërko emrin, email-in ose telefonin"
          aria-label="Kërko klientë"
          className="pl-8"
          onChange={(event) => {
            setSearch(event.target.value);
            navigateDebounced(event.target.value);
          }}
        />
        {pending && (
          <Loader2
            className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
            aria-label="Po ngarkohet"
          />
        )}
      </div>

      <Select
        items={cityItems}
        value={city && cities.includes(city) ? city : ALL_CITIES}
        onValueChange={(value) => navigate({ city: value === ALL_CITIES || !value ? "" : value })}
      >
        <SelectTrigger className="w-full sm:w-44" aria-label="Filtro sipas qytetit">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {cityItems.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        items={sortItems}
        value={sort}
        onValueChange={(value) => value && navigate({ sort: value })}
      >
        <SelectTrigger className="w-full sm:w-40" aria-label="Rendit klientët">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {sortItems.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
