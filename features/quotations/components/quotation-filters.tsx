"use client";

import { Loader2, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { ALL, FilterSelect } from "@/components/layout/filter-select";
import { Input } from "@/components/ui/input";
import { useDebouncedCallback } from "@/features/customers/hooks/use-debounced-callback";

import { quotationListHref, type QuotationSearchParams } from "../schemas";
import { QUOTATION_STATUS_LABELS, QUOTATION_STATUSES } from "../status";

const SORT_LABELS: Record<QuotationSearchParams["sort"], string> = {
  newest: "Më të rejat",
  oldest: "Më të vjetrat",
  total_desc: "Totali më i lartë",
  total_asc: "Totali më i ulët",
  valid_until: "Skadojnë së pari",
};

export function QuotationFilters({ params }: { params: QuotationSearchParams }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [search, setSearch] = useState(params.q);
  const navigate = (next: Partial<QuotationSearchParams>) =>
    startTransition(() => router.replace(quotationListHref({ ...params, q: search, page: 1, ...next }), { scroll: false }));
  const debounced = useDebouncedCallback((value: string) => navigate({ q: value }), 300);

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap" role="search">
      <div className="relative flex-1 sm:min-w-64">
        <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          type="search"
          value={search}
          maxLength={100}
          placeholder="Numri, klienti ose projekti"
          aria-label="Kërko oferta"
          className="pl-8"
          onChange={(e) => {
            setSearch(e.target.value);
            debounced(e.target.value);
          }}
        />
        {pending && <Loader2 className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-label="Po ngarkohet" />}
      </div>
      <FilterSelect
        label="Filtro sipas statusit"
        items={[{ value: ALL, label: "Të gjitha statuset" }, ...QUOTATION_STATUSES.map((s) => ({ value: s, label: QUOTATION_STATUS_LABELS[s] }))]}
        value={params.status || ALL}
        onChange={(status) => navigate({ status: status as QuotationSearchParams["status"] })}
      />
      <FilterSelect
        label="Versionet"
        items={[
          { value: "latest", label: "Versionet e fundit" },
          { value: "all", label: "Të gjitha versionet" },
          { value: "archived", label: "Të arkivuara" },
        ]}
        value={params.view}
        onChange={(view) => view && navigate({ view: view as QuotationSearchParams["view"] })}
        className="w-full sm:w-40"
      />
      <FilterSelect
        label="Rendit ofertat"
        items={Object.entries(SORT_LABELS).map(([value, label]) => ({ value, label }))}
        value={params.sort}
        onChange={(sort) => sort && navigate({ sort: sort as QuotationSearchParams["sort"] })}
        className="w-full sm:w-40"
      />
    </div>
  );
}
