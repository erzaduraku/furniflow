"use client";

import { LayoutGrid, List, Loader2, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { ALL, FilterSelect } from "@/components/layout/filter-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDebouncedCallback } from "@/features/customers/hooks/use-debounced-callback";

import { productionListHref, type ProductionSearchParams } from "../schemas";
import { PRIORITIES, PRIORITY_LABELS, PRODUCTION_STATUS_LABELS, PRODUCTION_STATUSES } from "../status";

const GROUP_LABELS: Record<ProductionSearchParams["group"], string> = {
  active: "Porositë aktive",
  waiting_for_materials: "Në pritje të materialit",
  cutting: "Prerja dhe përpunimi",
  assembly: "Montimi në punëtori",
  quality_control: "Kontrolli i cilësisë",
  ready_for_installation: "Gati për montim ose në montim",
  completed: "Të përfunduara",
  cancelled: "Të anuluara",
  all: "Të gjitha porositë",
};

const SORT_LABELS: Record<ProductionSearchParams["sort"], string> = { newest: "Më të rejat", oldest: "Më të vjetrat", due: "Afati", priority: "Përparësia" };

export function ProductionFilters({ params, staff }: { params: ProductionSearchParams; staff: { id: string; name: string }[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [search, setSearch] = useState(params.q);
  const navigate = (next: Partial<ProductionSearchParams>) =>
    startTransition(() => router.replace(productionListHref({ ...params, q: search, page: 1, ...next }), { scroll: false }));
  const debounced = useDebouncedCallback((value: string) => navigate({ q: value }), 300);

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap" role="search">
      <div className="relative flex-1 sm:min-w-56">
        <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          type="search"
          value={search}
          maxLength={100}
          placeholder="Numri i porosisë ose projekti"
          aria-label="Kërko porosi prodhimi"
          className="pl-8"
          onChange={(e) => {
            setSearch(e.target.value);
            debounced(e.target.value);
          }}
        />
        {pending && <Loader2 className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-label="Po ngarkohet" />}
      </div>
      {params.view === "list" && (
        <>
          <FilterSelect label="Grupi i porosive" items={Object.entries(GROUP_LABELS).map(([value, label]) => ({ value, label }))} value={params.group} onChange={(group) => group && navigate({ group: group as ProductionSearchParams["group"], status: "" })} className="w-full sm:w-52" />
          <FilterSelect
            label="Filtro sipas fazës"
            items={[{ value: ALL, label: "Çdo fazë" }, ...PRODUCTION_STATUSES.map((s) => ({ value: s, label: PRODUCTION_STATUS_LABELS[s] }))]}
            value={params.status || ALL}
            onChange={(status) => navigate({ status: status as ProductionSearchParams["status"] })}
          />
        </>
      )}
      <FilterSelect
        label="Filtro sipas përparësisë"
        items={[{ value: ALL, label: "Çdo përparësi" }, ...PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] }))]}
        value={params.priority || ALL}
        onChange={(priority) => navigate({ priority: priority as ProductionSearchParams["priority"] })}
        className="w-full sm:w-36"
      />
      <FilterSelect
        label="Filtro sipas punëtorit"
        items={[{ value: ALL, label: "Të gjithë" }, ...staff.map((s) => ({ value: s.id, label: s.name }))]}
        value={staff.some((s) => s.id === params.assignee) ? params.assignee : ALL}
        onChange={(assignee) => navigate({ assignee })}
      />
      {params.view === "list" && (
        <FilterSelect label="Rendit porositë" items={Object.entries(SORT_LABELS).map(([value, label]) => ({ value, label }))} value={params.sort} onChange={(sort) => sort && navigate({ sort: sort as ProductionSearchParams["sort"] })} className="w-full sm:w-36" />
      )}
      <Button variant="outline" size="icon" aria-label={params.view === "list" ? "Shfaq tabelën e fazave" : "Shfaq listën"} onClick={() => navigate({ view: params.view === "list" ? "board" : "list" })}>
        {params.view === "list" ? <LayoutGrid aria-hidden /> : <List aria-hidden />}
      </Button>
    </div>
  );
}
